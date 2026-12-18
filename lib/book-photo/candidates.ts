export type Line = {
  text: string;
  score: number;
  x: number;
  y: number;
  len: number;
  size: number;
  vert: boolean;
  angle: number;
  strips?: ImageData[];
};

export type Candidate = {
  title: string;
  author: string;
  volume: string;
  publisher: string;
  imprint: string;
  lines: string[];
  uncertain: boolean;
};

export function blankCandidate(lines: string[] = []): Candidate {
  return { title: "", author: "", volume: "", publisher: "", imprint: "", lines, uncertain: true };
}

function key(text: string) {
  return text.normalize("NFKC").toLowerCase()
    .replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 96))
    .replace(/[\s・ー=\-]/g, "");
}

export function cleanRead(text: string) {
  return text.normalize("NFKC").trim().replace(/[·•]/g, "・")
    .replace(/(?<=[^\x00-\x7f])\s+|\s+(?=[^\x00-\x7f])/g, "")
    .replace(/^[|「」『』、。]+|[|「」『』、。]+$/g, "").replace(/^1・(?=[ァ-ヿ])/, "I・");
}

// Shoka's secondary reader can correct kana, but shouldn't replace unrelated words.
export function reconcile(text: string, checks: { text: string; confidence: number }[]) {
  const original = cleanRead(text);
  const kanaKey = (s: string) => s.replace(/[・ー=]/g, "")
    .replace(/[ァィゥェォッャュョ]/g, c => String.fromCharCode(c.charCodeAt(0) + 1));
  for (const check of checks.sort((a, b) => b.confidence - a.confidence)) {
    const other = cleanRead(check.text).replace(/\s/g, "");
    if (check.confidence < 57 || !other) continue;
    const fixed = original.replace(/[アイウエオツヤユヨ]/g, (c, i) => {
      const small = String.fromCharCode(c.charCodeAt(0) - 1);
      const span = original.slice(Math.max(0, i - 2), i) + small + original.slice(i + 1, i + 2);
      return i > 0 && other.includes(span) ? small : c;
    });
    if (fixed !== original) return fixed;
    if (kanaKey(original) === kanaKey(other) && /[ァィゥェォッャュョー=]/.test(other)) {
      return other.replace(/=/g, "＝");
    }
    if (check.confidence >= 68 && /^[A-Z]・[ァ-ヿー]+$/.test(other) &&
        other.length >= original.length && other.includes(original.replace(/^.*?・/, "").slice(0, 3))) {
      return other;
    }
  }
  return original;
}

// General Japanese imprint names, not a user's library.
const presses: Record<string, string[]> = {
  岩波書店: ["岩波文庫", "岩波新書", "岩波現代文庫", "岩波ジュニア新書"],
  講談社: ["講談社文庫", "講談社学術文庫", "講談社文芸文庫", "講談社現代新書", "ブルーバックス"],
  新潮社: ["新潮文庫", "新潮新書", "新潮選書"],
  筑摩書房: ["ちくま文庫", "ちくま学芸文庫", "ちくま新書", "ちくまプリマー新書"],
  河出書房新社: ["河出文庫", "河出新書"],
  集英社: ["集英社文庫", "集英社新書", "ジャンプコミックス"],
  小学館: ["小学館文庫", "小学館新書", "ガガガ文庫"],
  文藝春秋: ["文春文庫", "文春新書"],
  KADOKAWA: ["角川文庫", "角川新書", "角川ソフィア文庫", "電撃文庫", "富士見ファンタジア文庫"],
  中央公論新社: ["中公文庫", "中公新書", "中公新書ラクレ"],
  光文社: ["光文社文庫", "光文社新書", "光文社古典新訳文庫"],
  早川書房: ["ハヤカワ文庫", "ハヤカワ文庫SF", "ハヤカワ文庫NV", "ハヤカワ文庫JA"],
  東京創元社: ["創元推理文庫", "創元SF文庫"],
  平凡社: ["平凡社新書", "平凡社ライブラリー"],
  祥伝社: ["祥伝社文庫", "祥伝社新書"],
  徳間書店: ["徳間文庫"],
  朝日新聞出版: ["朝日文庫", "朝日新書"],
  "PHP研究所": ["PHP文庫", "PHP新書"],
  白水社: ["白水Uブックス"],
  双葉社: ["双葉文庫"],
};
const labels = Object.entries(presses).flatMap(([publisher, imprints]) =>
  [...imprints, ""].map(imprint => ({ publisher, imprint, name: key(imprint || publisher) }))
).sort((a, b) => b.name.length - a.name.length);

export function pressLine(text: string) {
  const target = key(text);
  const match = labels.find(l => target === l.name || (l.name.length >= 3 && target.includes(l.name)));
  if (match) return match;
  const near = labels.filter(l => l.name.length >= 4 && l.name.length === target.length &&
    l.name.slice(0, 2) === target.slice(0, 2) && [...l.name].filter((c, i) => c !== target[i]).length === 1);
  if (near.length === 1) return near[0];
  if (/^.{2,14}(?:文庫|新書|コミックス)$/.test(text)) return { imprint: text, publisher: "" };
  if (/^.{2,16}(?:出版|出版社|書房|書店|書院|書籍|出版会)$/.test(text)) return { publisher: text, imprint: "" };
  return null;
}

