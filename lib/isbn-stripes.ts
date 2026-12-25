import type { Label } from "./isbn-regions";
import { bookBarcodes } from "./isbn-scan";

// Low resolution EAN-13: match the luminance profile instead of rounding
// narrow, blurred stripes to a whole number of black or white pixels.
const left = ["0001101","0011001","0010011","0111101","0100011","0110001","0101111","0111011","0110111","0001011"];
const parity = "LGGLGLRRRRRR"; // the leading 9 in book codes
const templates = [...parity].map(type => left.map(bits => {
  const code = type === "G" ? [...bits].reverse() : [...bits];
  return code.map(c => (type === "L") === (c === "1") ? 1 : -1);
}));

function sample(line: Float32Array, x: number) {
  const i = Math.floor(x);
  return line[i] + (line[i + 1] - line[i]) * (x - i);
}

function smooth(amount: number) {
  return templates.map((digits, k) => digits.map(bits => bits.map((value,i) =>
    value * (1-amount*2) + amount * ((bits[i-1] ?? (k < 6 ? 1 : -1)) + (bits[i+1] ?? (k < 6 ? -1 : 1))))
  ));
}
const smoothed = smooth(.265);
const soft = smooth(.15);

// For a blurred image, compare the pixels to the expected profile AFTER
// resampling. Each digit has fixed neighbouring colours at its two edges.
function blurred(bits: number[], pos: number, side: number) {
  const k = Math.floor(pos);
  const from = k < 0 ? side : bits[k];
  const to = k >= 6 ? -side : bits[k + 1];
  return from + (to - from) * (pos - k);
}

function match(line: Float32Array, start: number, end: number, skew: number, patterns: number[][][]) {
  const step = (end - start) / 95;
  // Perspective correction: shift the middle while keeping the endpoints fixed.
  const at = (t: number) => start + t * step + skew * t * (95 - t) / (47 * 48);
  const guard = (i: number) => (sample(line,at(i+.5)) + sample(line,at(i+2.5))) / 2 - sample(line,at(i+1.5));
  if (guard(0) < -30 || guard(92) < -30 || guard(46) < -20) return;
  let code = "9";
  // Normalized correlation makes the comparison independent of local lighting.
  let confidence = 0;
  for (let k = 0; k < 12; k++) {
    const t = 3 + 7*k + (k >= 6 ? 5 : 0);
    const from = at(t), to = at(t+7);
    const a = Math.ceil(from), b = Math.ceil(to), n = b-a;
    const frequency = 7 / (to - from);
    let sum = 0, squares = 0;
    for (let x = a; x < b; x++) {
      sum += line[x];
      squares += line[x]*line[x];
    }
    const energy = n * squares - sum * sum;
    if (energy < n*n*20) return;
    let best = 0, digit = -1;
    for (let d = 0; d < 10; d++) {
      const bits = patterns[k][d];
      let dot = 0, bias = 0, power = 0;
      for (let x = a; x < b; x++) {
        const p = (x-from) * frequency - .5;
        const expected = blurred(bits,p,k < 6 ? 1 : -1);
        dot += line[x] * expected;
        bias += expected;
        power += expected*expected;
      }
      const score = (n * dot - bias * sum) / Math.sqrt(energy * (n*power - bias*bias));
      if (score > best) { best = score; digit = d; }
    }
    if (best < .50 || (k === 0 && digit !== 7) || (k === 1 && digit < 8)) return;
    confidence += best;
    code += digit;
  }
  if (confidence > 10.45 && bookBarcodes([code]).length) return code;
}

// Parallel edges persist vertically through the body of a barcode.
// Ignore text and background texture before testing candidate boundaries.
function scanLine(line: Float32Array, width: number, votes: Set<string>) {
  const starts: number[] = [], ends: number[] = [];
  let contrast = 0;
  const edges = new Uint32Array(width);
  let count = 0;
  for (let i = 5; i < width - 5; i++) {
    const rise = line[i] - line[i-1];
    const prev = line[i-1] - line[i-2], next = line[i+1] - line[i];
    if (Math.abs(rise) >= 8) contrast += Math.abs(rise);
    if (rise > 6 && rise > prev && rise >= next) {
      count++;
      if (Math.max(line[i-3],line[i-4],line[i-5]) < line[i+1] - 6 ||
          Math.max(line[i-3],line[i-4],line[i-5]) < line[i] - 12) starts.push(i-.5);
    }
    if (rise < -6 && rise < prev && rise <= next) {
      count++;
      if (Math.max(line[i+2],line[i+3],line[i+4]) < line[i-2] - 6 ||
          Math.max(line[i+2],line[i+3],line[i+4]) < line[i-1] - 12) ends.push(i-.5);
    }
    edges[i] = count;
  }
  if (contrast < 450) return;
  let attempts = 0;
  for (const a of starts) for (const b of ends) {
    if (b - a < 68 || b - a > 510) continue;
    if (b-a < width*.32) continue;
    const n = edges[Math.ceil(b)] - edges[Math.ceil(a)];
    if (n < 20 || n > 82) continue;
    const w = (b - a) / 95;
    const quiet = (x: number, dir: number) => {
      const white = (sample(line,x-dir*2) + sample(line,x-dir*4))/2;
      return sample(line,x+dir*w*2.5) > white + 8 && sample(line,x+dir*w*.5) > white + 7;
    };
    if (!quiet(a,1) || !quiet(b,-1)) continue;
    if (Math.abs(line[Math.floor(a)-4] - line[Math.floor(a)-2]) > 25 ||
        Math.abs(line[Math.ceil(b)+4] - line[Math.ceil(b)+2]) > 25) continue;
    // Bound work on dense textures that resemble a barcode.
    if (++attempts > 48) return;
    for (const da of [0,.42,-.42]) for (const db of [0,.42,-.42]) {
      for (const skew of [0,-.33,.33,-.66,.66,-1,1,-1.33,1.33,-1.66,1.66,-2,2]) {
        const result = match(line, a+da, b+db, skew*w, templates)
          || match(line, a+da, b+db, skew*w, smoothed)
          || match(line, a+da, b+db, skew*w, soft);
        if (result) { votes.add(result); break; }
      }
    }
  }
}

export function readStripes({ width, data }: ImageData, labels: Label[]) {
  const matches = new Set<string>();
  for (const label of labels) {
    if (label.width > 720) continue;
    const hits = new Map<string, number>();
    const start = Math.max(0,label.left - 24);
    const len = Math.min(width - start, label.width + 48);
    const line = new Float32Array(len);
    for (let y = label.top; y < label.top + label.height; y += Math.max(2,Math.floor(label.height/20))) {
      for (let x = 0; x < len; x++) {
        const i = 4 * (width * y + start + x);
        line[x] = 255 - (data[i] + 2*data[i+1] + data[i+2]) / 4;
      }
      const votes = new Set<string>();
      scanLine(line, len, votes);
      for (const code of votes) hits.set(code, (hits.get(code) ?? 0) + 1);
      if (hits.size === 1 && [...hits.values()][0] >= 6) break;
    }
    const [first, second] = [...hits].sort((a,b) => b[1] - a[1]);
    if (first && first[1] >= 3 && (!second || first[1] > second[1]*2)) matches.add(first[0]);
  }
  return [...matches];
}
