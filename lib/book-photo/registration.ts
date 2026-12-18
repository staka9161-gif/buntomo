import { normalizeLookupIsbn } from "@/lib/isbn";
import type { Candidate } from "./candidates";

export type EditionChoice = {
  title: string;
  author: string;
  isbn: string | null;
  bookDbId: string | null;
  publisher: string | null;
  label?: string | null;
  volume?: string | null;
  publishedDate: string | null;
  totalPages: number;
  coverImageUrl: string | null;
  description: string | null;
};

export type Choice = Candidate & {
  selected: boolean;
  edition?: EditionChoice;
  status: "READING" | "COMPLETED";
  saved?: { bookId: string | null; duplicate: boolean };
  error?: string;
};

export type ShelfEntry = Pick<EditionChoice, "bookDbId" | "isbn" | "title">;
export const readingLabels = { READING: "読みかけ", COMPLETED: "読了" };

export function newChoice(candidate: Candidate): Choice {
  return { ...candidate, selected: false, status: "READING" };
}

export function candidateQuery(book: Candidate) {
  return [book.title.trim(), book.author.trim()].filter(Boolean).join(" ");
}

export function sameEdition(a: ShelfEntry, b: ShelfEntry) {
  if (a.bookDbId && b.bookDbId && a.bookDbId === b.bookDbId) return true;
  const isbn = normalizeLookupIsbn(a.isbn);
  return !!isbn && isbn === normalizeLookupIsbn(b.isbn);
}

export function selectable(edition: EditionChoice) {
  return !!(edition.isbn ? normalizeLookupIsbn(edition.isbn) : edition.bookDbId) &&
    !!edition.title?.trim() && !!edition.author?.trim();
}

export function selectedBooks(books: Choice[]) {
  const result: (Choice & { edition: EditionChoice })[] = [];
  for (const book of books) {
    const edition = book.edition;
    if (!book.selected || !edition || book.saved || !selectable(edition)) continue;
    if (!result.some(other => sameEdition(edition, other.edition))) result.push(book as Choice & { edition: EditionChoice });
  }
  return result;
}

export async function searchEditions(input: string, isbnOnly: boolean, signal: AbortSignal, author = ""): Promise<EditionChoice[]> {
  const term = input.trim();
  if (isbnOnly && !normalizeLookupIsbn(term)) throw new Error("ISBNの桁数と数字を確認してください。");
  if (!term) throw new Error("書名や著者名を入力してください。");
  const params = new URLSearchParams({ title: term });
  if (author) params.set("author", author);
  const path = isbnOnly ? "/api/books/isbn?isbn=" + encodeURIComponent(term) : "/api/books/photo/editions?" + params;
  const response = await fetch(path, { signal }).catch(() => null);
  const data = await response?.json().catch(() => null);
  signal.throwIfAborted();
  if (!response?.ok || !Array.isArray(data?.books)) throw new Error(data?.error || "書誌を検索できませんでした。再試行してください。");
  if (data.unavailable && !data.books.length) throw new Error("外部書誌を取得できませんでした。再試行するか、ISBNで検索してください。");
  return data.books;
}

// Explicit allowlist: neither OCR text/lines nor the photo is a registration payload.
export async function registerChoice(userId: string, book: Choice & { edition: EditionChoice }, signal: AbortSignal) {
  const { bookDbId, isbn, title, author, publisher, publishedDate, totalPages, coverImageUrl, description } = book.edition;
  const response = await fetch("/api/me/readings/photo", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    signal,
    body: JSON.stringify({
      expectedUserId: userId, status: book.status,
      edition: { bookDbId, isbn, title, author, publisher, publishedDate, totalPages, coverImageUrl, description },
    }),
  }).catch(() => null);
  const data = await response?.json().catch(() => null);
  if (!response || !data) throw new Error("登録結果を確認できませんでした。通信環境を確認して再試行してください。");
  if (response.status === 409 && data.duplicate === true) {
    return { bookId: data.bookId as string | null, duplicate: true };
  }
  if (!response.ok || !data.bookId) throw new Error(data.error || "登録できませんでした。");
  return { bookId: data.bookId as string, duplicate: false };
}
