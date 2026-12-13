import { describe, expect, it } from "vitest";
import { genres, parseClassification, regions } from "./model";
import { suggestClassification } from "./suggest";
import { supplements } from "./supplements";
import works from "./works.json";

describe("offline classification", () => {
  it.each([
    ["雪国", "川端 康成", "JP-15", "1935", "純文学"],
    ["坊っちゃん", "夏目漱石", "JP-38", "1906", "純文学"],
    ["三四郎", "夏目, 漱石, 1867-1916", "JP-13", "1908", "教養小説"],
    ["沈黙", "遠藤 周作（著）", "JP-42", "1966", "歴史小説"],
    ["潮騒", "三島由紀夫／著", "JP-24", "1954", "恋愛小説"],
    ["羅生門", "芥川竜之介", "JP-26", "1915", "短編小説"],
    ["罪と罰（上）", "ドストエフスキー / 訳者", "RU", "1866", "心理小説"],
    ["百年の孤独", "ガルシア＝マルケス", "CO", "1967", "マジックリアリズム"],
    ["ペドロ・パラモ", "フアン・ルルフォ/杉山 晃", "MX", "1955", "マジックリアリズム"],
    ["ティンカー、テイラー、ソルジャー、スパイ新訳版", "ジョン・ル・カレ/村上 博基", "GB", "1974", "スパイスリラー"],
  ])("matches %s by author and work without using a reprint year", (title, author, code, year, label) => {
    const result = suggestClassification({ title, author, publishedDate: "2025-10", sourceData: '{"ndc":"007.3"}' });
    const c = parseClassification(result.draft);
    expect(c.era).toBe(year);
    expect(c.prefectureCode ?? c.countryCode).toBe(code);
    expect(result.editionYear).toBeUndefined();
    expect(genres.find(g => g.id === c.mainGenreId)?.groups.flatMap(g => g.subgenres)
      .filter(s => c.subgenreIds.includes(s.id)).map(s => s.label)).toContain(label);
  });
  it("does not confuse unrelated titles or an edition with the original", () => {
    expect(suggestClassification({ title: "走れメロス", author: "太宰治", publishedDate: "2025" }).draft)
      .toMatchObject({ era: "1940", mainGenreId: "fiction", prefectureCode: null });
    const result = suggestClassification({ title: "雪国", author: "違う人", publishedDate: "20240101", sourceData: "broken" });
    expect(result.wikidataId).toBeUndefined();
    expect(result.editionYear).toBe("2024");
    expect(result.draft).toMatchObject({ era: "", countryCode: null, prefectureCode: null, mainGenreId: "" });
    expect(suggestClassification({ title: "変身", author: "カフカ" }).draft.era).toBe("1915");
    expect(suggestClassification({ title: "変身", author: "東野圭吾" }).draft.era).toBe("1991");
    expect(suggestClassification({ title: "雪国の研究", author: "川端康成" }).wikidataId).toBeUndefined();
  });
  it("combines NDC, explicit year and unambiguous settings; leaves uncertain locations blank", () => {
    const book = { title: "海へ", author: "著者", description: "初出：1992年。北海道を舞台にした物語。", sourceData: '{"ndl":{"ndc10":["913.6"]}}' };
    expect(parseClassification(suggestClassification(book).draft))
      .toMatchObject({ mainGenreId: "fiction", prefectureCode: "JP-01", era: "1992" });
    expect(suggestClassification({ ...book, description: "著者は北海道出身。東京都在住。" }).draft.prefectureCode).toBeNull();
    expect(suggestClassification({ ...book, description: "北海道を舞台に、京都を舞台に。" }).draft.prefectureCode).toBeNull();
  });
  it.each([["Pythonプログラミング", "technology"], ["世界史入門", "history"], ["心理学入門", "psychology"],
    ["旅エッセイ", "essay"], ["経営戦略", "business"], ["物理学", "science"], ["映画史", "arts"]])(
    "suggests a genre for %s without assuming a region", (title, genre) => {
      expect(suggestClassification({ title, author: "" }).draft)
        .toMatchObject({ mainGenreId: genre, countryCode: null, prefectureCode: null });
    });
  it("resolves all complete catalogue drafts to valid local fields", () => {
    const complete = works.map(work => suggestClassification(work).draft)
      .filter(c => (c.countryCode || c.prefectureCode) && c.mainGenreId && c.era);
    expect(complete.length).toBeGreaterThan(1100);
    for (const draft of complete) parseClassification(draft);
  });

  it("validates the editorial catalogue against the map and genre controls", () => {
    for (const item of supplements) {
      const { draft, sources, wikidataId } = suggestClassification(item);
      expect(wikidataId).toBeUndefined();
      expect(sources).toContain("作品辞書");
      expect(draft.countryCode ?? draft.prefectureCode).toBe(item.region);
      if (item.region) expect(regions[draft.literatureScope].some(r => r.code === item.region)).toBe(true);
      expect(draft.era).toBe(String(item.year ?? ""));
      expect(draft.mainGenreId).toBe(item.mainGenreId);
      const genre = genres.find(g => g.id === item.mainGenreId);
      expect(genre).toBeDefined();
      if (item.subgenre) {
        const subgenre = genre?.groups.flatMap(g => g.subgenres).find(s => s.label === item.subgenre);
        expect(draft.subgenreIds).toEqual([subgenre?.id]);
      }
      if (item.region && item.year) parseClassification(draft);
    }
  });

  it.each([
    ["八月の光", "フォークナー／訳者", "US", "1932", "fiction"],
    ["イワン・イリイチの死", "Tolstoy, Leo/著 他/翻訳", "RU", "1886", "fiction"],
    ["夜と霧［新版］", "ヴィクトール・E・フランクル", "AT", "1946", "nonfiction"],
    ["新訳 怒りの葡萄（下）【新装版】", "スタインベック", "US", "1939", "fiction"],
    ["クリスマスのフロスト", "R.D. ウィングフィールド", "GB", "1984", "fiction"],
    ["アンティゴネー", "ソフォクレス", "GR", "-441", "poetry_drama"],
    ["青の時代", "三島 由紀夫", "JP", "1950", "fiction"],
    ["レ・ミゼラブル", "ヴィクトル・ユーゴー", "FR", "1862", "fiction"],
    ["メキシコの悲劇", "ジュール・ヴェルヌ", "FR", "1851", "fiction"],
    ["ヘンリー四世 第2部", "シェイクスピア", "GB", "1598", "poetry_drama"],
    ["三体Ⅱ：黒暗森林", "劉慈欣", "CN", "2008", "fiction"],
  ])("handles disambiguators, variant names and editions of %s", (title, author, countryCode, era, mainGenreId) => {
    const result = suggestClassification({ title, author, publishedDate: "2025-05", description: "初出：2024年" });
    expect(parseClassification(result.draft)).toMatchObject({ countryCode, era, mainGenreId });
    expect(result.editionYear).toBeUndefined();
  });

  it("does not let the plot of individual volumes override work-level genre", () => {
    const upper = suggestClassification({ title: "武器よさらば 上", author: "ヘミングウェイ", description: "看護の現場" });
    const lower = suggestClassification({ title: "武器よさらば（下）", author: "ヘミングウェイ", description: "悲劇の結末" });
    expect(upper.draft).toEqual(lower.draft);
    expect(upper.draft.mainGenreId).toBe("fiction");
    expect(genres.find(g => g.id === "fiction")?.groups.flatMap(g => g.subgenres)
      .find(s => s.id === upper.draft.subgenreIds[0])?.label).toBe("戦争小説");
  });

  it("keeps prefectures more specific than a country and never guesses a prefecture", () => {
    const book = { title: "ノルウェイの森", author: "村上 春樹" };
    const result = suggestClassification({ ...book, description: "著者は京都府出身。" });
    expect(result.draft).toMatchObject({ literatureScope: "world", countryCode: "JP", prefectureCode: null });
    expect(result.sources.join("")).toContain("都道府県未特定");
    expect(suggestClassification({ ...book, description: "東京を舞台に描く。" }).draft)
      .toMatchObject({ literatureScope: "japan", countryCode: null, prefectureCode: "JP-13" });
    expect(suggestClassification({ title: "千年の愉楽", author: "中上健次" }).draft)
      .toMatchObject({ literatureScope: "japan", countryCode: null, prefectureCode: "JP-30" });
    expect(suggestClassification({ title: "万延元年のフットボール", author: "大江健三郎" }).draft)
      .toMatchObject({ literatureScope: "japan", countryCode: null, prefectureCode: "JP-38" });
  });

  it.each([
    ["八月の光", "別の人/フォークナー"],
    ["夜と霧", "別の人"],
    ["怒りの葡萄 2", "スタインベック"],
    ["ノルウェイの森（続）", "村上春樹"],
    ["フィッシュストーリー", "伊坂幸太郎"],
    ["悪い血", ""],
  ])("rejects partial or ambiguous matches for %s", (title, author) => {
    const r = suggestClassification({ title, author, description: "看護と神話をめぐる悲劇。", publishedDate: "2024" });
    expect(r.draft).toMatchObject({ countryCode: null, prefectureCode: null, era: "", mainGenreId: "" });
    expect(r.wikidataId).toBeUndefined();
  });

  it("distinguishes an explicit Japanese fiction NDC from a language, an ISBN or an ambiguous code", () => {
    const book = { title: "作品甲", author: "著者", description: "原著刊行：１９７４年" };
    expect(suggestClassification({ ...book, sourceData: '{"ndc10":"９１３．６"}' }).draft)
      .toMatchObject({ countryCode: "JP", mainGenreId: "fiction", era: "1974" });
    for (const sourceData of ['{"ndc":"933"}', '{"ndc":["913.6","933"]}', '{"isbn":"9784","language":"ja"}']) {
      expect(suggestClassification({ ...book, sourceData }).draft.countryCode).toBeNull();
    }
  });

  it("leaves uncertain dates and mixed origins unset rather than using a reprint or a single story", () => {
    const book = { title: "老子", author: "蜂屋邦夫", publishedDate: "2008", description: "初出：2007年" };
    expect(suggestClassification(book)).toMatchObject({ draft: { countryCode: "CN", era: "" }, editionYear: "2008" });
    expect(suggestClassification({ ...book, title: "選集", description: "初出：1990年、初出：1993年" }).draft.era).toBe("");
    expect(suggestClassification({ title: "ディフェンス", author: "ウラジーミル・ナボコフ" }).draft.countryCode).toBeNull();
  });
});
