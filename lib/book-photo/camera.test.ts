import { afterEach, describe, expect, it, vi } from "vitest";
import { cameraError, captureFrame, startCamera } from "./camera";

afterEach(() => vi.unstubAllGlobals());

function camera() {
  const controller = new AbortController();
  const track = Object.assign(new EventTarget(), { stop: vi.fn() });
  const stream = { getTracks: () => [track], getVideoTracks: () => [track] };
  const getUserMedia = vi.fn().mockResolvedValue(stream);
  vi.stubGlobal("navigator", { mediaDevices: { getUserMedia } });
  const video = { play: vi.fn().mockResolvedValue(undefined), srcObject: null } as unknown as HTMLVideoElement;
  return { controller, track, stream, getUserMedia, video };
}

describe("photo camera", () => {
  it("prefers the rear camera without requiring it and never requests the microphone", async () => {
    const { controller, getUserMedia, video, stream, track } = camera();
    const interrupted = vi.fn();
    await startCamera(video, controller.signal, interrupted);
    expect(getUserMedia).toHaveBeenCalledWith({
      audio: false, video: expect.objectContaining({ facingMode: { ideal: "environment" } }),
    });
    expect(video.muted).toBe(true);
    expect(video.srcObject).toBe(stream);
    expect(video.play).toHaveBeenCalledOnce();
    controller.abort();
    expect(video.srcObject).toBeNull();
    expect(track.stop).toHaveBeenCalledOnce();
    track.dispatchEvent(new Event("ended"));
    expect(interrupted).not.toHaveBeenCalled();
  });

  it("releases a late permission grant without replacing the retry's preview", async () => {
    const { controller, video, track, getUserMedia, stream } = camera();
    let grant!: () => void;
    getUserMedia.mockReturnValueOnce(new Promise(resolve => { grant = () => resolve(stream); }));
    const pending = startCamera(video, controller.signal, vi.fn());
    controller.abort();
    const retry = camera();
    await startCamera(video, retry.controller.signal, vi.fn());
    grant();
    await expect(pending).rejects.toMatchObject({ name: "AbortError" });
    expect(video.srcObject).toBe(retry.stream);
    expect(track.stop).toHaveBeenCalledOnce();
    expect(retry.track.stop).not.toHaveBeenCalled();
    retry.controller.abort();
  });

  it("stops once if closed during playback startup", async () => {
    const { controller, video, track } = camera();
    vi.mocked(video.play).mockImplementation(async () => controller.abort());
    await expect(startCamera(video, controller.signal, vi.fn())).rejects.toMatchObject({ name: "AbortError" });
    expect(track.stop).toHaveBeenCalledOnce();
    expect(video.srcObject).toBeNull();
  });

  it("releases the track when inline playback fails", async () => {
    const { controller, video, track } = camera();
    vi.mocked(video.play).mockRejectedValue(new Error("playback"));
    await expect(startCamera(video, controller.signal, vi.fn())).rejects.toThrow("playback");
    expect(track.stop).toHaveBeenCalledOnce();
    expect(video.srcObject).toBeNull();
  });

  it("distinguishes a blocked request from a busy or missing camera", async () => {
    const { controller, video, getUserMedia } = camera();
    getUserMedia.mockRejectedValueOnce(new DOMException("", "NotAllowedError"));
    expect(await startCamera(video, controller.signal, vi.fn()).catch(cameraError)).toMatchObject({
      message: expect.stringContaining("許可"), kind: "permission",
    });
    expect(getUserMedia).toHaveBeenCalledOnce();
    expect(video.play).not.toHaveBeenCalled();
    expect(cameraError({ name: "NotReadableError" }).message).toContain("使用中");
    expect(cameraError({ name: "NotFoundError" }).message).toContain("見つかりません");
  });

  it.each(["OverconstrainedError", "TypeError"])("tries plain video once after %s", async name => {
    const { controller, video, getUserMedia, track } = camera();
    getUserMedia.mockRejectedValueOnce(new DOMException("", name));
    await startCamera(video, controller.signal, vi.fn());
    expect(getUserMedia).toHaveBeenCalledTimes(2);
    expect(getUserMedia).toHaveBeenLastCalledWith({ video: true, audio: false });
    expect(video.play).toHaveBeenCalledOnce();
    controller.abort();
    expect(track.stop).toHaveBeenCalledOnce();
  });

  it("does not retry after closing the preview", async () => {
    const { controller, video, getUserMedia } = camera();
    getUserMedia.mockRejectedValueOnce(new DOMException("", "OverconstrainedError"));
    const pending = startCamera(video, controller.signal, vi.fn());
    controller.abort();
    await expect(pending).rejects.toMatchObject({ name: "OverconstrainedError" });
    expect(getUserMedia).toHaveBeenCalledOnce();
  });

  it("shows permission help if the plain video request is denied", async () => {
    const { controller, video, getUserMedia } = camera();
    getUserMedia.mockRejectedValueOnce(new TypeError()).mockRejectedValueOnce(new DOMException("", "SecurityError"));
    expect(await startCamera(video, controller.signal, vi.fn()).catch(cameraError)).toMatchObject({ kind: "permission" });
    expect(getUserMedia).toHaveBeenCalledTimes(2);
    expect(video.play).not.toHaveBeenCalled();
  });

  it("passes one portrait JPEG to the existing file pipeline and releases the canvas", async () => {
    const { video } = camera();
    await expect(captureFrame(video)).rejects.toThrow("No video frame");
    Object.assign(video, { videoWidth: 2160, videoHeight: 3840, readyState: 4 });
    const drawImage = vi.fn();
    const canvas = {
      width: 0, height: 0, getContext: () => ({ drawImage }),
      toBlob: (done: BlobCallback, type: string) => done(new Blob(["test"], { type })),
    };
    vi.stubGlobal("document", { createElement: () => canvas });
    const image = await captureFrame(video);
    expect(image).toMatchObject({ type: "image/jpeg", name: "book.jpg" });
    expect(drawImage).toHaveBeenCalledWith(video, 0, 0, 1350, 2400);
    expect(canvas).toMatchObject({ width: 0, height: 0 });
  });
});
