import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { blankCandidate, readBooks } from "@/lib/book-photo/candidates";
import { candidateQuery, newChoice, registerChoice, searchEditions, selectedBooks, type Choice, type EditionChoice } from "@/lib/book-photo/registration";
import { lookupPhoto } from "@/lib/book-photo/edition-match";

const db = vi.hoisted(() => ({
  book: { findFirst: vi.fn(), findUnique: vi.fn(), create: vi.fn() },
  readingStatus: { findMany: vi.fn(), create: vi.fn() },
  $transaction: vi.fn(),
}));
const active = vi.hoisted(() => vi.fn());
vi.mock("@/lib/db", () => ({ prisma: db }));
vi.mock("@/lib/active-user", () => ({ requireActiveUser: active }));
import { GET, POST } from "./route";

const edition: EditionChoice = {
  title: "書誌の書名", author: "著者", isbn: "9784101006024", bookDbId: null,
  publisher: "版元", publishedDate: "2020", totalPages: 120, description: null, coverImageUrl: null,
};
const choice = (fields: Partial<Choice> = {}) => ({
  ...newChoice({ ...blankCandidate(["非送信の行"]), title: "未修正のOCR", author: "読取文字" }),
  selected: true, edition, ...fields,
});
const req = (body: object) => new Request("http://localhost/api/me/readings/photo", {
  method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
});
const post = (override = {}) => POST(req({ expectedUserId: "A", status: "READING", edition, ...override }));
const signal = new AbortController().signal;

type Personal = { userId: string; bookId: string; status: string; totalPages: number; currentPage: number };
let library: (EditionChoice & { id: string })[];
let personal: Personal[];

beforeEach(() => {
  vi.resetAllMocks();
  active.mockResolvedValue({ ok: true, userId: "A" });
  library = [{ ...edition, id: "existing", isbn: "4101006024", totalPages: 321 }];
  personal = [{ userId: "B", bookId: "existing", status: "COMPLETED", totalPages: 111, currentPage: 111 }];
  db.book.findUnique.mockImplementation(({ where }) => library.find(book => book.id === where.id));
  db.book.findFirst.mockImplementation(({ where }) => library.find(book => where.isbn.in.includes(book.isbn)));
  db.book.create.mockImplementation(({ data }) => {
    const book = { ...data, id: "new-" + library.length };
    library.push(book);
    return book;
  });
  db.readingStatus.findMany.mockImplementation(({ where }) => personal.filter(r => r.userId === where.userId)
    .map(r => ({ ...r, book: library.find(book => book.id === r.bookId) })));
  db.readingStatus.create.mockImplementation(({ data }) => {
    personal.push({ ...data, currentPage: 0 });
    return data;
  });
  db.$transaction.mockImplementation(async operation => {
    const snapshot = structuredClone({ library, personal });
    try {
      return await operation(db);
    } catch (error) {
      library = snapshot.library;
      personal = snapshot.personal;
      throw error;
    }
  });
});

afterEach(() => vi.unstubAllGlobals());