function splitSpines(lines: Line[]) {
  const usable = lines.map(l => ({ ...l, text: cleanRead(l.text) })).filter(l =>
    l.score >= .52 && /\p{L}/u.test(l.text) && !/^(?:[¥￥]\d+|[+十]税|定価|税込|\d+円)/.test(l.text));
  // Project onto the axis perpendicular to the median spine, accounting for tilt.
  const vertical = usable.filter(l => l.vert && l.len > l.size * 2);
  const angles = vertical.map(l => l.angle).sort((a, b) => a - b);
  const axis = angles[Math.floor(angles.length / 2)] || Math.PI / 2;
  const columns = usable.map(l => ({
    ...l, press: pressLine(l.text), col: l.x * Math.sin(axis) - l.y * Math.cos(axis),
  }));
  let anchors = columns.filter(l => l.press && l.vert).sort((a, b) => a.col - b.col)
    .filter((l, i, all) => !i || l.col - all[i - 1].col > Math.min(l.size, all[i - 1].size));
  if (anchors.length < 2) {
    const big = columns.filter(l => l.vert && !l.press && l.text.length >= 2 &&
      l.len / l.size >= 2 && !/[訳著編]$/.test(l.text));
    const max = Math.max(...big.map(l => l.size));
    anchors = big.filter(l => l.size > max * .79).sort((a, b) => a.col - b.col)
      .filter((l, i, all) => !i || l.col - all[i - 1].col > max * 1.08);
    if (anchors.length < 2 || !anchors.every(l => l.len / l.size > 3.1) || vertical.length < anchors.length * 2) {
      return [columns];
    }
  }
  const groups = anchors.map((): typeof columns => []);
  for (const line of columns) {
    const distances = anchors.map(a => Math.abs(a.col - line.col));
    groups[distances.indexOf(Math.min(...distances))].push(line);
  }
  return groups;
}

const edition = /[（(【]?(?:新装版|新版|改訂版|完全版|増補版|文庫版|第?\d+巻|第\d+版)[）)】]?$/;

export function readBooks(lines: Line[], surnames: string[]): Candidate[] {
  return splitSpines(lines).map(group => {
    const press = group.find(l => l.press?.imprint)?.press || group.find(l => l.press)?.press;
    const pool = group.filter(l => !l.press && l.text.length > 1 &&
      !/^(?:ISBN|[A-Z]\d+|[0-9]+円)/i.test(l.text) && l.text.match(edition)?.[0] !== l.text);
    const latin = pool.filter(l => /^[A-Za-zÀ-ž .'-]+$/.test(l.text) && l.score > .78);
    const japanese = pool.filter(l => /[ぁ-ヿ一-龯々]/.test(l.text));
    const primary = japanese.length ? japanese : pool;
    const title = primary.filter(l => !/(訳|訳者|監修|著|著者|編著)$/.test(l.text))
      .sort((a, b) => b.size * b.score - a.size * a.score)[0];
    const raw = title?.text || "";
    const suffix = raw.match(edition)?.[0] || "";
    const volume = suffix || group.find(l => l.text.match(edition)?.[0] === l.text)?.text || "";
    const writers = [];
    for (const line of primary) {
      if (line === title) continue;
      let text = line.text.replace(/(?:著|作|著者)$/, "");
      if (/(?:訳|編訳|監修|解説|訳者)$/.test(text)) {
        const prefix = text.match(/^((?:[A-Z]・)?[ァ-ヿー・=]+)(?:[一-龯々]{2,8})訳$/);
        if (!prefix) continue;
        text = prefix[1];
      }
      if (text.length >= 2 && text.length <= 60) {
        writers.push({ text, score: line.score * line.size * (/[・=]/.test(text) ? 1.4 : 1) });
      }
    }
    let author = writers.sort((a, b) => b.score - a.score)[0]?.text || "";
    if (!author && japanese.length) author = latin.sort((a, b) => a.x - b.x).map(l => l.text).join(" ");
    const family = author.split("・").at(-1);
    if (family && author.includes("・")) {
      const known = surnames.find(s => key(s) === key(family));
      if (known) author = author.slice(0, -family.length) + known;
    }
    return {
      title: raw.slice(0, raw.length - suffix.length), author, volume,
      publisher: press?.publisher || group.find(l => l.press?.publisher)?.press?.publisher || "",
      imprint: press?.imprint || "", lines: [...new Set(group.map(l => l.text))],
      uncertain: !title || title.score < .78 || !author,
    };
  });
}

export function similarity(book: Candidate, others: Candidate[]) {
  const title = key(book.title);
  if (!title) return "";
  let warning = "";
  for (const other of others) {
    if (book === other) continue;
    const name = key(other.title);
    if (title === name) {
      if (key(book.volume) === key(other.volume) && key(book.author) === key(other.author)) return "重複の可能性";
      warning = "同名・巻違い";
    } else if (!warning && name.length >= 4 && name.length === title.length &&
      [...name].filter((c, i) => c !== title[i]).length === 1) warning = "類似の書名";
  }
  return warning;
}
