import { readFile } from "node:fs/promises";
import path from "node:path";

// Serve only these pinned package assets, from this origin, as static build output.
const assets = {
  "reader.wasm": ["zxing-wasm/dist/reader/zxing_reader.wasm", "application/wasm"],
  "worker.min.js": ["tesseract.js/dist/worker.min.js", "text/javascript"],
  "worker.min.js.LICENSE.txt": ["tesseract.js/dist/worker.min.js.LICENSE.txt", "text/plain"],
  "core.js": ["tesseract.js-core/tesseract-core-lstm.wasm.js", "text/javascript"],
  "eng.traineddata.gz": ["@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz", "application/gzip"],
  "LICENSE-MIT.txt": ["zxing-wasm/LICENSE", "text/plain"],
  "LICENSE-Apache.txt": ["tesseract.js-core/LICENSE", "text/plain"],
};

export const dynamic = "force-static";
export const dynamicParams = false;

export function generateStaticParams() {
  return Object.keys(assets).map(asset => ({ asset }));
}

export async function GET(_request: Request, { params }: { params: Promise<{ asset: string }> }) {
  const { asset } = await params;
  if (!Object.hasOwn(assets, asset)) return new Response(null, { status: 404 });
  const [file, type] = assets[asset as keyof typeof assets];
  const bytes = await readFile(path.join(process.cwd(), "node_modules", file));
  return new Response(bytes, { headers: { "Content-Type": type } });
}
