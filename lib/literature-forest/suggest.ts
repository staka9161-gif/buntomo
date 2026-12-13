import works from "./works.json";
import { supplements, type Supplement } from "./supplements";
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
  Q1968701: ["JP-38", 1967, "純文学"], // 万延元年のフットボール https://book.asahi.com/article/14860200
  Q30608679: [null, 2014, "短編小説"], // 女のいない男たち
  Q930520: [null, 1851, "短編小説"], // メキシコの悲劇 https://catalogue.bnf.fr/ark%3A/12148/cb18003756j
  Q1062201: ["JP-26", 1961, "純文学"], // 古都（朝日新聞連載開始）
  Q26505: [null, 1952, "文芸小説"], // 老人と海
  Q137272740: [null, 1991, "心理サスペンス"], // 変身（東野圭吾）
};

// Historical states don't always have a current ISO code in the snapshot.
// Only used after an unambiguous work match, never inferred from a name alone.
const authorRegions = new Map([
  ["レフ・トルストイ", "RU"], ["フョードル・ドストエフスキー", "RU"],
  ["アントン・チェーホフ", "RU"], ["イワン・ツルゲーネフ", "RU"],
  ["チャールズ・ディケンズ", "GB"], ["ウィリアム・シェイクスピア", "GB"],
  ["ルイス・キャロル", "GB"], ["ジェイン・オースティン", "GB"],
  ["エミリー・ブロンテ", "GB"], ["シャーロット・ブロンテ", "GB"],
  ["魯迅", "CN"], ["小林多喜二", "JP"],
]);

const aliases = new Map([
  ["ドストエフスキー", "フョードル・ドストエフスキー"], ["ドストエフスキイ", "フョードル・ドストエフスキー"],
  ["トルストイ", "レフ・トルストイ"], ["カフカ", "フランツ・カフカ"],
  ["ガルシアマルケス", "ガブリエル・ガルシア＝マルケス"],
  ["mccarthycormac", "コーマック・マッカーシー"], ["夏目金之助", "夏目漱石"],
  ["オーウェル", "ジョージ・オーウェル"], ["ヘッセ", "ヘルマン・ヘッセ"],
  ["森鴎外", "森鷗外"], ["芥川竜之介", "芥川龍之介"], ["宮澤賢治", "宮沢賢治"],
  ["アガサクリスティー", "アガサ・クリスティ"], ["コナンドイル", "アーサー・コナン・ドイル"],
  ["tolstoyleo", "レフ・トルストイ"], ["leotolstoy", "レフ・トルストイ"],
  ["tolstoylev", "レフ・トルストイ"], ["トルストイレフニコラエヴィチ", "レフ・トルストイ"],
  ["siloneignazio", "イニャツィオ・シローネ"], ["ignaziosilone", "イニャツィオ・シローネ"],
  ["piatotebethh", "ベス・ピアトート"], ["bethpiatote", "ベス・ピアトート"],
  ["国分功一郎", "國分功一郎"], ["イグナツィオシローネ", "イニャツィオ・シローネ"],
  ["マイケルハワード", "マイケル・エリオット・ハワード"],
  ["piatotebeth", "ベス・ピアトート"], ["ヴィクトールフランクル", "ヴィクトール・E・フランクル"],
]);
function compact(value: string) {
  return value.normalize("NFKC").toLowerCase().replace(/[\s・•=,、.\-]/g, "");
}
const editionPrefix = /^[[(【]?(?:新訳版?|新装版|改訳版|新版|改訂版|文庫版)[\])】]?\s*/;
const editionSuffix = /(?:[[(【](?:[上中下]巻?|新訳版?|新装版|改訳版|新版|改訂版|文庫版|改版)[\])】]|新訳版|新装版|改版|文庫版|\s[上中下]巻?)$/;
function titleKey(value: string) {
  // Strip edition and part markers at the edges only. Keep sequel numbers,
  // subtitles and the names of other works in an omnibus.
  let title = value.normalize("NFKC").trim().replace(editionPrefix, "");
  for (let part = 0; part < 3; part++) {
    const before = title;
    title = title.replace(editionSuffix, "").trim();
    if (before === title) break;
  }
  return compact(title)
    .replace(/^坊つちやん$/, "坊っちゃん").replace(/^雪國$/, "雪国")
    .replace(/^トマスピンチョン全小説ヴァインランド$/, "ヴァインランド")
    .replace(/^アンティコニ:北米先住民のソフォクレス$/, "アンティコニ")
    .replace(/^フッハッ!な純文:[鷗鴎]外から棒一まで笑文学アンソロジー$/, "フッハッ!な純文")
    .replace(/^犯罪者クリミナル$/, "犯罪者")
    .replace(/^サピエンス全史文明の構造と人類の幸福$/, "サピエンス全史");
}
type Work = (typeof works)[number] | Supplement;
const byTitle = new Map<string, Work[]>();
for (const work of [...works, ...supplements]) {
  const keys = new Set([titleKey(work.title)]);
  // Wikidata disambiguators are not part of the printed title. Only strip
  // them on the catalogue side, never discard arbitrary text from a book.
  const qualifier = work.title.match(/ \(([^()]+)\)$/);
  if (qualifier && (/^(?:.+の)?(?:小説|戯曲|短編集|本)$/.test(qualifier[1])
      || work.author === qualifier[1] || work.author.endsWith("・" + qualifier[1]))) {
    keys.add(titleKey(work.title.slice(0, qualifier.index)));
  }
  for (const key of keys) {
    const list = byTitle.get(key) ?? [];
    list.push(work);
    byTitle.set(key, list);
  }
}
function findWork(book: BookInfo) {
  const first = compact(book.author.normalize("NFKC").split(/[/;、\n]/)[0].trim()
    .replace(/,\s*\d{4}.*/, "").replace(/(?:\((?:著者?|作|原作|編)\)|原作|著|\s[作編])$/, ""));
  if (!first) return;
  const name = compact(aliases.get(first) ?? first);
  const key = titleKey(book.title);
  const entries = byTitle.get(key) ?? byTitle.get(key.replace(/\(小説\)$/, ""));
  if (!entries) return;
  const exact = entries.filter(w => compact(w.author) === name);
  if (exact.length) return exact.length === 1 ? exact[0] : undefined;
  if (!/^[ァ-ヺー]{4,}$/.test(first)) return;
  const surnames = entries.filter(w => w.author.endsWith("・" + first));
  if (surnames.length === 1) return surnames[0];
}

