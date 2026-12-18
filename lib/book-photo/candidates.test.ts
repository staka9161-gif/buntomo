import { describe, expect, it } from "vitest";
import { blankCandidate, cleanRead, pressLine, readBooks, reconcile, similarity, type Line } from "./candidates";

function line(text: string, size: number, x = 50, y = 100): Line {
  return { text, size, x, y, score: .94, angle: Math.PI / 2, vert: true, len: 5 * size };
}

describe("photo candidate extraction", () => {
  it("assigns tilted spines to their labels left to right, not by OCR confidence", () => {
    const lines = [
      line("星の王子さま", 24, 180), line("新潮文庫", 10, 160, 380),
      line("銀河鉄道の夜新版", 19, 55), line("宮沢賢治", 12, 45),
      line("岩波文庫", 10, 34, 380), line("サンテグジュペリ", 13, 170), line("山田太郎訳", 14, 180),
    ].map(l => ({ ...l, angle: Math.PI / 2 + .08 }));
    expect(readBooks(lines, [])).toMatchObject([
      { title: "銀河鉄道の夜", author: "宮沢賢治", volume: "新版", publisher: "岩波書店", imprint: "岩波文庫" },
      { title: "星の王子さま", author: "サンテグジュペリ", publisher: "新潮社" },
    ]);
  });

  it("retains a leading number, separates a volume and does not invent a publisher", () => {
    const lines = [line("10代の科学", 36), line("田中一郎著", 16), line("第２巻", 30), line("定価1200円", 48)]
      .map(l => ({ ...l, angle: 0, vert: false }));
    expect(readBooks(lines, [])).toMatchObject([
      { title: "10代の科学", author: "田中一郎", volume: "第2巻", imprint: "", publisher: "" },
    ]);
  });

  it("restores punctuation only with matching public surname hints", () => {
    const lines = [line("架空の本", 34), line("アーシュラ・ルグウィン", 18)];
    expect(readBooks(lines, ["ル＝グウィン"])[0].author).toBe("アーシュラ・ル＝グウィン");
    expect(readBooks(lines, [])[0].author).toBe("アーシュラ・ルグウィン");
  });

  it("keeps the original reading unless the second pass supports a correction", () => {
    expect(cleanRead(" 「1・ア イ ウ」 ")).toBe("I・アイウ");
    expect(reconcile("フイルム", [{ text: "フィルム", confidence: 90 }])).toBe("フィルム");
    expect(reconcile("フイルム", [{ text: "フィルム", confidence: 20 }])).toBe("フイルム");
    expect(reconcile("コーヒー", [{ text: "ソファ", confidence: 99 }])).toBe("コーヒー");
  });

  it("leaves unreadable photos for manual input; flags uncertain text", () => {
    expect(readBooks([], [])).toEqual([blankCandidate()]);
    expect(readBooks([{ ...line("ぼやけた文字", 40), score: .2 }], [])[0].title).toBe("");
    expect(readBooks([{ ...line("遠い山", 20), score: .6 }, line("田中花子", 10)], [])[0].uncertain).toBe(true);
    expect(pressLine("未知の文庫")).toEqual({ publisher: "", imprint: "未知の文庫" });
  });

  it("warns separately for duplicates, other volumes and similar titles", () => {
    const book = { ...blankCandidate(), title: "あおい空", author: "小川花子", volume: "第1巻" };
    expect(similarity(book, [book])).toBe("");
    expect(similarity(book, [{ ...book, title: "アオイ 空", volume: "第１巻" }])).toBe("重複の可能性");
    expect(similarity(book, [{ ...book, volume: "第2巻" }])).toBe("同名・巻違い");
    expect(similarity(book, [{ ...book, title: "あおい海" }])).toBe("類似の書名");
    expect(similarity(blankCandidate(), [blankCandidate()])).toBe("");
  });
});
