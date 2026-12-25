"use client";

import { useEffect, useRef, useState } from "react";
import { FiCamera, FiCheckCircle, FiX, FiXCircle } from "react-icons/fi";

interface Props {
  onRead: (codes: string[]) => void;
  onPhoto: (file: File) => void;
  onClose: () => void;
}

const bars = "repeating-linear-gradient(90deg,currentColor 0 2px,transparent 2px 5px,currentColor 5px 6px,transparent 6px 8px,currentColor 8px 12px,transparent 12px 14px,currentColor 14px 16px,transparent 16px 20px)";

function BarcodeGuide() {
  return (
    <div className="pointer-events-none absolute inset-x-0 top-0 flex h-[30%] items-center justify-center">
      <div className="grid grid-cols-[auto_auto_1fr] items-center gap-x-2 gap-y-1 rounded-md bg-white px-3 py-2 text-left text-xs">
        <FiCheckCircle aria-hidden className="text-status-success" size={16} />
        <span aria-hidden className="h-5 w-16 rounded-sm border-2 border-status-success p-0.5">
          <span className="block size-full" style={{ background: bars }} />
        </span>
        <span className="font-bold text-status-success">上段：ISBN（978・979）</span>
        <FiXCircle aria-hidden className="text-ink-muted" size={16} />
        <span aria-hidden className="mx-1 h-3 text-ink-faint" style={{ background: bars }} />
        <span className="text-ink-muted">下段：価格（192）</span>
      </div>
    </div>
  );
}

