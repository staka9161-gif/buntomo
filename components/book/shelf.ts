import { apiUrl } from "@/lib/api";
import { isValidReadingRound } from "@/lib/reading-round";
import { isReadingSort, type ReadingSort } from "@/lib/reading-sort";
import type { ReadingBookInfo } from "@/lib/reading-book-info";

export interface ShelfReading {
  id: string;
  status: "READING" | "COMPLETED";
  currentPage: number;
  readingRound: number;
  totalPages: number | null;
  updatedAt: string;
  canEditBookInfo?: boolean;
  completedAt: string | null;
  workId: string | null;
  editionId: string | null;
  edition: { workId: string } | null;
  book: {
    id: string;
    title: string;
    author: string;
    publisher?: string | null;
    isbn?: string | null;
    coverImageUrl: string | null;
    migratedWorkId: string | null;
  };
  readingCount: number;
  completedCount: number;
  eventCount: number;
}

export type ShelfKind = "reading" | "completed";
export type ShelfSort = ReadingSort | "newest" | "oldest";

export async function loadShelf(kind: ShelfKind, signal: AbortSignal) {
  const response = await fetch(apiUrl(`/api/me/readings?status=${kind}`), { signal, cache: "no-store" });
  if (!response.ok) throw new Error("本棚を読み込めませんでした");
  const data = await response.json();
  if (!Array.isArray(data?.readings)) throw new Error("読書記録を取得できませんでした");
  const books: ShelfReading[] = data.readings.filter((r: ShelfReading) => r?.book?.id && r.status === kind.toUpperCase());
  const defaultSort: ReadingSort = isReadingSort(data.defaultReadingSort) ? data.defaultReadingSort : "recent";
  return { books: kind === "reading" ? sortReadings(books, defaultSort) : books, defaultSort };
}

export async function saveReadingSort(defaultReadingSort: ReadingSort) {
  const response = await fetch(apiUrl("/api/me/profile"), {
    method: "PATCH", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ defaultReadingSort }),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || data?.profile?.defaultReadingSort !== defaultReadingSort) {
    throw new Error("並び順を保存できませんでした");
  }
}

export type SavedBookInfo = {
  id: string;
  book: ReadingBookInfo & { id: string; coverImageUrl: string | null };
  updatedAt: string;
  totalPages: number | null;
};

export async function updateReading(id: string, changes: {
  status?: string; completedAt?: string; currentPage?: number; totalPages?: number; readingRound?: number;
  bookInfo?: ReadingBookInfo; expectedUpdatedAt?: string;
}) {
  const response = await fetch(apiUrl(`/api/me/readings/${encodeURIComponent(id)}`), {
    method: "PATCH", headers: { "Content-Type": "application/json" },
    body: JSON.stringify(changes),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || data?.reading?.id !== id) {
    throw new Error(data?.error || "読書記録を更新できませんでした");
  }
  if (changes.readingRound !== undefined &&
      (!isValidReadingRound(data.reading.readingRound) || changes.readingRound !== data.reading.readingRound)) {
    throw new Error("読書回数の保存を確認できませんでした");
  }
  if (changes.bookInfo) {
    const { book, updatedAt, totalPages } = data.reading;
    if (!book?.id || !updatedAt || Object.entries(changes.bookInfo).some(([key, value]) => book[key] !== value) ||
        (changes.totalPages !== undefined && changes.totalPages !== totalPages)) {
      throw new Error("書籍情報の保存を確認できませんでした");
    }
  }
  return data.reading as SavedBookInfo & Pick<ShelfReading, "currentPage" | "completedAt" | "status" | "readingRound">;
}

export async function removeCompleted(id: string) {
  const response = await fetch(apiUrl(`/api/me/readings/${encodeURIComponent(id)}`), { method: "DELETE" });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data?.success) throw new Error(data?.error || "記録を削除できませんでした");
}

function completionTime(iso: string | null) {
  if (!iso) return null;
  const time = Date.parse(iso);
  return Number.isNaN(time) ? null : time;
}

export function completedDate(value?: string | Date | null) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");
}

export function completionMonth(iso: string | null) {
  return completedDate(iso).slice(0, 7) || "unset";
}

export function recentMonths(books: Pick<ShelfReading, "completedAt">[], now: Date) {
  const counts = new Map<string, number>();
  for (const book of books) {
    const month = completionMonth(book.completedAt);
    counts.set(month, (counts.get(month) ?? 0) + 1);
  }
  return Array.from({ length: 6 }, (_, i) => {
    const date = new Date(now.getFullYear(), now.getMonth() - 5 + i, 1);
    const month = completionMonth(date.toISOString());
    return { month, label: `${date.getMonth() + 1}月`, count: counts.get(month) ?? 0 };
  });
}

function compare(a: ShelfReading, b: ShelfReading, sort: ShelfSort) {
  switch (sort) {
    case "recent": return Date.parse(b.updatedAt) - Date.parse(a.updatedAt);
    case "title": return a.book.title.localeCompare(b.book.title, "ja", { numeric: true });
    case "newest":
    case "oldest": {
      const x = completionTime(a.completedAt);
      const y = completionTime(b.completedAt);
      if (x === null || y === null) return Number(x === null) - Number(y === null);
      return sort === "newest" ? y - x : x - y;
    }
    case "remaining":
    case "progress":
      if (!a.totalPages || !b.totalPages) return Number(!a.totalPages) - Number(!b.totalPages);
      return sort === "progress"
        ? b.currentPage / b.totalPages - a.currentPage / a.totalPages
        : (a.totalPages - a.currentPage) - (b.totalPages - b.currentPage);
  }
}

export function sortReadings(books: ShelfReading[], sort: ReadingSort) {
  return [...books].sort((a, b) => compare(a, b, sort));
}

export function selectShelf(books: ShelfReading[], query: string, period: string, sort?: ShelfSort) {
  const words = query.normalize("NFKC").trim().toLowerCase().split(/\s+/).filter(Boolean);
  const selected = books.filter(({ book, completedAt }) => {
    if (period && !completionMonth(completedAt).startsWith(period)) return false;
    if (!words.length) return true;
    const text = `${book.title} ${book.author}`.normalize("NFKC").toLowerCase();
    return words.every(word => text.includes(word));
  });
  return sort ? selected.sort((a, b) => compare(a, b, sort)) : selected;
}
