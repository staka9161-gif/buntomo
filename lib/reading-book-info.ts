import { normalizeLookupIsbn } from "./isbn";

export type ReadingBookInfo = {
  title: string;
  author: string;
  publisher: string | null;
  isbn: string | null;
};

export function parseBookInfo(input: unknown, previousIsbn?: string | null):
  { info: ReadingBookInfo } | { error: string } {
  if (!input || typeof input !== "object" || Array.isArray(input)) return { error: "書籍情報が不正です" };
  const { title, author, publisher, isbn } = input as Record<string, unknown>;
  if (typeof title !== "string" || !title.trim() || typeof author !== "string" || !author.trim()) {
    return { error: "書名と著者を入力してください" };
  }
  if ((publisher != null && typeof publisher !== "string") || (isbn != null && typeof isbn !== "string")) {
    return { error: "出版社とISBNは文字列で入力してください" };
  }
  if (title.length > 300 || author.length > 300 || (publisher?.length ?? 0) > 200) {
    return { error: "書名と著者は各300文字、出版社は200文字以内で入力してください" };
  }
  // An old hand-typed ISBN may be invalid. Editing just the title must still work.
  const raw = isbn?.trim() || null;
  const code = raw === previousIsbn ? raw : normalizeLookupIsbn(raw);
  if (raw && !code) return { error: "ISBNは正しい10桁または13桁の番号を入力してください" };
  return { info: { title: title.trim(), author: author.trim(), publisher: publisher?.trim() || null, isbn: code } };
}

export function personalBook<T extends { title: string; author: string; isbn: string | null; coverImageUrl: string | null }>(
  book: T, info: unknown,
) {
  if (!info) return book;
  const parsed = parseBookInfo(info, book.isbn);
  if ("error" in parsed) return book;
  const { isbn } = parsed.info;
  const coverImageUrl = isbn === book.isbn ? book.coverImageUrl
    : isbn ? `https://covers.openlibrary.org/b/isbn/${isbn}-M.jpg` : null;
  return { ...book, ...parsed.info, coverImageUrl };
}

export function canEditBookInfo(reading: { manualEntry: boolean | null; status: string; bookId: string | null }) {
  return !!reading.bookId && reading.manualEntry !== false &&
    (reading.status === "READING" || reading.status === "COMPLETED");
}
