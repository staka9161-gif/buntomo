import works from "./works.json";
import { genres, regions, type Classification, type ClassificationSuggestion } from "./model";

type BookInfo = {
  title: string;
  author: string;
  publishedDate?: string | null;
  description?: string | null;
  sourceData?: string | null;
};

// Local editorial entries override edition dates and ambiguous publication countries.
// Japanese works use a setting/model, not the publisher's address.
const overrides: Record<string, [region: string | null, year: number, subgenre: string]> = {
  Q1376060: ["JP-15", 1935, "純文学"], // 雪国
  Q1190533: ["JP-38", 1906, "純文学"], // 坊っちゃん
  Q1007788: ["JP-22", 1947, "純文学"], // 斜陽
  Q1076912: ["JP-26", 1915, "短編小説"], // 羅生門
  Q2518946: ["JP-26", 1956, "心理小説"], // 金閣寺
  Q2623003: ["JP-13", 1914, "純文学"], // こころ
  Q1147583: ["JP-13", 1948, "私小説"], // 人間失格
  Q9073935: ["JP-13", 1908, "教養小説"], // 三四郎
  Q3960523: ["JP-42", 1966, "歴史小説"], // 沈黙
  Q858331: ["JP-24", 1954, "恋愛小説"], // 潮騒
  Q194551: [null, 1940, "短編小説"], // 走れメロス (NDL reference 1000244878)
  Q165318: ["RU", 1866, "心理小説"], // 罪と罰
  Q178869: ["CO", 1967, "マジックリアリズム"], // 百年の孤独
};

const aliases = new Map([
  ["ドストエフスキー", "フョードル・ドストエフスキー"], ["ドストエフスキイ", "フョードル・ドストエフスキー"],
  ["トルストイ", "レフ・トルストイ"], ["カフカ", "フランツ・カフカ"],
  ["ガルシアマルケス", "ガブリエル・ガルシア＝マルケス"],
  ["mccarthycormac", "コーマック・マッカーシー"], ["夏目金之助", "夏目漱石"],
  ["オーウェル", "ジョージ・オーウェル"], ["ヘッセ", "ヘルマン・ヘッセ"],
  ["森鴎外", "森鷗外"], ["芥川竜之介", "芥川龍之介"], ["宮澤賢治", "宮沢賢治"],
  ["アガサクリスティー", "アガサ・クリスティ"], ["コナンドイル", "アーサー・コナン・ドイル"],
]);
function compact(value: string) {
  return value.normalize("NFKC").toLowerCase().replace(/[\s・•=,、.\-]/g, "");
}
function titleKey(value: string) {
  return compact(value.normalize("NFKC").trim()
    .replace(/\s*\([^()]*小説\)$/, "")
    .replace(/^(?:新訳|新装版|改訳版)\s*/, "")
    .replace(/\(?(?:新訳版|新装版|改版|文庫版)\)?$/, "").trim()
    .replace(/(?:\s+|\()([上中下]巻?)\)?$/, ""))
    .replace(/^坊つちやん$/, "坊っちゃん").replace(/^雪國$/, "雪国")
    .replace(/^サピエンス全史文明の構造と人類の幸福$/, "サピエンス全史");
}
const byTitle = new Map<string, typeof works>();
for (const work of works) {
  const key = titleKey(work.title);
  const list = byTitle.get(key) ?? [];
  list.push(work);
  byTitle.set(key, list);
}
function findWork(book: BookInfo) {
  const first = compact(book.author.normalize("NFKC").split(/[/;、\n]/)[0].trim()
    .replace(/,\s*\d{4}.*/, "").replace(/(?:\((?:著者?|作|原作)\)|原作|著|\s作)$/, ""));
  if (!first) return;
  const name = compact(aliases.get(first) ?? first);
  const candidates = byTitle.get(titleKey(book.title))?.filter(w => compact(w.author) === name);
  if (candidates?.length === 1) return candidates[0];
}

const genreRules: [string, RegExp][] = [
  ["comics_children", /漫画|マンガ|コミック|絵本|児童書|童話/],
  ["nonfiction", /ノンフィクション|評伝|伝記|自伝(?!的?小説)|回想録|ルポルタージュ/],
  ["essay", /エッセイ|エッセー|随筆/],
  ["travel", /紀行|旅行ガイド|登山ガイド|旅行記/],
  ["fiction", /小説|フィクション|ミステリ|ファンタジー|純文学|ディストピア|マジック・?リアリズム|ロマンス|ホラー|サスペンス|スリラー|不条理文学|SF文学|短編集|長編小説|\bSF\b/i],
  ["poetry_drama", /詩集|短歌|俳句|戯曲|詩歌|^詩$|物語詩|悲劇|喜劇|歴史劇/],
  ["technology", /プログラミング|機械学習|人工知能|エンジニア|データベース|ソフトウェア|Python|JavaScript|工学/i],
  ["business", /経済学|経営|マーケティング|ビジネス|会計学|資産運用|投資信託/],
  ["psychology", /心理学|心理療法|人間関係/],
  ["selfhelp", /自己啓発|キャリア|時間管理|習慣化/],
  ["history", /世界史|日本史|歴史|地理学|考古学|人類史|人類学/],
  ["religion", /宗教|キリスト教|仏教|神話|民俗学/],
  ["humanities", /哲学|倫理学|思想史|人類学|言語学/],
  ["science", /数学|物理学|化学|天文学|科学|生物学|統計学|微分積分/],
  ["education", /教育|英会話|語学|学習法|英文法/],
  ["health", /医学|医療|看護|介護|福祉|健康法/],
  ["society", /政治|憲法|法律|社会学|国際関係/],
  ["arts", /美術|音楽|芸術|絵画|映画史|写真集/],
  ["lifestyle", /料理|レシピ|手芸|収納術|家事/],
  ["other", /図鑑|事典|辞典/],
];
const subgenreTerms: [RegExp, string][] = [
  [/マジック・?リアリズム|魔術的リアリズム/, "マジックリアリズム"],
  [/探偵小説|ディテクティブ・フィクション|ミステリ/, "ミステリー"],
  [/サイエンス・フィクション|\bSF\b/i, "SF"],
  [/スパイ小説/, "スパイスリラー"], [/心理小説|サイコロジカル・フィクション/, "心理小説"],
  [/ディストピア/, "ディストピア"], [/不条理文学/, "不条理小説"],
  [/冒険フィクション/, "冒険小説"], [/ロマンティック・フィクション/, "恋愛小説"],
];

