import { prepareZXingModule, readBarcodes } from "zxing-wasm/reader";
import { bookBarcodes, printedIsbns } from "./isbn-scan";
import { findLabels, type Label } from "./isbn-regions";
import { readStripes } from "./isbn-stripes";

const base = "/isbn-scan";
prepareZXingModule({ overrides: { locateFile: () => base + "/reader.wasm" } });

async function drawPhoto(file: File, canvas: HTMLCanvasElement, signal: AbortSignal) {
  const url = URL.createObjectURL(file);
  const image = new Image();
  try {
    image.src = url;
    await image.decode();
    signal.throwIfAborted();
    const scale = Math.min(1, 1920 / Math.max(image.naturalWidth, image.naturalHeight));
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) throw new Error("Canvas unavailable");
    context.fillStyle = "white";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return context;
  } finally {
    URL.revokeObjectURL(url);
    image.removeAttribute("src");
  }
}

async function readSymbols(pixels: ImageData) {
  const bars = await readBarcodes(pixels, { formats: ["EAN13", "ISBN"] });
  return bars.map(bar => bar.text);
}

export async function decodeCameraFrame(pixels: ImageData) {
  const symbols = await readSymbols(pixels);
  const codes = bookBarcodes(symbols);
  return { codes, priceOnly: !codes.length && symbols.some(value => /^192\d{10}$/.test(value)) };
}

export async function decodeBarcodes(pixels: ImageData, checkShadows = true) {
  const bars = await readSymbols(pixels);
  const codes = bookBarcodes(bars);
  // Multiple labels may be lit unevenly. Retry shadows without darkening
  // the original photo used for OCR or losing codes from brighter regions.
  if (checkShadows && (bars.length > 2 || !codes.length)) {
    const { data } = pixels;
    for (let i = 0; i < data.length; i += 4) {
      const dark = data[i] + 2 * data[i + 1] + data[i + 2] < 4 * 52;
      data[i] = data[i + 1] = data[i + 2] = dark ? 0 : 255;
    }
    return bookBarcodes([...codes, ...await readSymbols(pixels)]);
  }
  return codes;
}

// ZXing scans rows and columns. Short bars may have no complete scanline
// when the phone is tilted, even when every bar is individually sharp.
async function readRotated(context: CanvasRenderingContext2D, signal: AbortSignal) {
  const { width, height } = context.canvas;
  const scale = Math.min(1, 1440 / Math.max(width, height));
  const copy = document.createElement("canvas");
  const rotated = copy.getContext("2d", { willReadFrequently: true });
  if (!rotated) return [];
  try {
    for (const degrees of [12, -12, 25, -25, 39, -39]) {
      await new Promise(resolve => setTimeout(resolve, 0));
      signal.throwIfAborted();
      const angle = degrees * Math.PI / 180;
      const x = Math.cos(angle) * scale;
      const y = Math.abs(Math.sin(angle)) * scale;
      copy.width = Math.ceil(width * x + height * y);
      copy.height = Math.ceil(height * x + width * y);
      rotated.fillStyle = "white";
      rotated.fillRect(0, 0, copy.width, copy.height);
      rotated.translate(copy.width / 2, copy.height / 2);
      rotated.rotate(angle);
      rotated.scale(scale, scale);
      rotated.drawImage(context.canvas, -width / 2, -height / 2);
      const found = await decodeBarcodes(rotated.getImageData(0, 0, copy.width, copy.height), false);
      if (found.length) return found;
    }
    return [];
  } finally {
    copy.width = copy.height = 0;
  }
}

// Include the caption above and below the bars, not the whole back cover.
function magnify(canvas: HTMLCanvasElement, label: Label, target: HTMLCanvasElement) {
  const scale = Math.min(7, 600 / label.width);
  target.width = Math.round(label.width * 1.48 * scale);
  target.height = Math.min(640, Math.round((label.height + label.width * .55) * scale));
  const ctx = target.getContext("2d", { willReadFrequently: true })!;
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, target.width, target.height);
  ctx.imageSmoothingQuality = "high";
  ctx.translate(target.width/2, target.height/2);
  ctx.scale(scale,scale);
  ctx.drawImage(canvas,-label.left-label.width/2,-label.top-label.height/2);
  return ctx;
}

