import { describe, expect, it } from "vitest";
import { genres, parseClassification } from "./model";
import { suggestClassification } from "./suggest";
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
    expect(complete.length).toBeGreaterThan(100);
    for (const draft of complete) parseClassification(draft);
  });
});