const genreRules: [string, RegExp][] = [
  ["comics_children", /漫画|マンガ|コミック|絵本|児童書|童話/],
  ["nonfiction", /ノンフィクション|評伝|伝記|自伝(?!的?小説)|回想録|ルポルタージュ/],
  ["essay", /エッセイ|エッセー|随筆/],
  ["travel", /紀行|旅行ガイド|登山ガイド|旅行記/],
  ["fiction", /小説|フィクション|ミステリ|ファンタジー|純文学|ディストピア|マジック・?リアリズム|ロマンス|ホラー|サスペンス|スリラー|不条理文学|SF文学|短編集|長編小説|\bSF\b/i],
  ["poetry_drama", /詩集|短歌|俳句|戯曲|詩歌|^詩$|物語詩|ソネット/],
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
// A subject mentioned in a blurb (e.g. 看護 or 悲劇) isn't necessarily the
// book's genre. Only use explicit formats as a last resort in prose.
const descriptionGenres: [string, RegExp][] = [
  ["nonfiction", /ノンフィクション|ルポルタージュ|回想録/],
  ["essay", /エッセイ|エッセー|随筆集/],
  ["comics_children", /絵本|児童文学|児童書|漫画作品/],
  ["poetry_drama", /詩集|句集|歌集|戯曲/],
  ["fiction", /小説|短[篇編]集|ミステリ[ーィ]|サスペンス|長[篇編]フィクション/],
  ["travel", /旅行ガイド|旅行記|紀行文/],
];
function catalogueGenre(work: (typeof works)[number]) {
  const text = work.genres.join(" ");
  if (/戦争文学|南部ゴシック|犯罪文学|幻想文学/.test(text) || /(?:小説|短編集|短編小説集)\)$/.test(work.title)) return "fiction";
  if (/散文詩|ナンセンス詩|歌舞伎|不条理演劇/.test(text) || work.title.endsWith("(戯曲)")) return "poetry_drama";
  // The snapshot uses 歴史劇 for historical fiction as well as plays.
  if (work.genres.includes("歴史劇") && work.author !== "ウィリアム・シェイクスピア") return "fiction";
  if (/悲劇|喜劇|歴史劇/.test(text) && !/小説|フィクション/.test(text)) return "poetry_drama";
  return genreRules.find(([, rule]) => rule.test(text))?.[0];
}
const subgenreTerms: [RegExp, string][] = [
  [/戦争文学|ウォー・フィクション/, "戦争小説"],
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
    const value = raw?.ndl?.ndc10 ?? raw?.ndl?.ndc9 ?? raw?.ndl?.ndc ?? raw?.ndc10 ?? raw?.ndc9 ?? raw?.ndc;
    const ndc = String(Array.isArray(value) ? value[0] : value).normalize("NFKC").trim();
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
    if (id) return { id, ndc, single: !Array.isArray(value) || value.length === 1 };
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

function publicationYear(description: string) {
  const dates = description.normalize("NFKC").matchAll(
    /(?:初出|原著初版|原作発表|原著刊行|原著出版|初掲載)年?[:\s]*([1-9]\d{3})年/g,
  );
  const years = new Set(Array.from(dates, m => m[1]));
  if (years.size === 1) return [...years][0];
}

export function suggestClassification(book: BookInfo): ClassificationSuggestion {
  const match = findWork(book);
  const work = match && "id" in match ? match : undefined;
  const supplement = match && "region" in match ? match : undefined;
  const manual = work && overrides[work.id];
  const ndc = ndcGenre(book.sourceData);
  const description = book.description?.slice(0, 1600) ?? "";
  const sources: string[] = [];
  const draft: Classification = {
    literatureScope: "japan", countryCode: null, prefectureCode: null,
    era: "", mainGenreId: "", subgenreIds: [], customGenreTags: [],
  };
  const conflict = work?.country && work.nationality && work.country !== work.nationality;
  const origin = work && !conflict ? work.country || work.nationality || authorRegions.get(work.author) : undefined;
  const region = manual?.[0] ?? supplement?.region ?? origin;
  if (manual || supplement) sources.push("作品辞書");
  if (supplement?.note) sources.push(supplement.note);
  if (region?.startsWith("JP-")) {
    draft.prefectureCode = region;
  } else if (!match || region === "JP") {
    draft.prefectureCode = setting(book.title, description) ?? null;
    if (draft.prefectureCode) sources.push("書誌の地名（推定）");
  }
  if (!match && !draft.prefectureCode && ndc?.single && /^91[1-4](?:\.|$)/.test(ndc.ndc)) {
    draft.literatureScope = "world";
    draft.countryCode = "JP";
    sources.push("日本文学の分類記号（推定）");
  } else if (!draft.prefectureCode && region && regions.world.some(r => r.code === region)) {
    draft.literatureScope = "world";
    draft.countryCode = region;
    if (work && !manual?.[0]) {
      if (work.country) sources.push("原作の国");
      else sources.push(work.nationality ? "著者の国籍（参考）" : "著者ゆかりの地域（参考）");
    }
  }
  if (draft.countryCode === "JP") sources.push("世界マップの日本（都道府県未特定）");
  const year = manual?.[1] ?? match?.year;
  if (year) draft.era = String(year);
  else if (!match) {
    draft.era = publicationYear(description) ?? "";
    if (draft.era) sources.push("内容紹介の初出年");
  }
  const publicGenre = work && catalogueGenre(work);
  if (manual) draft.mainGenreId = "fiction";
  else if (supplement) draft.mainGenreId = supplement.mainGenreId;
  else if (publicGenre) draft.mainGenreId = publicGenre;
  else if (ndc) {
    draft.mainGenreId = ndc.id;
    sources.push("NDC " + ndc.ndc);
  } else {
    draft.mainGenreId = genreRules.find(([, rule]) => rule.test(book.title))?.[0]
      ?? descriptionGenres.find(([, rule]) => rule.test(description))?.[0] ?? "";
    if (draft.mainGenreId) sources.push("書名・内容紹介（推定）");
  }
  const genre = genres.find(g => g.id === draft.mainGenreId);
  if (genre) {
    const text = work && publicGenre ? work.genres.join(" ") : book.title + " " + description;
    const terms = manual || supplement ? [manual?.[2] ?? supplement?.subgenre]
      : subgenreTerms.filter(([re]) => re.test(text)).map(([, label]) => label);
    draft.subgenreIds = genre.groups.flatMap(g => g.subgenres)
      .filter(s => terms.includes(s.label) || (!manual && !supplement && s.label.length >= 3 && text.includes(s.label)))
      .slice(0, 3).map(s => s.id);
  }
  const editionYear = book.publishedDate?.trim().match(/^([1-9]\d{3})(?:[-./年]|\d{2}|$)/)?.[1];
  return { draft, sources, wikidataId: work?.id, editionYear: draft.era ? undefined : editionYear };
}