async function readPrint(canvas: HTMLCanvasElement, labels: Label[], signal: AbortSignal) {
  const { createWorker, OEM, PSM } = await import("tesseract.js");
  signal.throwIfAborted();
  const worker = await createWorker("eng", OEM.LSTM_ONLY, {
    workerPath: base + "/worker.min.js",
    workerBlobURL: false,
    corePath: base + "/core.js",
    langPath: base,
    cacheMethod: "none",
    errorHandler: () => {}, // Use the rejected job promise instead of throwing globally.
  });
  const stop = () => { void worker.terminate(); };
  signal.addEventListener("abort", stop, { once: true });
  try {
    signal.throwIfAborted();
    await worker.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT, user_defined_dpi: "300" });
    const crop = document.createElement("canvas");
    const likely = labels.filter(label => label.height >= 24 && label.width >= 64).slice(0, 2);
    try {
      if (!likely.length && canvas.height > 500) {
        const h = Math.floor(canvas.height / 5);
        crop.width = canvas.width;
        crop.height = h;
        crop.getContext("2d")!.drawImage(canvas, 0, h - canvas.height);
        const footer = await worker.recognize(crop);
        const numbers = printedIsbns(footer.data.text);
        if (numbers.length) return numbers;
      }
      for (const label of likely) {
        signal.throwIfAborted();
        magnify(canvas, label, crop);
        const result = await worker.recognize(crop);
        const local = printedIsbns(result.data.text);
        if (local.length) return local;
      }
      // A line directly under the bars can be missed by page segmentation.
      if (likely.length) {
        await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_LINE, tessedit_char_whitelist: "0123456789" });
        for (const label of likely) {
          signal.throwIfAborted();
          crop.width = 720;
          crop.height = 106;
          const ctx = crop.getContext("2d")!;
          ctx.fillStyle = "white";
          ctx.fillRect(0, 0, crop.width, crop.height);
          ctx.drawImage(canvas, label.left - label.width * .13, label.top + label.height - 4,
            label.width * 1.19, label.width * .18, 0, 0, crop.width, crop.height);
          const caption = await worker.recognize(crop);
          const codes = bookBarcodes([caption.data.text.replace(/\s/g, "")]);
          if (codes.length) return codes;
        }
        await worker.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT, tessedit_char_whitelist: "" });
      }
    } finally {
      crop.width = crop.height = 0;
    }
    signal.throwIfAborted();
    const first = await worker.recognize(canvas, { rotateAuto: true });
    const codes = printedIsbns(first.data.text);
    if (codes.length) return codes;
    signal.throwIfAborted();
    // A tightly framed ISBN can look like a single line rather than a text block.
    await worker.setParameters({
      tessedit_pageseg_mode: PSM.SINGLE_BLOCK,
      tessedit_char_whitelist: "ISBNX0123456789-: C",
    });
    const second = await worker.recognize(canvas);
    return printedIsbns(second.data.text);
  } finally {
    signal.removeEventListener("abort", stop);
    stop();
  }
}

export async function scanIsbn(file: File, signal: AbortSignal, onPrint: () => void) {
  signal.throwIfAborted();
  const canvas = document.createElement("canvas");
  try {
    const context = await drawPhoto(file, canvas, signal);
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
    const labels = findLabels(pixels);
    const codes = new Set<string>();
    for (const label of labels) {
      await new Promise(resolve => setTimeout(resolve, 0));
      signal.throwIfAborted();
      for (const code of readStripes(pixels, [label])) codes.add(code);
    }
    // The shadow retry can mutate the pixels; keep it after the profile pass.
    for (const code of await decodeBarcodes(pixels)) codes.add(code);
    signal.throwIfAborted();
    if (!codes.size) {
      for (const code of await readRotated(context, signal)) codes.add(code);
    }
    if (!codes.size || labels.length > 1) {
      const crop = document.createElement("canvas");
      try {
        for (const label of labels) {
          signal.throwIfAborted();
          const ctx = magnify(canvas, label, crop);
          const result = await decodeBarcodes(ctx.getImageData(0, 0, crop.width, crop.height), false);
          for (const code of result) codes.add(code);
        }
      } finally {
        crop.width = crop.height = 0;
      }
    }
    signal.throwIfAborted();
    if (codes.size) return [...codes];
    onPrint();
    return await readPrint(canvas, labels, signal);
  } finally {
    canvas.width = canvas.height = 0;
  }
}