describe("photo registration: isolated per user, new records only", () => {
  it("uses recognized title and author for lookup, but registers only the explicitly chosen volume", async () => {
    const [candidate] = readBooks(["10代の科学", "田中一郎著", "第２巻"].map((text, index) => ({
      text, size: [36, 16, 30][index], x: 50, y: 100, score: .94, angle: 0, vert: false, len: 80,
    })), []);
    const book = newChoice(candidate);
    expect(selectedBooks([book])).toHaveLength(0);
    const editions = [
      { ...edition, title: "10代の科学 1", author: "田中一郎" },
      { ...edition, title: "10代の科学 2", author: "田中一郎", isbn: "9784101006055" },
    ];
    const fetch = vi.fn().mockResolvedValueOnce(Response.json({ books: [] }))
      .mockResolvedValueOnce(Response.json({ books: editions }))
      .mockImplementationOnce((_url, init) => POST(req(JSON.parse(init.body))));
    vi.stubGlobal("fetch", fetch);
    const results = await lookupPhoto(book, candidateQuery(book), signal);
    expect(fetch).toHaveBeenNthCalledWith(2, "/api/books/photo/editions?title=" + encodeURIComponent("10代の科学"), { signal });
    expect(results[0].isbn).toBe(editions[1].isbn);
    expect(selectedBooks([book])).toHaveLength(0);
    const [confirmed] = selectedBooks([{ ...book, edition: results[0], selected: true }]);
    await registerChoice("A", confirmed, signal);
    expect((await (await GET()).json()).books).toEqual([
      { bookDbId: "new-1", title: "10代の科学 2", isbn: "9784101006055" },
    ]);
  });

  it("handles a lost response after saving without writing a second record on retry", async () => {
    const [book] = selectedBooks([choice()]);
    const fetch = vi.fn().mockImplementationOnce(async (_url, init) => {
      await POST(req(JSON.parse(init.body)));
      throw new TypeError("Failed to fetch");
    }).mockImplementationOnce((_url, init) => POST(req(JSON.parse(init.body))));
    vi.stubGlobal("fetch", fetch);
    await expect(registerChoice("A", book, signal)).rejects.toThrow("登録結果を確認できません");
    await expect(registerChoice("A", book, signal)).resolves.toEqual({ bookId: "existing", duplicate: true });
    expect(db.readingStatus.create).toHaveBeenCalledTimes(1);
  });

  it("selects only the confirmed subset from four candidates, then reloads the shelf", async () => {
    const originalB = { ...personal[0] };
    const fetch = vi.fn(async (url: string, init: RequestInit) => {
      expect(url).toBe("/api/me/readings/photo");
      expect(init.method).toBe("POST");
      expect(init.body).not.toMatch(/OCR|非送信|読取文字|thumbnail|data:image/);
      return POST(req(JSON.parse(String(init.body))));
    });
    vi.stubGlobal("fetch", fetch);
    const editions = [edition, { ...edition, isbn: "9784101006055" },
      { ...edition, isbn: "9784152089267" }, { ...edition, isbn: "9784003101018" }];
    const choices = editions.map((e, i) => choice({ edition: e, selected: i !== 1, status: i === 2 ? "COMPLETED" : "READING" }));
    const batch = selectedBooks(choices);
    expect(batch).toHaveLength(3);
    for (const item of batch) {
      item.saved = await registerChoice("A", item, signal);
    }
    expect(selectedBooks(choices)).toHaveLength(0);
    expect(fetch).toHaveBeenCalledTimes(3);
    expect(library.some(book => book.isbn === editions[1].isbn)).toBe(false);
    expect(personal[0]).toEqual(originalB);
    expect(personal[1]).toMatchObject({ userId: "A", bookId: "existing", totalPages: 321, startedAt: expect.any(Date), completedAt: null });
    expect(personal[2]).toMatchObject({ userId: "A", status: "COMPLETED", startedAt: null, completedAt: expect.any(Date) });
    expect(db.book.create).toHaveBeenCalledTimes(2);
    const reloaded = await GET();
    expect(reloaded.headers.get("Cache-Control")).toContain("no-store");
    expect((await reloaded.json()).books).toHaveLength(3);
    active.mockResolvedValue({ ok: true, userId: "B" });
    expect((await (await GET()).json()).books).toHaveLength(1);
  });

  it("does not change a completed reading, even on retry with a different ISBN representation", async () => {
    const before = structuredClone({ personal, library });
    active.mockResolvedValue({ ok: true, userId: "B" });
    const res = await post({ expectedUserId: "B" });
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ duplicate: true, bookId: "existing" });
    expect({ personal, library }).toEqual(before);
    expect(db.readingStatus.create).not.toHaveBeenCalled();
  });

  it("respects legacy edition-only registrations and never guesses a book id", async () => {
    db.readingStatus.findMany.mockResolvedValue([{ bookId: null, book: null, edition: { isbn10: "4101006024" } }]);
    expect(await (await post()).json()).toEqual({ duplicate: true, bookId: null });
    expect(db.readingStatus.create).not.toHaveBeenCalled();
  });

  it("rejects missing, stale, mismatched or unidentifiable editions without a write", async () => {
    for (const change of [{ isbn: null }, { isbn: "9784101006025" }, { title: "" }, { author: "" }]) {
      expect((await post({ edition: { ...edition, ...change } })).status).toBe(400);
    }
    for (const change of [{ bookDbId: "missing" }, { bookDbId: "existing", isbn: "9784101006055" }]) {
      expect((await post({ edition: { ...edition, ...change } })).status).toBe(409);
    }
    expect((await post({ status: "OTHER" })).status).toBe(400);
    expect(db.book.create).not.toHaveBeenCalled();
    expect(db.readingStatus.create).not.toHaveBeenCalled();
  });

  it("uses an existing book without ISBN by its exact ID only", async () => {
    library[0].isbn = null;
    expect((await post({ edition: { ...edition, bookDbId: "existing", isbn: null } })).status).toBe(201);
    expect(db.book.create).not.toHaveBeenCalled();
    expect(personal.at(-1)?.bookId).toBe("existing");
  });

  it("rejects a changed session and anonymous or suspended users before writes", async () => {
    expect((await post({ expectedUserId: "B" })).status).toBe(403);
    for (const status of [401, 403]) {
      active.mockResolvedValue({ ok: false, status, error: "不可" });
      expect((await post()).status).toBe(status);
      expect((await GET()).status).toBe(status);
    }
    expect(db.$transaction).not.toHaveBeenCalled();
    expect(db.readingStatus.findMany).not.toHaveBeenCalled();
  });

  it("rolls back a failed book, keeping previous successes and allowing only the failure to retry", async () => {
    vi.stubGlobal("fetch", vi.fn(async (_url, init) => POST(req(JSON.parse(init.body)))));
    const batch = selectedBooks([choice(), choice({ edition: { ...edition, isbn: "9784101006055" } })]);
    batch[0].saved = await registerChoice("A", batch[0], signal);
    db.readingStatus.create.mockRejectedValueOnce(new Error("mock failure"));
    await expect(registerChoice("A", batch[1], signal)).rejects.toThrow("登録");
    expect(library).toHaveLength(1);
    expect(selectedBooks(batch)).toEqual([batch[1]]);
    await registerChoice("A", batch[1], signal);
    expect(library).toHaveLength(2);
    expect(personal.filter(r => r.userId === "A")).toHaveLength(2);
  });

  it("deduplicates checked editions and skips incomplete, unchecked or saved rows", () => {
    const first = choice();
    const batch = selectedBooks([first, choice({ edition: { ...edition, isbn: "4101006024" } }),
      choice({ selected: false }), newChoice(blankCandidate()), choice({ edition: { ...edition, isbn: null } }),
      choice({ saved: { bookId: "book", duplicate: false } })]);
    expect(batch).toEqual([first]);
    expect(batch[0]).toBe(first);
  });

  it("keeps photo lookup separate from keyword search and preserves exact ISBN lookup", async () => {
    const books = [edition, { ...edition, isbn: "9784101006055" }];
    const fetch = vi.fn(async () => Response.json({ books }));
    vi.stubGlobal("fetch", fetch);
    expect(await searchEditions(" 同名 書籍 ", false, signal)).toEqual(books);
    expect(fetch).toHaveBeenCalledWith("/api/books/photo/editions?title=" + encodeURIComponent("同名") + "+" + encodeURIComponent("書籍"), { signal });
    await searchEditions("4101006024", true, signal);
    expect(fetch).toHaveBeenCalledWith("/api/books/isbn?isbn=4101006024", { signal });
    await expect(searchEditions("4101006025", true, signal)).rejects.toThrow("ISBN");
    expect(fetch).toHaveBeenCalledTimes(2);
  });
});
