export function cameraError(error: unknown) {
  switch ((error as { name?: string } | null)?.name) {
    case "NotAllowedError":
    case "SecurityError":
      return "カメラへのアクセスが許可されていません。";
    case "NotFoundError":
    case "OverconstrainedError":
      return "利用できるカメラが見つかりません。";
    case "NotReadableError":
    case "AbortError":
      return "カメラを使用中のアプリを閉じて、もう一度お試しください。";
    default:
      return "カメラを起動できませんでした。";
  }
}

export async function startCamera(video: HTMLVideoElement, signal: AbortSignal, interrupted: () => void) {
  signal.throwIfAborted();
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: false,
    video: { facingMode: { ideal: "environment" }, width: { ideal: 2400 }, height: { ideal: 1800 } },
  });
  let stopped = false;
  function stop() {
    if (stopped) return;
    stopped = true;
    signal.removeEventListener("abort", stop);
    for (const track of stream.getTracks()) {
      track.removeEventListener("ended", interrupted);
      track.stop();
    }
    if (video.srcObject === stream) video.srcObject = null;
  }
  try {
    // Permission can resolve long after the dialog was closed or retried.
    signal.throwIfAborted();
    signal.addEventListener("abort", stop, { once: true });
    for (const track of stream.getVideoTracks()) track.addEventListener("ended", interrupted);
    video.muted = true;
    video.srcObject = stream;
    await video.play();
    signal.throwIfAborted();
  } catch (error) {
    stop();
    throw error;
  }
}

export async function captureFrame(video: HTMLVideoElement): Promise<File> {
  const { videoWidth: width, videoHeight: height } = video;
  if (!width || !height || video.readyState < 2) throw new Error("No video frame");
  const canvas = document.createElement("canvas");
  try {
    const scale = Math.min(1, 2400 / Math.max(width, height));
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    const context = canvas.getContext("2d");
    if (!context) throw new Error("No canvas");
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/jpeg", 0.96));
    if (!blob) throw new Error("No image");
    return new File([blob], "book.jpg", { type: blob.type });
  } finally {
    canvas.width = canvas.height = 0;
  }
}
