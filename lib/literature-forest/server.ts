import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { personalBook } from "@/lib/reading-book-info";
import { suggestClassification } from "./suggest";
import {
  catalogVersion,
  nextPage,
  parseClassification,
  type Classification,
  type ForestEntry,
} from "./model";

export class ForestError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}
const bookSelect = {
  id: true,
  isbn: true,
  title: true,
  author: true,
  coverImageUrl: true,
} as const;
const readingSelect = {
  id: true,
  bookId: true,
  status: true,
  currentPage: true,
  readingRound: true,
  bookInfo: true,
  totalPages: true,
  book: { select: bookSelect },
} as const;
const withBibliography = {
  ...readingSelect,
  book: { select: { ...bookSelect, publishedDate: true, description: true, sourceData: true } },
} as const;
type Reading = Prisma.ReadingStatusGetPayload<{ select: typeof readingSelect }>;
function entry(
  reading: Reading,
  classification: Classification | null,
  suggest = false,
): ForestEntry {
  if (!reading.book || !reading.bookId)
    throw new ForestError("本が見つかりません", 404);
  const book = personalBook(reading.book, reading.bookInfo);
  return {
    bookId: reading.bookId,
    readingStatusId: reading.id,
    title: book.title,
    author: book.author,
    coverImageUrl: book.coverImageUrl,
    currentPage: reading.currentPage,
    readingRound: reading.readingRound,
    totalPages: reading.totalPages,
    status: reading.status,
    classification,
    ...(suggest && !classification ? { suggestion: suggestClassification(book) } : {}),
  };
}
function classificationOf(value: unknown): Classification | null {
  if (!value) return null;
  return parseClassification(value);
}
export async function listForest(userId: string, suggest = false): Promise<ForestEntry[]> {
  const [readings, metadata] = await Promise.all([
    prisma.readingStatus.findMany({
      where: {
        userId,
        status: { in: ["READING", "COMPLETED"] },
        bookId: { not: null },
      },
      select: suggest ? withBibliography : readingSelect,
      orderBy: { updatedAt: "desc" },
    }),
    prisma.literatureTree.findMany({ where: { userId } }),
  ]);
  const byBook = new Map(metadata.map((tree) => [tree.bookId, tree]));
  return readings
    .filter((r) => r.book && r.bookId)
    .map((r) => entry(r, classificationOf(byBook.get(r.bookId!)), suggest));
}
export async function getForestEntry(
  userId: string,
  bookId: string,
  suggest = false,
): Promise<ForestEntry> {
  const reading = await prisma.readingStatus.findFirst({
    where: { userId, bookId, status: { in: ["READING", "COMPLETED"] } },
    select: suggest ? withBibliography : readingSelect,
  });
  if (!reading?.book)
    throw new ForestError("読みかけ・読了済みの本が見つかりません", 404);
  const tree = await prisma.literatureTree.findUnique({
    where: { userId_bookId: { userId, bookId } },
  });
  return entry(reading, classificationOf(tree), suggest);
}

// Initial placement is insert-only. A stale preview must never overwrite an edit.
export async function placeUnclassified(userId: string, input: unknown) {
  if (!Array.isArray(input) || !input.length || input.length > 100)
    throw new ForestError("1〜100冊を選択してください");
  const expected = new Map<string, string>();
  const rows = input.map(item => {
    const { bookId, readingStatusId, classification } = item ?? {};
    if (typeof bookId !== "string" || !bookId || bookId.length > 100 ||
        typeof readingStatusId !== "string" || !readingStatusId || readingStatusId.length > 100 ||
        expected.has(bookId)) throw new ForestError("本の指定が不正です");
    expected.set(bookId, readingStatusId);
    try {
      return { userId, bookId, ...parseClassification(classification), genreCatalogVersion: catalogVersion };
    } catch (error) {
      throw new ForestError(error instanceof Error ? error.message : "分類を確認してください");
    }
  });
  const conflict = new ForestError("本棚または設定が変更されました。再読み込みしてください。", 409);
  try {
    await prisma.$transaction(async tx => {
      const owned = await tx.readingStatus.findMany({
        where: { userId, bookId: { in: [...expected.keys()] }, status: { in: ["READING", "COMPLETED"] } },
        select: { id: true, bookId: true },
      });
      if (owned.length !== rows.length ||
          owned.some(r => !r.bookId || expected.get(r.bookId) !== r.id)) throw conflict;
      await tx.literatureTree.createMany({ data: rows });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  } catch (err) {
    if (["P2002", "P2003", "P2034"].includes((err as {code: string}).code)) throw conflict;
    throw err;
  }
  return rows.length;
}
export async function saveClassification(
  userId: string,
  bookId: string,
  value: unknown,
): Promise<ForestEntry> {
  const classification = parseClassification(value);
  const reading = await getForestEntry(userId, bookId);
  const data = { ...classification, genreCatalogVersion: catalogVersion };
  await prisma.literatureTree.upsert({
    where: { userId_bookId: { userId, bookId } },
    create: { userId, bookId, ...data },
    update: data,
  });
  return { ...reading, classification };
}
export function parsePageOperation(value: unknown): {
  operationId: string;
  readingStatusId: string;
  delta: number;
} {
  if (!value || typeof value !== "object")
    throw new ForestError("ページ操作が不正です");
  const input = value as Record<string, unknown>;
  if (
    typeof input.operationId !== "string" ||
    !/^[a-zA-Z0-9-]{16,80}$/.test(input.operationId) ||
    typeof input.readingStatusId !== "string" ||
    !input.readingStatusId ||
    input.readingStatusId.length > 100 ||
    (input.delta !== 1 && input.delta !== -1)
  )
    throw new ForestError("ページ操作が不正です");
  return {
    operationId: input.operationId,
    readingStatusId: input.readingStatusId,
    delta: input.delta,
  };
}
export async function changeForestPage(
  userId: string,
  bookId: string,
  value: unknown,
): Promise<ForestEntry> {
  const { operationId, readingStatusId, delta } = parsePageOperation(value);
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      await prisma.$transaction(
        async (tx) => {
          const reading = await tx.readingStatus.findFirst({
            where: { id: readingStatusId, userId, bookId },
            select: readingSelect,
          });
          if (!reading?.book)
            throw new ForestError("読書記録が見つかりません", 404);
          const previous = await tx.forestPageOperation.findUnique({
            where: { userId_operationId: { userId, operationId } },
          });
          if (previous) {
            if (
              previous.readingStatusId !== readingStatusId ||
              previous.delta !== delta
            )
              throw new ForestError("操作IDが別の操作に使用されています", 409);
            return;
          }
          try {
            nextPage(reading, delta);
          } catch (error) {
            throw new ForestError((error as Error).message, 409);
          }
          // Serializable isolation also conflicts with completion/total-page edits.
          await tx.readingStatus.update({
            where: { id: readingStatusId, userId, status: "READING" },
            data: { currentPage: { increment: delta } },
          });
          await tx.forestPageOperation.create({
            data: { userId, readingStatusId, operationId, delta },
          });
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );
      return await getForestEntry(userId, bookId);
    } catch (error) {
      const code = (error as { code?: string }).code;
      if (code === "P2025")
        throw new ForestError(
          "読書状態が変更されました。再読み込みしてください",
          409,
        );
      if ((code === "P2034" || code === "P2002") && attempt < 4) {
        await new Promise((resolve) => setTimeout(resolve, 15 * (attempt + 1)));
        continue;
      }
      throw error;
    }
  }
  throw new ForestError("保存が競合しました。再試行してください", 409);
}
