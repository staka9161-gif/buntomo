import { afterEach, describe, expect, it, vi } from "vitest";
import { createScanner } from "./scanner";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const canvas = {
  getContext: () => ({ getImageData: () => ({ data: new Uint8ClampedArray(4) }) }),
} as unknown as HTMLCanvasElement;

function simulate() {
  const terminate = vi.fn();
  const fetch = vi.fn<(url: string, init: RequestInit) => Promise<Response>>(async () => new Response(new Uint8Array([1])));
  const revoke = vi.spyOn(URL, "revokeObjectURL");
  vi.stubGlobal("fetch", fetch);
  vi.stubGlobal("Worker", class {
    terminate = terminate;
    onmessage?: (event: { data: unknown }) => void;
    postMessage(payload: { init?: boolean }) {
      queueMicrotask(() => this.onmessage?.({ data: payload.init ? { ready: true } : { lines: [] } }));
    }
  });
  return { terminate, fetch, revoke };
}

describe("photo OCR lifecycle", () => {
  it("only downloads local model files after input, reuses one worker, releases both URLs", async () => {
    const { terminate, fetch, revoke } = simulate();
    const scanner = createScanner(new AbortController().signal, vi.fn());
    expect(fetch).not.toHaveBeenCalled();
    await scanner.scan(canvas, []);
    await scanner.scan(canvas, []);
    scanner.close();
    expect(fetch).toHaveBeenCalledTimes(7);
    for (const args of fetch.mock.calls) {
      expect(args[0]).toMatch(/^\/ocr\/[a-z0-9.-]+$/);
      expect(args[1].body).toBeUndefined();
      expect(args[1].method ?? "GET").toBe("GET");
    }
    expect(terminate).toHaveBeenCalledOnce();
    expect(revoke).toHaveBeenCalledTimes(2);
  });

  it("stops pending downloads on a failed model and allows a fresh scan", async () => {
    const { fetch } = simulate();
    fetch.mockResolvedValueOnce(new Response(null, { status: 404 }));
    const scanner = createScanner(new AbortController().signal, vi.fn());
    await expect(scanner.scan(canvas, [])).rejects.toThrow("認識データ");
    expect(fetch.mock.calls.every(([, options]) => options.signal?.aborted)).toBe(true);
    await expect(scanner.scan(canvas, [])).resolves.toMatchObject({ partial: false });
    scanner.close();
  });

  it("cancels during recognition and drops late messages", async () => {
    const { terminate, revoke } = simulate();
    const controller = new AbortController();
    const scanner = createScanner(controller.signal, message => {
      if (message.startsWith("文字の位置")) queueMicrotask(() => controller.abort());
    });
    await expect(scanner.scan(canvas, [])).rejects.toMatchObject({ name: "AbortError" });
    scanner.close();
    expect(terminate).toHaveBeenCalledOnce();
    expect(revoke).toHaveBeenCalledTimes(2);
  });

  it("does not start a fetch after cancellation", async () => {
    const { fetch } = simulate();
    const controller = new AbortController();
    const scanner = createScanner(controller.signal, vi.fn());
    controller.abort();
    await expect(scanner.scan(canvas, [])).rejects.toMatchObject({ name: "AbortError" });
    expect(fetch).not.toHaveBeenCalled();
  });
});
