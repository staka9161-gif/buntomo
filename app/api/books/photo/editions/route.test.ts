import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { blankCandidate } from "@/lib/book-photo/candidates";
import { authorAffinity, lookupPhoto, photoMatches } from "@/lib/book-photo/edition-match";
import { candidateQuery, type EditionChoice } from "@/lib/book-photo/registration";
import { GET } from "./route";

const findMany = vi.hoisted(() => vi.fn());
vi.mock("@/lib/db", () => ({ prisma: { book: { findMany } } }));
const book = { ...blankCandidate(["private OCR line"]), title: "青い夜", author: "Ｒ・スミス", publisher: "試験社", imprint: "試験文庫" };
const edition: EditionChoice = {
  title: book.title, author: "ロラン・スミス/訳者", publisher: book.publisher, label: book.imprint,
  isbn: "9784101006024", bookDbId: null, publishedDate: null, totalPages: 240, description: null, coverImageUrl: null,
};
const signal = new AbortController().signal;
const calls: string[] = [];
const remote = vi.fn();

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("RAKUTEN_APPLICATION_ID", "test-app");
  vi.stubEnv("RAKUTEN_ACCESS_KEY", "test-key");
  findMany.mockResolvedValue([]);
  calls.length = 0;
  vi.stubGlobal("fetch", async (url: string | URL, init: RequestInit) => {
    if (url instanceof URL) return remote(url, init);
    if (!url.startsWith("/api/books/photo/editions?")) throw Error("shared search was called");
    calls.push(url);
    return GET(new Request("http://localhost" + url, init));
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("photo-only edition lookup", () => {
  it("uses author hints, then title alone, including unavailable editions without sending OCR lines", async () => {
    remote.mockResolvedValueOnce(Response.json({ Items: [{ Item: {
      title: book.title, author: edition.author, publisherName: edition.publisher, isbn: "4101006024", seriesName: book.imprint,
    } }] }));
    const matches = await lookupPhoto(book, candidateQuery(book), signal);
    expect(calls).toHaveLength(2);
    expect(calls[0]).toContain("author=");
    expect(calls[1]).not.toContain("author=");
    expect(remote).toHaveBeenCalledTimes(1);
    const url = remote.mock.calls[0][0] as URL;
    expect(url.searchParams.get("title")).toBe(book.title);
    expect(url.searchParams.get("outOfStockFlag")).toBe("1");
    expect(url.searchParams.has("author")).toBe(false);
    expect(JSON.stringify(calls) + url).not.toContain("private");
    expect(matches).toMatchObject([{ title: book.title, isbn: edition.isbn, label: book.imprint }]);
  });

  it("skips external requests on an unambiguous match and does not request another user's data", async () => {
    findMany.mockResolvedValue([{ ...edition, id: "local", author: book.author }]);
    expect(await lookupPhoto(book, candidateQuery(book), signal)).toMatchObject([{ bookDbId: "local" }]);
    expect(remote).not.toHaveBeenCalled();
    expect(findMany.mock.calls[0][0].select).not.toHaveProperty("readings");
  });

  it("scores suffixes and abbreviated names, not translators or similarly named titles", () => {
    expect(authorAffinity("I・カルヴィーノ", "イタロ・カルヴィーノ/米川良夫")).toBe(1);
    expect(authorAffinity("R・トポル", "ロラン・トポ-ル/榊原晃三")).toBe(1);
    expect(authorAffinity("ガルシア＝マルケス", "ガルシア・マルケス")).toBe(2);
    expect(authorAffinity("榊原晃三", "別の著者/榊原晃三")).toBe(0);
    const newer = { ...edition, title: "青い夜　新版", isbn: "9784101006055" };
    const matches = photoMatches({ ...book, volume: "新版" }, [
      { ...edition, author: "別の著者", isbn: "9784003101018" },
      { ...edition, title: "青い夜を歩く", isbn: "9784152089267" },
      { ...edition, isbn: "4101006024", bookDbId: "old" }, edition, newer,
    ]);
    expect(matches.map(e => e.title)).toEqual(["青い夜　新版", "青い夜", "青い夜", "青い夜を歩く"]);
    expect(matches[1].bookDbId).toBe("old");
  });

  it("cancels the automatic retry when closing or switching input", async () => {
    const controller = new AbortController();
    findMany.mockImplementationOnce(() => { controller.abort(); return []; });
    await expect(lookupPhoto(book, candidateQuery(book), controller.signal)).rejects.toMatchObject({ name: "AbortError" });
    expect(calls).toHaveLength(1);
    expect(remote).not.toHaveBeenCalled();
  });

  it("distinguishes unavailable catalog from zero results and retains local candidates", async () => {
    remote.mockImplementation(() => Response.json({}, { status: 429 }));
    await expect(lookupPhoto(book, candidateQuery(book), signal)).rejects.toThrow("外部書誌");
    findMany.mockResolvedValue([{ ...edition, id: "also-local" }]);
    expect(await lookupPhoto(book, candidateQuery(book), signal)).toMatchObject([{ bookDbId: "also-local" }]);
    findMany.mockResolvedValue([]);
    remote.mockResolvedValueOnce(Response.json({ Items: [] }));
    expect(await lookupPhoto(book, candidateQuery(book), signal)).toEqual([]);
  });
});