// Accept only explicit NDC fields; neither ISBN nor publisher is a subject code.
function ndcGenre(source: string | null | undefined) {
  if (!source) return;
  try {
    const raw = JSON.parse(source);
    const value = raw?.ndl?.ndc10 ?? raw?.ndl?.ndc9 ?? raw?.ndl?.ndc ?? raw?.ndc;
    const ndc = String(Array.isArray(value) ? value[0] : value).trim();
    if (!/^\d{3}(?:\.\d+)?$/.test(ndc)) return;
    const rules: [RegExp, string][] = [
      [/^9[1-8]3/, "fiction"], [/^9[1-8]4/, "essay"], [/^9[1-8][12]/, "poetry_drama"],
      [/^916|^28/, "nonfiction"], [/^007|^5[0-8]/, "technology"], [/^159/, "selfhelp"],
      [/^14/, "psychology"], [/^1[6789]|^38/, "religion"], [/^1/, "humanities"],
      [/^2/, "history"], [/^33|^67/, "business"], [/^37|^8/, "education"],
      [/^3/, "society"], [/^49/, "health"], [/^4/, "science"], [/^59/, "lifestyle"],
      [/^726\.1/, "comics_children"], [/^7[0-7]/, "arts"],
    ];
    const id = rules.find(([pattern]) => pattern.test(ndc))?.[1];
    if (id) return { id, ndc };
  } catch {
    // Some older books have non-JSON source data.
  }
}

function setting(title: string, description: string) {
  const matches = regions.japan.filter(r => {
    const place = r.label.replace(/[都府県]$/, "");
    return title.includes(r.label) ||
      [r.label, place].some(name => ["を舞台", "が舞台", "を中心に描"].some(s => description.includes(name + s)));
  });
  if (matches.length === 1) return matches[0].code;
}

export function suggestClassification(book: BookInfo): ClassificationSuggestion {
  const work = findWork(book);
  const manual = work && overrides[work.id];
  const description = book.description?.slice(0, 1600) ?? "";
  const sources: string[] = [];
  const draft: Classification = {
    literatureScope: "japan", countryCode: null, prefectureCode: null,
    era: "", mainGenreId: "", subgenreIds: [], customGenreTags: [],
  };
  const country = work?.country && work.nationality && work.country !== work.nationality
    ? "" : work?.country || work?.nationality;
  if (manual) sources.push("作品辞書");
  if (manual?.[0]) {
    if (manual[0].startsWith("JP-")) draft.prefectureCode = manual[0];
    else {
      draft.literatureScope = "world";
      draft.countryCode = manual[0];
    }
  } else if (country && country !== "JP" && regions.world.some(r => r.code === country)) {
    draft.literatureScope = "world";
    draft.countryCode = country;
    sources.push(work?.country ? "原作の国" : "著者の国籍（参考）");
  } else if (!work || country === "JP") {
    draft.prefectureCode = setting(book.title, description) ?? null;
    if (draft.prefectureCode) sources.push("書誌の地名（推定）");
  }
  const publication = description.match(/(?:初出|原著初版|原作発表)[:：\s]*(\d{4})年/);
  if (work) draft.era = String(manual?.[1] ?? work.year);
  else if (publication && /^[1-9]/.test(publication[1])) {
    draft.era = publication[1];
    sources.push("内容紹介の初出年");
  }
  const ndc = ndcGenre(book.sourceData);
  const signals = [work?.genres.join(" ") ?? "", book.title, description];
  const matchGenre = (value: string) => genreRules.find(([, rule]) => rule.test(value))?.[0];
  const publicGenre = matchGenre(signals[0]);
  if (manual) draft.mainGenreId = "fiction";
  else if (publicGenre) draft.mainGenreId = publicGenre;
  else if (ndc) {
    draft.mainGenreId = ndc.id;
    sources.push("NDC " + ndc.ndc);
  } else {
    draft.mainGenreId = matchGenre(book.title) ?? matchGenre(description) ?? "";
    if (draft.mainGenreId) sources.push("書名・内容紹介（推定）");
  }
  const genre = genres.find(g => g.id === draft.mainGenreId);
  if (genre) {
    const text = signals.join(" ");
    const terms = manual ? [manual[2]] : subgenreTerms.filter(([re]) => re.test(text)).map(([, label]) => label);
    draft.subgenreIds = genre.groups.flatMap(g => g.subgenres)
      .filter(s => terms.includes(s.label) || (!manual && s.label.length >= 3 && text.includes(s.label)))
      .slice(0, 3).map(s => s.id);
  }
  const editionYear = book.publishedDate?.trim().match(/^([1-9]\d{3})(?:[-./年]|\d{2}|$)/)?.[1];
  return { draft, sources, wikidataId: work?.id, editionYear: draft.era ? undefined : editionYear };
}
