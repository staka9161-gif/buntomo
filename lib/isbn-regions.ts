export type Label = { left: number; top: number; width: number; height: number; score: number };

// A line of bars has strong horizontal gradients and much weaker vertical
// ones. Work in small tiles so fine labels survive even on a busy cover.
export function findLabels({ width, height, data }: ImageData): Label[] {
  const tile = 8;
  const cols = Math.floor(width/tile), rows = Math.floor(height/tile);
  const scores = new Float32Array(cols * rows);
  const labels: Label[] = [];
  const stride = width*4;
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      let dx = 0, dy = 0;
      for (let y = 0; y < tile-1; y+=2) {
        let i = ((row*tile+y)*width + col*tile)*4+1;
        for (let x = 0; x < tile-1; x++,i+=4) {
          dx += Math.abs(data[i]-data[i+4]);
          dy += Math.abs(data[i]-data[i+stride]);
        }
      }
      if (dx > 300 && dx > dy*1.6) scores[row*cols+col] = Math.min(dx - dy, 1600);
    }
  }
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const idx = y * cols;
      if (!scores[idx+x]) continue;
      const start = x;
      let sum = 0;
      let right = x;
      for (; x < cols && x <= right + 2; x++) {
        if (scores[idx+x]) {
          right = x;
          sum += scores[idx+x];
        }
      }
      const span = right - start + 1;
      if (span < 7 || sum < span*300) continue;
      let top = y, bottom = y;
      const density = (row: number) => {
        let hits = 0;
        for (let i = start; i <= right; i++) if (scores[row*cols+i]) hits++;
        return hits / span;
      };
      while (top > 0 && density(top-1) > .48) top--;
      while (bottom+1 < rows && density(bottom+1) > .48) bottom++;
      const depth = bottom - top + 1;
      if (depth < 2 || depth > span) continue;
      labels.push({ left: start*tile, top: top*tile, width: span*tile, height: depth*tile,
        score: sum * Math.min(depth,span/3) / Math.sqrt(span) });
    }
  }
  const selected: Label[] = [];
  for (const label of labels.sort((a,b) => b.score - a.score)) {
    if (selected.some(r => Math.abs(r.left + r.width/2 - label.left - label.width/2) < (r.width+label.width)*.3 &&
      Math.abs(r.top + r.height/2 - label.top - label.height/2) < (r.height+label.height)*.45)) continue;
    selected.push(label);
    if (selected.length === 6) break;
  }
  return selected;
}
