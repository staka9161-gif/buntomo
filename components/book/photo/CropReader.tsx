import { useEffect, useRef, useState, type PointerEvent } from "react";
import { FiRotateCw, FiX } from "react-icons/fi";
import { decodePhoto, readRegion, type Region } from "@/lib/book-photo/scanner";

type Props = { file: File; onClose: () => void; onRead: (lines: string[]) => void };
const full: Region = { x: 0, y: 0, width: 1, height: 1 };

function point(event: PointerEvent<HTMLCanvasElement>) {
  const rect = event.currentTarget.getBoundingClientRect();
  const clamp = (v: number) => Math.min(1, Math.max(0, v));
  return { x: clamp((event.clientX - rect.x) / rect.width), y: clamp((event.clientY - rect.y) / rect.height) };
}

export default function CropReader({ file, onClose, onRead }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const request = useRef<AbortController | null>(null);
  const [region, setRegion] = useState<Region | null>(null);
  const [vertical, setVertical] = useState(false);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    const cv = canvas.current!;
    dialog.current?.showModal();
    decodePhoto(file, controller.signal).then(photo => {
      if (controller.signal.aborted) return;
      cv.width = photo.width;
      cv.height = photo.height;
      cv.getContext("2d")!.drawImage(photo, 0, 0);
      photo.width = photo.height = 0;
      setReady(true);
    }).catch(() => {
      if (!controller.signal.aborted) setError("画像を開けません。撮り直すか、手入力してください。");
    });
    return () => {
      controller.abort();
      request.current?.abort();
      cv.width = cv.height = 0;
    };
  }, [file]);

  function drag(e: PointerEvent<HTMLCanvasElement>) {
    if (!start.current || !e.isPrimary || status) return;
    const { x, y } = point(e);
    const { x: a, y: b } = start.current;
    setRegion({ x: Math.min(a, x), y: Math.min(b, y), width: Math.abs(x - a), height: Math.abs(y - b) });
  }

  function rotate() {
    const cv = canvas.current!;
    const copy = document.createElement("canvas");
    copy.width = cv.width;
    copy.height = cv.height;
    copy.getContext("2d")!.drawImage(cv, 0, 0);
    cv.width = copy.height;
    cv.height = copy.width;
    const ctx = cv.getContext("2d")!;
    ctx.translate(cv.width, 0);
    ctx.rotate(Math.PI / 2);
    ctx.drawImage(copy, 0, 0);
    copy.width = copy.height = 0;
    setRegion(null);
  }

  async function recognize() {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setError("");
    setStatus("文字を確認中…");
    try {
      const lines = await readRegion(canvas.current!, region ?? full, vertical, controller.signal, setStatus);
      if (controller.signal.aborted) return;
      if (lines.length) onRead(lines);
      else setError("文字を判別できませんでした。向きや範囲を変えてください。");
    } catch {
      if (!controller.signal.aborted) setError("読み取れませんでした。範囲を広げるか、手入力してください。");
    } finally {
      request.current = null;
      if (!controller.signal.aborted) setStatus("");
    }
  }

  return (
    <dialog ref={dialog} aria-labelledby="crop-title" onCancel={onClose}
      className="m-auto w-[calc(100%-1.5rem)] max-w-xl rounded-lg bg-bg-elevated p-4 text-ink-primary backdrop:bg-black/50">
      <div className="flex items-center justify-between">
        <h2 id="crop-title" className="text-lg">範囲を指定して再読取</h2>
        <button type="button" aria-label="閉じる" className="grid size-11 place-items-center" onClick={onClose}><FiX size={20} /></button>
      </div>
      <p className="mb-3 text-sm text-ink-muted">読みたい文字を指で囲んでください。指定がなければ写真全体を読み取ります。</p>
      <div className="flex justify-center bg-black/5">
        <div className="relative overflow-hidden">
          <canvas ref={canvas} className="block max-h-[44dvh] max-w-full touch-none cursor-crosshair"
            onPointerDown={e => {
              if (!ready || status || !e.isPrimary) return;
              e.currentTarget.setPointerCapture(e.pointerId);
              start.current = point(e);
              setRegion(null);
            }}
            onPointerMove={drag}
            onPointerUp={e => { drag(e); start.current = null; }}
            onPointerCancel={() => { start.current = null; setRegion(null); }} />
          {region && <div className="pointer-events-none absolute border-2 border-white shadow-[0_0_0_100vmax_#0007] outline outline-status-success"
            style={{ left: region.x * 100 + "%", top: region.y * 100 + "%", width: region.width * 100 + "%", height: region.height * 100 + "%" }} />}
        </div>
      </div>
      <fieldset disabled={!ready || !!status} className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm">
        <select aria-label="文字の向き" className="min-h-10 rounded border border-border-subtle px-2" value={vertical ? "v" : "h"}
          onChange={e => setVertical(e.target.value === "v")}>
          <option value="h">横書き</option><option value="v">縦書き</option>
        </select>
        <button type="button" className="flex min-h-10 items-center gap-1" onClick={rotate}><FiRotateCw />90°回転</button>
        <button type="button" className="min-h-10 underline" onClick={() => setRegion(null)}>範囲を解除</button>
      </fieldset>
      {error && <p role="alert" className="mt-2 text-sm text-accent">{error}</p>}
      {status && <p role="status" className="mt-2 text-sm">{status}</p>}
      <div className="mt-3 flex flex-wrap justify-end gap-2">
        <button type="button" className="btn-secondary" onClick={onClose}>{status ? "中止" : "キャンセル"}</button>
        <button type="button" className="btn-primary disabled:opacity-50" disabled={!ready || !!status} onClick={recognize}>読み取る</button>
      </div>
    </dialog>
  );
}
