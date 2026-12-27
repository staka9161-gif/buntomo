import { afterEach, describe, expect, it, vi } from "vitest";
import { completedDate, completionMonth, loadShelf, recentMonths, saveReadingSort, selectShelf, sortReadings, updateReading, type ShelfReading } from "./shelf";

function sample(id: string, page: number, total: number | null, date: string | null): ShelfReading {
  return {
    id, status: "READING", readingRound: 1, currentPage: page, totalPages: total, completedAt: date, updatedAt: "2026-01-01T00:00:00Z",
    book: { id: "book-" + id, title: "第" + id + "巻", author: "青木", migratedWorkId: null, coverImageUrl: null },
    readingCount: 1, completedCount: 0, eventCount: 0, editionId: null, workId: null, edition: null,
  };
}
const a = sample("10", 95, 100, "2025-12-20");
const b = sample("2", 0, null, null);
const c = sample("1", 7, 10, "2026-01-04");
const books = [a, b, c];

afterEach(() => { vi.unstubAllGlobals(); });

describe("personal shelf (no catalog requests)", () => {
  it("matches multiple words across author and title including full width digits", () => {
    expect(selectShelf(books, " 青木　２巻 ", "", "recent")).toEqual([b]);
    expect(selectShelf(books, "該当なし", "", "recent")).toEqual([]);
  });
  it("preserves server order by default, never mutating the source", () => {
    expect(selectShelf(books, "", "", "progress")).toEqual([a, c, b]);
    expect(selectShelf(books, "", "", "remaining")).toEqual([c, a, b]);
    expect(selectShelf(books, "", "", "title")).toEqual([c, b, a]);
    expect(selectShelf(books, "", "", "recent")).toEqual([a, b, c]);
  });
  it("keeps missing dates last in both directions and supports unset, year and month", () => {
    expect(selectShelf(books, "", "", "oldest")).toEqual([a, c, b]);
    expect(selectShelf(books, "", "", "newest")).toEqual([c, a, b]);
    expect(selectShelf(books, "", "2025", "newest")).toEqual([a]);
    expect(selectShelf(books, "青木", "2026-01", "newest")).toEqual([c]);
    expect(selectShelf(books, "", "unset", "oldest")).toEqual([b]);
    expect(completionMonth("invalid")).toBe("unset");
    const boundary = new Date(2026, 0, 1, 0, 1).toISOString();
    expect(completedDate(boundary)).toBe("2026-01-01");
    expect(completionMonth(boundary)).toBe("2026-01");
  });
  it("counts each dated book once and includes empty months across a year boundary", () => {
    const months = recentMonths(books, new Date(2026, 1, 1));
    expect(months.map(m => m.month)).toEqual(["2025-09", "2025-10", "2025-11", "2025-12", "2026-01", "2026-02"]);
    expect(months.map(m => m.count)).toEqual([0, 0, 0, 1, 1, 0]);
  });
  it("only loads the requested private shelf, skipping missing books and other statuses", async () => {
    const fetch = vi.fn(async () => Response.json({ readings: [a, { ...b, book: null }, { ...c, status: "COMPLETED" }] }));
    vi.stubGlobal("fetch", fetch);
    const controller = new AbortController();
    expect(await loadShelf("reading", controller.signal)).toEqual({ books: [a], defaultSort: "recent" });
    expect(fetch).toHaveBeenCalledExactlyOnceWith("/api/me/readings?status=reading", { cache: "no-store", signal: controller.signal });
  });
  it("applies each account's preference on load, falling back to recent for invalid values", async () => {
    const fetch = vi.fn();
    for (const defaultReadingSort of ["progress", "remaining", "title", "newest"]) {
      fetch.mockResolvedValueOnce(Response.json({ readings: books, defaultReadingSort }));
    }
    vi.stubGlobal("fetch", fetch);
    const load = () => loadShelf("reading", new AbortController().signal);
    expect(await load()).toEqual({ books: [a, c, b], defaultSort: "progress" });
    expect(await load()).toEqual({ books: [c, a, b], defaultSort: "remaining" });
    expect(await load()).toEqual({ books: [c, b, a], defaultSort: "title" });
    expect(await load()).toEqual({ books, defaultSort: "recent" });
  });
  it.each(["recent", "progress", "remaining"] as const)("preserves the %s order through edits and filtering until reapplied", sort => {
    const ordered = sortReadings(books, sort);
    const edited = ordered.map(r => r.id === b.id
      ? { ...r, currentPage: 99, totalPages: 100, updatedAt: "2026-02-02T00:00:00Z" }
      : r);
    expect(selectShelf(edited, "青木", "").map(r => r.id)).toEqual(ordered.map(r => r.id));
    expect(selectShelf(edited, "", "").map(r => r.id)).toEqual(ordered.map(r => r.id));
    expect(sortReadings(edited, sort)[0].id).toBe(b.id);
    expect(edited[0].id).not.toBe(b.id);
  });
  it("sends only the preference and checks the value confirmed by the server", async () => {
    const fetch = vi.fn().mockResolvedValueOnce(Response.json({ profile: { defaultReadingSort: "title" } }))
      .mockResolvedValueOnce(Response.json({ profile: { defaultReadingSort: "recent" } }))
      .mockResolvedValueOnce(Response.json({}, { status: 403 }));
    vi.stubGlobal("fetch", fetch);
    await saveReadingSort("title");
    expect(fetch).toHaveBeenCalledWith("/api/me/profile", expect.objectContaining({
      method: "PATCH", body: JSON.stringify({ defaultReadingSort: "title" }),
    }));
    await expect(saveReadingSort("progress")).rejects.toThrow();
    await expect(saveReadingSort("recent")).rejects.toThrow();
  });
  it("never treats a failed or malformed request as an empty bookshelf", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(new Response(null, { status: 401 })).mockResolvedValueOnce(Response.json({})));
    for (let i = 0; i < 2; i++) await expect(loadShelf("completed", new AbortController().signal)).rejects.toThrow();
  });
  it("saves only the requested round, rejecting an unconfirmed change", async () => {
    const fetch = vi.fn().mockResolvedValueOnce(Response.json({ reading: { ...a, readingRound: 3 } }))
      .mockResolvedValueOnce(Response.json({ reading: a }));
    vi.stubGlobal("fetch", fetch);
    await expect(updateReading(a.id, { readingRound: 3 })).resolves.toMatchObject({ readingRound: 3 });
    expect(fetch).toHaveBeenCalledWith("/api/me/readings/10", expect.objectContaining({
      method: "PATCH", body: JSON.stringify({ readingRound: 3 }),
    }));
    await expect(updateReading(a.id, { readingRound: 2 })).rejects.toThrow("保存を確認");
  });
  it("only accepts a successful update for the requested reading status ID", async () => {
    const fetch = vi.fn().mockResolvedValueOnce(Response.json({ reading: a }))
      .mockResolvedValueOnce(Response.json({ error: "競合" }, { status: 409 }))
      .mockResolvedValueOnce(Response.json({ reading: c }));
    vi.stubGlobal("fetch", fetch);
    const change = { currentPage: 95, totalPages: 100 };
    await expect(updateReading(a.id, change)).resolves.toEqual(a);
    expect(fetch).toHaveBeenCalledWith("/api/me/readings/10", expect.objectContaining({ method: "PATCH", body: JSON.stringify(change) }));
    await expect(updateReading(a.id, change)).rejects.toThrow("競合");
    await expect(updateReading(a.id, change)).rejects.toThrow();
  });
});
