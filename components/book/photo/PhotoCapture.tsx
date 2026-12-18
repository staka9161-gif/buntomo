import { useCallback, useEffect, useRef, useState } from "react";
import { FiCamera, FiImage, FiRefreshCw, FiX } from "react-icons/fi";
import { cameraError, captureFrame, startCamera } from "@/lib/book-photo/camera";

type Photos = (files: File[]) => void;

// Let the actual file input receive the tap, including in iOS web views.
function FilePicker({ camera = false, onFiles }: { camera?: boolean; onFiles: Photos }) {
  return (
    <label className="btn-secondary relative flex min-h-12 items-center justify-center gap-2 overflow-hidden px-1 tracking-normal focus-within:outline-2 focus-within:outline-status-success">
      {camera ? <><FiCamera aria-hidden size={18} />標準カメラで撮影</> :
        <><FiImage aria-hidden size={18} />写真を選ぶ<span className="hidden sm:inline">（複数可）</span></>}
      <input type="file" accept="image/*" capture={camera ? "environment" : undefined} multiple={!camera}
        className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
        onChange={event => {
          const files = Array.from(event.currentTarget.files ?? []);
          event.currentTarget.value = "";
          if (files.length) onFiles(files);
        }} />
    </label>
  );
}

export default function PhotoCapture({ onFiles }: { onFiles: Photos }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const active = useRef<AbortController | null>(null);
  const [state, setState] = useState<"starting" | "ready" | "capturing" | "error">("starting");
  const [message, setMessage] = useState("");

  const stop = useCallback(() => {
    active.current?.abort();
    active.current = null;
  }, []);

  function close() {
    stop();
    dialog.current?.close();
  }

  const fail = useCallback((text: string) => {
    stop();
    setMessage(text);
    setState("error");
  }, [stop]);

  useEffect(() => {
    const pause = () => {
      if (active.current) fail("カメラを停止しました。");
    };
    const visibility = () => { if (document.hidden) pause(); };
    window.addEventListener("pagehide", pause);
    document.addEventListener("visibilitychange", visibility);
    return () => {
      window.removeEventListener("pagehide", pause);
      document.removeEventListener("visibilitychange", visibility);
      stop();
    };
  }, [fail, stop]);

  async function open() {
    if (active.current || !dialog.current || !video.current) return;
    if (!dialog.current.open) dialog.current.showModal();
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      fail("このブラウザではカメラを直接開けません。");
      return;
    }
    setState("starting");
    const controller = new AbortController();
    active.current = controller;
    const timeout = window.setTimeout(() => fail("カメラの起動に時間がかかっています。"), 20000);
    controller.signal.addEventListener("abort", () => window.clearTimeout(timeout), { once: true });
    try {
      await startCamera(video.current, controller.signal, () => fail("カメラが切断されました。"));
      if (!controller.signal.aborted) setState("ready");
    } catch (error) {
      if (!controller.signal.aborted) fail(cameraError(error));
    } finally {
      window.clearTimeout(timeout);
    }
  }

  function accept(files: File[]) {
    close();
    onFiles(files);
  }

  async function capture() {
    const signal = active.current?.signal;
    if (!video.current || !signal || state !== "ready") return;
    setState("capturing");
    try {
      const file = await captureFrame(video.current);
      if (!signal.aborted) accept([file]);
    } catch {
      if (!signal.aborted) fail("写真を撮れませんでした。もう一度お試しください。");
    }
  }

  return (
    <div className="grid grid-cols-2 gap-2 sm:gap-3">
      <button type="button" onClick={open} aria-haspopup="dialog"
        className="btn-primary flex min-h-12 items-center justify-center gap-2 px-1 tracking-normal">
        <FiCamera aria-hidden size={18} />カメラで撮影
      </button>
      <FilePicker onFiles={onFiles} />
      <dialog ref={dialog} onCancel={close} aria-labelledby="camera-heading"
        className="m-auto max-h-[92dvh] w-[calc(100%-1.5rem)] max-w-lg overflow-y-auto rounded-lg bg-bg-elevated p-4 text-ink-primary backdrop:bg-black/60">
        <div className="mb-2 flex items-center justify-between">
          <h2 id="camera-heading" className="text-lg">カメラで撮影</h2>
          <button type="button" aria-label="カメラを閉じる" onClick={close} className="grid size-11 place-items-center"><FiX size={21} /></button>
        </div>
        <video ref={video} playsInline autoPlay muted aria-label="カメラのプレビュー"
          className={state === "error" ? "hidden" : "h-[min(55dvh,560px)] w-full rounded bg-black object-contain"} />
        {state === "error" ? (
          <div className="space-y-3 text-sm leading-6">
            <p role="alert" className="font-medium text-accent">{message}</p>
            <details className="space-y-1" open={message.includes("許可") || message.includes("ブラウザ")}>
              <summary className="cursor-pointer font-medium">iPhoneでカメラを許可するには</summary>
              <p>Safariのページメニューから「Webサイトの設定」を開き、このサイトの「カメラ」を「許可」にしてください。</p>
              <p>項目がない場合は、iPhoneの「設定」→「アプリ」→「Safari」→「カメラ」で「確認」を選び、もう一度お試しください。</p>
              <p className="text-ink-muted">アプリ内で開いている場合は、Safariで開き直してください。</p>
              <a className="inline-block py-1 text-status-success underline" target="_blank" rel="noreferrer"
                href="https://support.apple.com/ja-jp/guide/iphone/iphb01fc3c85/ios">Safariの設定を確認（Appleサポート）</a>
            </details>
            <button type="button" className="btn-primary flex min-h-12 w-full items-center justify-center gap-2 tracking-normal" onClick={open}>
              <FiRefreshCw aria-hidden />もう一度試す
            </button>
            <FilePicker camera onFiles={accept} />
            <FilePicker onFiles={accept} />
          </div>
        ) : state === "starting" ? (
          <p role="status" className="mt-3 text-center text-sm">カメラを起動中です。許可を求められたら「許可」を選んでください。</p>
        ) : (
          <button type="button" className="btn-primary mt-3 flex min-h-12 w-full items-center justify-center gap-2 tracking-normal disabled:opacity-50"
            onClick={capture} disabled={state !== "ready"}>
            <FiCamera aria-hidden size={18} />{state === "capturing" ? "撮影中…" : "撮影して読み取る"}
          </button>
        )}
      </dialog>
    </div>
  );
}
