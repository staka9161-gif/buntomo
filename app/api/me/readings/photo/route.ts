import { NextResponse } from "next/server";
import { requireActiveUser } from "@/lib/active-user";
import { prisma } from "@/lib/db";
import { isbnVariants, normalizeLookupIsbn } from "@/lib/isbn";
import { isValidTotalPages } from "@/lib/reading-pages";
import { createReading } from "@/lib/reading-registration";
import { sameEdition, type EditionChoice } from "@/lib/book-photo/registration";
import type { Prisma } from "@prisma/client";

const error = (message: string, status: number) => NextResponse.json({ error: message }, { status });
const changedUser = () => error("ログイン状態が変わりました。画面を開き直してください。", 403);

async function shelf(db: Prisma.TransactionClient, userId: string) {
  const readings = await db.readingStatus.findMany({
    where: { userId },
    select: {
      bookId: true,
      book: { select: { isbn: true, title: true } },
      edition: { select: { isbn13: true, isbn10: true, titleOnCover: true } },
    },
  });
  return readings.map(r => ({
    bookDbId: r.bookId,
    isbn: r.book?.isbn ?? r.edition?.isbn13 ?? r.edition?.isbn10 ?? null,
    title: r.book?.title ?? r.edition?.titleOnCover ?? "",
  }));
}

export async function GET() {
  const user = await requireActiveUser();
  if (!user.ok) return error(user.error, user.status);
  return NextResponse.json({ userId: user.userId, books: await shelf(prisma, user.userId) },
    { headers: { "Cache-Control": "private, no-store" } });
}

function text(value: unknown, max: number) {
  return typeof value === "string" && value.length <= max ? value.trim() || null : null;
}

function parseEdition(input: Partial<EditionChoice> | null | undefined) {
  if (!input) return null;
  const isbn = normalizeLookupIsbn(input.isbn);
  const bookDbId = text(input.bookDbId, 128);
  const title = text(input.title, 600);
  const author = text(input.author, 600);
  if (!title || !author || (!isbn && !bookDbId)) return null;
  if (input.bookDbId != null && !bookDbId) return null;
  if (input.isbn && !isbn) return null;
  const cover = text(input.coverImageUrl, 2048);
  return {
    bookDbId, isbn, title, author,
    publisher: text(input.publisher, 200),
    publishedDate: text(input.publishedDate, 50),
    description: text(input.description, 20000),
    coverImageUrl: cover?.startsWith("https://") ? cover : null,
    totalPages: isValidTotalPages(input.totalPages) ? input.totalPages : 0,
  };
}

export async function POST(request: Request) {
  const user = await requireActiveUser();
  if (!user.ok) return error(user.error, user.status);
  if (!request.headers.get("content-type")?.startsWith("application/json")) return error("不正なリクエストです。", 400);
  const body = await request.json().catch(() => null);
  const edition = parseEdition(body?.edition);
  const status = body?.status;
  if (!edition || (status !== "READING" && status !== "COMPLETED")) {
    return error("書誌と読書状態を確認してください。", 400);
  }
  if (body.expectedUserId !== user.userId) return changedUser();

  try {
    // One transaction per chosen edition. A failed reading must not leave an orphan Book.
    return await prisma.$transaction(async tx => {
      const { bookDbId, ...bookData } = edition;
      const duplicate = (await shelf(tx, user.userId)).find(entry => sameEdition(entry, edition));
      if (duplicate) {
        return NextResponse.json({ duplicate: true, bookId: duplicate.bookDbId }, { status: 409 });
      }

      let book = bookDbId
        ? await tx.book.findUnique({ where: { id: bookDbId } })
        : await tx.book.findFirst({ where: { isbn: { in: isbnVariants(edition.isbn!) } } });
      if (bookDbId && (!book || normalizeLookupIsbn(book.isbn) !== edition.isbn)) {
        return error("書誌が変更されました。版を選び直してください。", 409);
      }
      if (!book) book = await tx.book.create({ data: bookData });
      await createReading(tx, user.userId, book, status);
      return NextResponse.json({ bookId: book.id }, { status: 201 });
    }, { isolationLevel: "Serializable" });
  } catch (cause) {
    if (cause && typeof cause === "object" && "code" in cause && (cause.code === "P2002" || cause.code === "P2034")) {
      return error("同時に登録がありました。もう一度確認してください。", 409);
    }
    return error("本を登録できませんでした。再試行してください。", 500);
  }
}
