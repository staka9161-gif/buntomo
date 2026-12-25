import { readFileSync } from "node:fs";
import { prepareZXingModule } from "zxing-wasm/reader";
import { prepareZXingModule as prepareWriter, writeBarcode } from "zxing-wasm/writer";
import { describe, expect, it } from "vitest";
import { findLabels } from "./isbn-regions";
import { readStripes } from "./isbn-stripes";
import { decodeBarcodes, decodeCameraFrame } from "./isbn-photo";
import { bookBarcodes, printedIsbns } from "./isbn-scan";

describe("ISBN camera input", () => {
  it("decodes an image of two stacked EAN-13 symbols with the local WASM reader", async () => {
    const wasm = (name: "reader" | "writer") =>
      Uint8Array.from(readFileSync(`node_modules/zxing-wasm/dist/${name}/zxing_${name}.wasm`)).buffer;
    prepareZXingModule({ overrides: { wasmBinary: wasm("reader") } });
    prepareWriter({ overrides: { wasmBinary: wasm("writer") } });
    const width = 360, height = 240;
    const data = new Uint8ClampedArray(width * height * 4).fill(255);
    for (const [index, value] of ["9784152089267", "1920093007504"].entries()) {
      const { symbol } = await writeBarcode(value, { format: "EAN13" });
      for (let y = 0; y < symbol.height; y++) {
        for (let x = 0; x < symbol.width * 3; x++) {
          const offset = ((y + 30 + index * 110) * width + x + 35) * 4;
          data.fill(symbol.data[y * symbol.width + Math.floor(x / 3)], offset, offset + 3);
        }
      }
    }
    const frame: ImageData = { width, height, data, colorSpace: "srgb" };
    expect(await decodeBarcodes(frame)).toEqual(["9784152089267"]);
    expect(await decodeCameraFrame(frame)).toEqual({ codes: ["9784152089267"], priceOnly: false });

    const topOnly = data.slice();
    topOnly.fill(255, 120 * width * 4);
    expect(await decodeCameraFrame({ ...frame, data: topOnly })).toEqual({ codes: ["9784152089267"], priceOnly: false });
    const bottomOnly = data.slice();
    bottomOnly.fill(255, 0, 120 * width * 4);
    expect(await decodeCameraFrame({ ...frame, data: bottomOnly })).toEqual({ codes: [], priceOnly: true });
    expect(await decodeBarcodes({ ...frame, data: bottomOnly })).toEqual([]);
  });

  it("matches a small blurred EAN label, not a price or a single stripe", async () => {
    prepareWriter({ overrides: { wasmBinary: Uint8Array.from(readFileSync(
      "node_modules/zxing-wasm/dist/writer/zxing_writer.wasm")).buffer } });
    for (const value of ["9784101006024", "9791234567896", "1920093007504", "4901234567894"]) {
      const { symbol } = await writeBarcode(value, { format: "EAN13" });
      const width = 360, height = 180;
      const data = new Uint8ClampedArray(width * height * 4).fill(255);
      for (let y = 52; y < 118; y++) {
        for (let x = 0; x < symbol.width * 2; x++) {
          const offset = (y * width + x + 68) * 4;
          const i = Math.floor(x/2);
          const level = 42 + .56 * symbol.data[i] + .10 * (symbol.data[i + (x % 2 ? 1 : -1)] ?? 255);
          data.fill(level, offset, offset + 3);
        }
      }
      const image: ImageData = { width, height, data, colorSpace: "srgb" };
      const labels = findLabels(image);
      expect(labels.length).toBeGreaterThan(0);
      expect(readStripes(image, labels)).toEqual(value.startsWith("97") ? [value] : []);
      expect(readStripes(image, [{ ...labels[0], height: 1 }])).toEqual([]);
    }
  });

  it("rejects an empty frame and a repeated barcode guide", () => {
    const width = 600, height = 180;
    const data = new Uint8ClampedArray(width * height * 4).fill(255);
    const frame: ImageData = { width, height, data, colorSpace: "srgb" };
    expect(findLabels(frame)).toEqual([]);
    for (let i = 0; i < width * height; i++) {
      if ([0, 1, 5, 8, 9, 10, 11, 14, 15].includes(i % 20)) data.fill(0, i * 4, i * 4 + 3);
    }
    expect(readStripes(frame, findLabels(frame))).toEqual([]);
  });

  it("filters the price barcode regardless of order and deduplicates retries", () => {
    expect(bookBarcodes(["1920093007504", "9784152089267", "9784152089267"])).toEqual(["9784152089267"]);
  });

  it("keeps distinct book codes for selection", () => {
    expect(bookBarcodes(["9784152089267", "9791234567896"])).toEqual(["9784152089267", "9791234567896"]);
  });

  it("ignores unrelated EANs, music numbers, truncated and invalid barcodes", () => {
    expect(bookBarcodes(["4901234567894", "9790060115615", "4101006024", "9784101006025"])).toEqual([]);
  });

  it("reads ISBN-10 with X, full-width numbers and category suffixes", () => {
    expect(printedIsbns("ISBN-10: 0-8044-2957-X\nＩＳＢＮ：９７８－４－１０－１００６０２－４ C0197"))
      .toEqual(["9780804429573", "9784101006024"]);
  });

  it("handles spaced barcode captions, ISBN prefixes and mixed 10/13 digit copies", () => {
    expect(printedIsbns("9 784101 006024\nISBN-13: 9784101006024\nISBN4–10–100602–4\n1920093007504"))
      .toEqual(["9784101006024"]);
  });

  it("does not search prices, unrelated labelled numbers or substrings of invalid codes", () => {
    expect(printedIsbns("1920093007504\nISBN9784101006025\n1234101006024\nTEL 4101006024\n0000000000\n978410100602400")).toEqual([]);
  });
});