export default function IsbnCamera({ onRead, onClose, onPhoto }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);
  const [guide, setGuide] = useState<"aim" | "closer" | "hold" | "price">("aim");
  const [pending, setPending] = useState(false);
  const capturing = useRef(false);
  const callbacks = useRef({ onRead, onClose, onPhoto });
  useEffect(() => { callbacks.current = { onRead, onClose, onPhoto }; });

  useEffect(() => {
    const modal = dialog.current!;
    const player = video.current!;
    const canvas = document.createElement("canvas");
    let stream: MediaStream | undefined;
    let timer: number;
    let disposed = false;
    let previous: string[] = [];
    let lastTime = -1;
    modal.showModal();
    function stop() {
      disposed = true;
      window.clearTimeout(timer);
      stream?.getTracks().forEach(track => track.stop());
      player.srcObject = null;
      canvas.width = canvas.height = 0;
    }
    function fail(message: string) {
      if (disposed) return;
      stop();
      setError(message);
    }
    const hide = () => {
      if (document.hidden && !disposed) {
        stop();
        callbacks.current.onClose();
      }
    };
    function leave() {
      stop();
      callbacks.current.onClose();
    }
    const start = async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        fail("この環境ではカメラを直接開けません。写真を撮影または選択してください。");
        return;
      }
      try {
        const media = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } },
        });
        if (disposed) { media.getTracks().forEach(track => track.stop()); return; }
        stream = media;
        const track = media.getVideoTracks()[0];
        track.addEventListener("ended", () => fail("カメラの接続が切れました。"), { once: true });
        player.srcObject = media;
        await player.play();
        if (disposed) return;
        setReady(true);
        const { decodeCameraFrame } = await import("@/lib/isbn-photo");
        const { findLabels } = await import("@/lib/isbn-regions");
        const { readStripes } = await import("@/lib/isbn-stripes");
        if (disposed) return;
        const context = canvas.getContext("2d", { willReadFrequently: true });
        if (!context) throw new Error("Canvas unavailable");

        // Read the video alone, never the guide overlay. On close-ups the
        // same bars at a smaller scale can be sharper than the native pixels.
        function sample(maxWidth: number) {
          const side = Math.min(player.videoWidth, player.videoHeight);
          const width = side * .9, height = side * .40;
          canvas.width = Math.min(maxWidth, Math.round(width));
          canvas.height = Math.round(canvas.width * height / width);
          context!.drawImage(player, (player.videoWidth - width) / 2, (player.videoHeight - height) / 2,
            width, height, 0, 0, canvas.width, canvas.height);
          return context!.getImageData(0, 0, canvas.width, canvas.height);
        }

        async function frame() {
          if (disposed) return;
          try {
            if (!capturing.current && player.readyState >= 2 && player.currentTime !== lastTime && player.videoWidth) {
              lastTime = player.currentTime;
              const pixels = sample(1100);
              const frameResult = await decodeCameraFrame(pixels);
              let codes = frameResult.codes;
              if (disposed) return;
              if (capturing.current) {
                timer = window.setTimeout(frame, 140);
                return;
              }
              let relativeWidth = 0;
              function tryLabels(image: ImageData) {
                const labels = findLabels(image).filter(r => r.height >= 20).slice(0, 2);
                if (labels.length) {
                  relativeWidth = Math.max(relativeWidth, labels[0].width / image.width);
                  codes = readStripes(image, labels);
                }
              }
              if (!codes.length) tryLabels(pixels);
              if (!codes.length && pixels.width > 640) tryLabels(sample(432));
              setGuide(codes.length ? "hold" : frameResult.priceOnly ? "price" : !relativeWidth ? "aim" :
                relativeWidth < .45 ? "closer" : "hold");
              if (codes.length && previous.some(code => codes.includes(code))) {
                stop();
                callbacks.current.onRead([...new Set([...previous, ...codes])]);
                return;
              }
              previous = codes;
            }
            timer = window.setTimeout(frame, 140);
          } catch {
            fail("バーコードを読み取れませんでした。写真でもお試しください。");
          }
        }
        void frame();
      } catch (e) {
        fail(e instanceof DOMException && e.name === "NotAllowedError"
          ? "ブラウザのサイト設定と端末の設定でカメラの使用を許可してください。"
          : "カメラを開始できませんでした。ほかのアプリで使用中でないか確認してください。");
      }
    };
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("pagehide", leave);
    void start();
    return () => {
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("pagehide", leave);
      stop();
      modal.close();
    };
  }, []);

  function capture() {
    const player = video.current!;
    const canvas = document.createElement("canvas");
    const size = Math.min(player.videoWidth, player.videoHeight);
    if (!size) return;
    if (capturing.current) return;
    capturing.current = true;
    setPending(true);
    canvas.width = canvas.height = Math.min(1920, size);
    canvas.getContext("2d")!.drawImage(player, (player.videoWidth-size)/2, (player.videoHeight-size)/2,
      size, size, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(blob => {
      if (!dialog.current?.open) return;
      capturing.current = false;
      setPending(false);
      if (blob) onPhoto(new File([blob], "isbn.jpg", {type: blob.type}));
    }, "image/jpeg", .96);
  }

  return (
    <dialog ref={dialog} aria-labelledby="isbn-camera-title" onCancel={onClose}
      className="m-auto max-h-[92dvh] w-[min(94vw,28rem)] rounded-lg bg-bg-elevated text-ink-primary backdrop:bg-black/60">
      <div className="flex items-center justify-between px-4 py-2">
        <h2 id="isbn-camera-title" className="font-semibold">バーコードを読み取る</h2>
        <button type="button" className="grid size-11 place-items-center" aria-label="閉じる" onClick={onClose}>
          <FiX size={22} />
        </button>
      </div>
      <div hidden={!!error} className="relative aspect-square overflow-hidden bg-black">
        <video ref={video} autoPlay muted playsInline className="size-full object-cover" />
        <div aria-hidden className={`pointer-events-none absolute inset-x-[5%] inset-y-[30%] grid place-items-center rounded-lg border-2 shadow-[0_0_0_100vmax_#0008] ${guide === "price" ? "border-amber-300" : guide === "hold" ? "border-emerald-300" : "border-white"}`}>
          {ready && guide === "aim" && (
            <div className="h-[58%] w-[72%] border-x-8 border-white bg-white p-1.5 opacity-45">
              <div className="size-full text-black" style={{ background: bars }} />
            </div>
          )}
        </div>
        <BarcodeGuide />
      </div>
      <div className="space-y-3 p-4 text-center text-sm">
        {error ? <p role="alert">{error}</p> : (
          <p role="status" className={guide === "price" ? "font-bold text-accent-strong" : "font-medium"}>{!ready ? "カメラを起動中…" :
            guide === "price" ? "下段は価格です。上段を枠内へ" :
            guide === "closer" ? "もう少し近づけてください" :
            guide === "hold" ? "そのまま動かさずにお待ちください" :
            "上段を枠に合わせてください"}</p>
        )}
        {error ? (
          <label className="btn-secondary-sm relative inline-flex cursor-pointer items-center gap-2">
            <FiCamera aria-hidden />写真を撮る
            <input type="file" capture="environment" accept="image/*" className="absolute inset-0 size-full opacity-0"
              onChange={e => { const file = e.target.files?.[0]; if (file) onPhoto(file); }} />
          </label>
        ) : (
          <button type="button" className="btn-secondary-sm inline-flex min-h-11 items-center gap-2"
            disabled={!ready || pending} onClick={capture}>
            <FiCamera aria-hidden />撮影してISBNを読む
          </button>
        )}
        <button type="button" className="block min-h-10 w-full text-accent underline" onClick={onClose}>キャンセル</button>
      </div>
    </dialog>
  );
}
