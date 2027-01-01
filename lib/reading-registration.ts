import type { Prisma, ReadingStatusType } from "@prisma/client";
import type { ReadingBookInfo } from "./reading-book-info";

// Both the normal and photo flows create a new personal record, never an upsert.
export function createReading(
  db: Pick<Prisma.TransactionClient, "readingStatus">,
  userId: string,
  book: { id: string; totalPages: number },
  status: ReadingStatusType,
  totalPages?: number,
  bookInfo?: ReadingBookInfo,
) {
  return db.readingStatus.create({
    data: {
      userId,
      bookId: book.id,
      status,
      manualEntry: !!bookInfo,
      bookInfo,
      totalPages: totalPages ?? (book.totalPages > 0 ? book.totalPages : null),
      startedAt: status === "READING" ? new Date() : null,
      completedAt: status === "COMPLETED" ? new Date() : null,
    },
    include: { book: true },
  });
}
