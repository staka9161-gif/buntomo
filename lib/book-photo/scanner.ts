import { cleanRead, readBooks, reconcile, type Line } from "./candidates";

type Report = (message: string) => void;
type Check = { text: string; confidence: number };

// Each worker handles one request at a time. Abort immediately, including during init.
function request<T>(
  worker: Worker, payload: object, signal: AbortSignal, report: Report, transfer: Transferable[] = [],
): Promise<T> {
  signal.throwIfAborted();
  return new Promise<T>((resolve, reject) => {
    const stop = () => {
      clearTimeout(timeout);
      signal.removeEventListener("abort", fail);
      worker.onmessage = worker.onerror = worker.onmessageerror = null;
    };
    const fail = () => {
      stop();
      reject(signal.reason ?? new Error("認識処理を完了できませんでした。"));
    };
    const timeout = setTimeout(fail, 90000);
    signal.addEventListener("abort", fail);
    worker.onerror = worker.onmessageerror = fail;
    worker.onmessage = ({ data }) => {
      if (data.error || data.status === "reject") return fail();
      if (data.step) return report("文字を読み取り中　" + data.step + " / " + data.total);
      if (data.status === "progress") {
        if (data.data.status === "recognizing text") report("文字を確認中　" + Math.round(data.data.progress * 100) + "%");
        return;
      }
      stop();
      resolve(data.status === "resolve" ? data.data : data.lines);
    };
    try {
      worker.postMessage(payload, transfer);
    } catch {
      fail();
    }
  });
}

export async function decodePhoto(file: File, signal: AbortSignal) {
  signal.throwIfAborted();
  const image = new Image();
  const src = URL.createObjectURL(file);
  const cancel = () => image.removeAttribute("src");
  signal.addEventListener("abort", cancel);
  try {
    image.src = src;
    await image.decode();
    signal.throwIfAborted();
    const scale = Math.min(1, 2400 / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(image.naturalWidth * scale);
    canvas.height = Math.round(image.naturalHeight * scale);
    if (Math.min(canvas.width, canvas.height) < 12) throw new Error("画像が小さすぎます。");
    canvas.getContext("2d", { willReadFrequently: true })!.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas;
  } finally {
    signal.removeEventListener("abort", cancel);
    URL.revokeObjectURL(src);
  }
}

async function png(canvas: HTMLCanvasElement) {
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(b => b ? resolve(b) : reject(new Error("画像変換に失敗しました。")), "image/png");
  });
  return new Uint8Array(await blob.arrayBuffer());
}

// Tesseract.js 6.0.1 worker protocol: owning the worker permits cancellation
// before createWorker would resolve. Both paths must be local (no CDN fallback).
async function withTesseract<T>(
  vertical: boolean, signal: AbortSignal, report: Report,
  run: (read: (canvas: HTMLCanvasElement) => Promise<Check>) => Promise<T>,
) {
  signal.throwIfAborted();
  const worker = new Worker("/ocr/worker.min.js");
  const terminate = () => worker.terminate();
  signal.addEventListener("abort", terminate);
  let id = 0;
  const send = <R,>(action: string, payload: object, transfer?: Transferable[]) =>
    request<R>(worker, { workerId: "local", jobId: String(++id), action, payload }, signal, report, transfer);
  try {
    const langs = vertical ? "jpn_vert" : "jpn";
    await send("load", { options: { corePath: "/ocr/tesseract-core-lstm.wasm.js", lstmOnly: true } });
    await send("loadLanguage", { langs, options: { langPath: "/ocr", cacheMethod: "none", gzip: false, lstmOnly: true } });
    await send("initialize", { langs, oem: 1, config: {} });
    await send("setParameters", { params: {
      tessedit_pageseg_mode: vertical ? "5" : "6", preserve_interword_spaces: "1",
      ...(vertical ? { user_defined_dpi: "300" } : {}),
    } });
    return await run(async canvas => {
      const image = await png(canvas);
      return send<Check>("recognize", { image, options: {}, output: { text: true } }, [image.buffer]);
    });
  } finally {
    signal.removeEventListener("abort", terminate);
    terminate();
  }
}

async function checkKana(lines: Line[], signal: AbortSignal) {
  await withTesseract(true, signal, () => {}, async read => {
    const canvas = document.createElement("canvas");
    try {
      for (const line of lines) {
        const checks = [];
        for (const strip of line.strips ?? []) {
          canvas.width = strip.width;
          canvas.height = strip.height;
          canvas.getContext("2d")!.putImageData(new ImageData(strip.data, strip.width, strip.height), 0, 0);
          checks.push(await read(canvas));
        }
        line.text = reconcile(line.text, checks);
      }
    } finally {
      canvas.width = canvas.height = 0;
    }
  });
}

export function createScanner(signal: AbortSignal, report: Report) {
  let worker: Worker | undefined;
  const urls: string[] = [];
  function script(parts: BlobPart[]) {
    const url = URL.createObjectURL(new Blob(parts, { type: "text/javascript" }));
    urls.push(url);
    return url;
  }
  function close() {
    signal.removeEventListener("abort", close);
    worker?.terminate();
    worker = undefined;
    urls.splice(0).forEach(url => URL.revokeObjectURL(url));
  }

  async function resources() {
    const files = ["ort.wasm.min.js", "ort-wasm-simd-threaded.mjs", "ort-wasm-simd-threaded.wasm",
      "det.bin", "rec.bin", "dict.txt", "reader.js"];
    report("認識データを準備中…");
    const download = new AbortController();
    const cancel = () => download.abort();
    signal.addEventListener("abort", cancel);
    const timer = setTimeout(cancel, 120000);
    let done = 0;
    try {
      return await Promise.all(files.map(async name => {
        const res = await fetch("/ocr/" + name, { signal: download.signal, redirect: "error" });
        if (!res.ok) throw new Error("認識データを読み込めません。");
        const bytes = new Uint8Array(await res.arrayBuffer());
        download.signal.throwIfAborted();
        report("認識データを準備中　" + ++done + " / " + files.length);
        return bytes;
      }));
    } finally {
      // One failed request must not leave the other downloads reporting stale progress.
      cancel();
      clearTimeout(timer);
      signal.removeEventListener("abort", cancel);
    }
  }

  async function prepare() {
    signal.throwIfAborted();
    const [ort, moduleJS, wasm, det, rec, dict, reader] = await resources();
    signal.throwIfAborted();
    worker = new Worker(script([ort, "\n;", reader]));
    signal.addEventListener("abort", close);
    report("認識エンジンを起動中…");
    await request(worker, {
      init: true, mjs: script([moduleJS]), wasm, det, rec, dict: new TextDecoder().decode(dict),
    }, signal, report, [wasm.buffer, det.buffer, rec.buffer]);
    signal.throwIfAborted();
    return worker;
  }

  return {
    close,
    async scan(canvas: HTMLCanvasElement, surnames: string[]) {
      let lines: Line[];
      try {
        const reader = worker ?? await prepare();
        report("文字の位置と向きを検出中…");
        const image = canvas.getContext("2d")!.getImageData(0, 0, canvas.width, canvas.height);
        lines = await request<Line[]>(reader, { image }, signal, report, [image.data.buffer]);
      } catch (error) {
        close();
        throw error;
      }
      const checks = lines.filter(l => l.strips?.length);
      let partial = false;
      if (checks.length) {
        report("縦書きのカナを再確認中…");
        try {
          await checkKana(checks, signal);
        } catch {
          signal.throwIfAborted();
          partial = true;
        }
      }
      return { books: readBooks(lines, surnames), partial };
    },
  };
}

export type Region = { x: number; y: number; width: number; height: number };

export async function readRegion(
  source: HTMLCanvasElement, region: Region, vertical: boolean, signal: AbortSignal, report: Report,
) {
  const x = Math.round(region.x * source.width);
  const y = Math.round(region.y * source.height);
  const w = Math.round(region.width * source.width);
  const h = Math.round(region.height * source.height);
  if (Math.min(w, h) < 12) throw new Error("読み取り範囲が小さすぎます。");
  const ratio = Math.min(3, Math.max(1, 128 / Math.min(w, h)), 1850 / Math.max(w, h));
  const crop = document.createElement("canvas");
  try {
    crop.width = Math.round(w * ratio);
    crop.height = Math.round(h * ratio);
    const ctx = crop.getContext("2d")!;
    ctx.filter = "grayscale(100%) contrast(125%)";
    ctx.drawImage(source, x, y, w, h, 0, 0, crop.width, crop.height);
    const result = await withTesseract(vertical, signal, report, read => read(crop));
    return [...new Set(result.text.split("\n").map(cleanRead).filter(l => /[\p{L}\p{N}]/u.test(l)))];
  } finally {
    crop.width = crop.height = 0;
  }
}
