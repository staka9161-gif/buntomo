"use client";

import { useEffect, useState, useCallback } from "react";
import { useSession } from "next-auth/react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { FiBookOpen, FiCalendar, FiCheckCircle, FiSettings } from "react-icons/fi";
import { apiUrl } from "@/lib/api";
import BookCover from "@/components/book/BookCover";
import BookInfoButton from "@/components/book/BookInfoButton";
import ReadingControls, { PageMeter, PageNumbers } from "@/components/book/ReadingControls";
import { CoverRoundButton } from "@/components/book/ReadingRoundButton";
import { updateReading } from "@/components/book/shelf";
import CurrentlyReadingList from "@/components/book/CurrentlyReadingList";
import ReadingEvents from "@/components/book/ReadingEvents";
import CompletedBookImpressionEditor from "@/components/book/CompletedBookImpressionEditor";

interface Book {
  id: string;
  isbn: string | null;
  title: string;
  author: string;
  publisher: string | null;
  totalPages: number;
  coverImageUrl: string | null;
  description: string | null;
  migratedWorkId: string | null;
}

interface MyReading {
  id: string;
  book: Book | null;
  updatedAt: string;
  canEditBookInfo: boolean;
  hasPersonalBookInfo: boolean;
  workId: string | null;
  editionId: string | null;
  status: string;
  currentPage: number;
  readingRound: number;
  totalPages: number | null;
  completedAt: string | null;
  edition: {
    workId: string;
  } | null;
}

export default function BookDetailPage() {
  const params = useParams();
  const bookId = params.id as string;
  const { data: session, status: sessionStatus } = useSession();
  if (sessionStatus === "loading") return <p role="status" className="py-16 text-center">読み込み中...</p>;
  return <BookDetail key={`${session?.user?.id ?? "guest"}:${bookId}`} bookId={bookId} signedIn={sessionStatus === "authenticated"} />;
}

function BookDetail({ bookId, signedIn }: { bookId: string; signedIn: boolean }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [sharedBook, setBook] = useState<Book | null>(null);
  const [myReading, setMyReading] = useState<MyReading | null>(null);
  const [readingCount, setReadingCount] = useState(0);
  const [completedCount, setCompletedCount] = useState(0);
  const [eventCount, setEventCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [bookError, setBookError] = useState(false);
  const [readersRefreshKey, setReadersRefreshKey] = useState(0);
  const [readingState, setReadingState] = useState<"loading" | "ready" | "error">(signedIn ? "loading" : "ready");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const fetchBook = useCallback(async () => {
    try {
      const res = await fetch(apiUrl(`/api/books/${bookId}`));
      if (res.status === 404) {
        setBookError(false);
        setBook(null);
        return;
      }
      if (!res.ok) throw new Error();
      const data = await res.json();
      if (data.book?.id !== bookId) throw new Error();
      setBookError(false);
      // Keep the book page visible so completed readers can edit impressions here.
      setBook({
        ...data.book,
        migratedWorkId: data.book?.migratedWorkId ?? data.migratedWorkId ?? null,
      });
      setReadingCount(data.readingCount ?? 0);
      setCompletedCount(data.completedCount ?? 0);
      setEventCount(data.eventCount ?? 0);
    } catch {
      setBookError(true);
    }
  }, [bookId]);

  const fetchMyReading = useCallback((signal?: AbortSignal) => {
    return fetch(apiUrl("/api/me/readings?status="), { signal, cache: "no-store" })
      .then(async res => {
        if (!res.ok) throw new Error();
        const data = await res.json();
        return data.readings.find((r: { bookId: string }) => r.bookId === bookId);
      }).then(found => {
        if (signal?.aborted) return;
        setMyReading(found ?? null);
        setReadingState("ready");
      }).catch(() => {
        if (!signal?.aborted) setReadingState("error");
      });
  }, [bookId]);

  useEffect(() => {
    const init = async () => {
      await fetchBook();
      setLoading(false);
    };
    init();
  }, [fetchBook]);

  useEffect(() => {
    if (!signedIn) return;
    const controller = new AbortController();
    void fetchMyReading(controller.signal);
    return () => controller.abort();
  }, [signedIn, fetchMyReading]);

  const refreshReaders = () => {
    void fetchBook();
    setReadersRefreshKey((key) => key + 1);
  };

  const startReading = async () => {
    if (!signedIn) return router.push("/login");
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      if (myReading) {
        await updateReading(myReading.id, { status: "READING" });
      } else {
        const res = await fetch(apiUrl("/api/me/readings"), {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ bookId, status: "READING" }),
        });
        if (!res.ok) {
          const data = await res.json().catch(() => null);
          setError(data?.error || "読みかけに登録できませんでした");
          if (res.status === 409) await fetchMyReading();
          return;
        }
      }
      await fetchMyReading();
      refreshReaders();
    } catch {
      setError("読書記録を更新できませんでした。通信状態を確認してください。");
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <p className="text-[var(--color-ink-faint)]">読み込み中...</p>
      </div>
    );
  }

  const searchReturnTo = getSafeSearchReturnTo(searchParams.get("returnTo"));
  const book = sharedBook && myReading?.hasPersonalBookInfo && myReading.book?.id === bookId ? myReading.book : sharedBook;
  if (!book) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4">
        <p role="alert" className="text-ink-muted">{bookError ? "本の情報を読み込めませんでした" : "本が見つかりませんでした"}</p>
        {bookError && (
          <button type="button" className="btn-secondary" onClick={async () => {
            setLoading(true);
            await fetchBook();
            setLoading(false);
          }}>再読み込み</button>
        )}
        {searchReturnTo && <Link className="text-sm text-accent hover:underline" href={searchReturnTo}>← 検索結果に戻る</Link>}
      </div>
    );
  }

  const personalTotalPages = myReading?.totalPages ?? 0;
  const isCompleted = readingState === "ready" && myReading?.status === "COMPLETED";
  const showRound = signedIn && readingState === "ready" && myReading && (myReading.status === "READING" || isCompleted);
  const impressionWorkId = isCompleted
    ? myReading.workId ??
      myReading.edition?.workId ??
      myReading.book?.migratedWorkId ??
      book.migratedWorkId
    : null;
  const appendReturnTo = (href: string) =>
    searchReturnTo
      ? `${href}${href.includes("?") ? "&" : "?"}returnTo=${encodeURIComponent(searchReturnTo)}`
      : href;

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      {searchReturnTo && (
        <div className="mb-3">
          <Link
            href={searchReturnTo}
            className="text-sm text-[var(--color-accent)] hover:underline"
          >
            ← 検索結果に戻る
          </Link>
        </div>
      )}
      <div className="rounded-lg border border-border-subtle bg-white p-4 shadow-card sm:p-6">
        <div className="grid grid-cols-[96px_minmax(0,1fr)] items-start gap-x-4 sm:grid-cols-[128px_minmax(0,1fr)] sm:gap-x-6">
          <div className="contents sm:relative sm:row-span-2 sm:block">
            <div className="relative">
              <BookCover title={book.title} url={book.coverImageUrl} hasBadge={!!showRound} className="h-36 w-24 sm:h-48 sm:w-32" />
              {showRound && myReading.canEditBookInfo && (
                <BookInfoButton bookId={book.id} title={book.title} author={book.author} publisher={book.publisher} isbn={book.isbn}
                  readingId={myReading.id} currentPage={myReading.currentPage} totalPages={personalTotalPages}
                  disabled={busy} updatedAt={myReading.updatedAt} onSaved={result => {
                    setMyReading(r => r?.id === result.id && r.book ? {
                      ...r, updatedAt: result.updatedAt, totalPages: result.totalPages, hasPersonalBookInfo: true,
                      book: { ...r.book, ...result.book },
                    } : r);
                    if (result.totalPages !== myReading.totalPages) setReadersRefreshKey(k => k + 1);
                  }} />
              )}
            </div>
            {showRound && (
              <CoverRoundButton readingId={myReading.id} title={book.title} round={myReading.readingRound} disabled={busy}
                onSaved={(id, readingRound, updatedAt) => setMyReading(r => r?.id === id ? { ...r, readingRound, updatedAt } : r)} />
            )}
          </div>
          <div className="col-start-2 row-start-1 min-w-0 [overflow-wrap:anywhere]">
            <h1 className="font-serif text-xl font-medium text-[var(--color-ink-primary)] md:text-2xl">{book.title}</h1>
            <p className="mt-1 text-sm text-[var(--color-ink-muted)]">{book.author}</p>
            {myReading?.hasPersonalBookInfo && book.publisher && <p className="mt-1 text-xs text-ink-muted">{book.publisher}</p>}
            {book.totalPages > 0 && !myReading?.hasPersonalBookInfo && (
              <p className="mt-1 text-xs font-mono text-[var(--color-ink-faint)]">書籍情報: {book.totalPages}ページ</p>
            )}
            {book.isbn && (
              <p className="mt-1 text-xs font-mono text-[var(--color-ink-faint)]">ISBN: {book.isbn}</p>
            )}

            <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[13px] text-ink-muted">
              <span className="inline-flex items-center gap-1">
                <FiBookOpen aria-hidden />{readingCount}人が読書中
              </span>
              <span className="inline-flex items-center gap-1">
                <FiCheckCircle aria-hidden />{completedCount}人が読了
              </span>
              <a href="#events" className="inline-flex items-center gap-1 hover:text-accent hover:underline">
                <FiCalendar aria-hidden />{eventCount}件の読書会
              </a>
            </div>

            {/* 自分のステータス */}
            <div className="mt-4">
              {readingState === "loading" ? (
                <p role="status" className="text-sm text-ink-muted">読書記録を確認中…</p>
              ) : readingState === "error" ? (
                <div role="alert" className="text-sm text-accent">
                  読書記録を取得できませんでした。
                  <button type="button" className="min-h-10 underline" onClick={() => {
                    setReadingState("loading");
                    void fetchMyReading();
                  }}>再読み込み</button>
                </div>
              ) : !myReading ? (
                <button type="button" disabled={busy} onClick={startReading}
                  className="min-h-11 rounded-md bg-accent px-4 text-sm whitespace-nowrap text-white hover:bg-accent-strong disabled:opacity-50">
                  {busy ? "登録中…" : "読み始める"}
                </button>
              ) : myReading.status === "READING" ? (
                <>
                  <span className="badge-reading">読書中</span>
                  <PageMeter current={myReading.currentPage} total={personalTotalPages} />
                </>
              ) : (
                <span className="badge-completed">読了</span>
              )}
            </div>
          </div>
          {readingState === "ready" && myReading && (
            myReading.status === "READING" ? (
              <PageNumbers current={myReading.currentPage} total={personalTotalPages} />
            ) : (
              <div className="col-start-2 row-start-2 mt-3 space-y-2 text-xs text-[var(--color-ink-faint)] sm:mt-2">
                <p>{personalTotalPages > 0 ? `総ページ数: ${personalTotalPages}` : "総ページ数未設定"}</p>
                {myReading.completedAt && (
                  <p className="font-mono">読了日: {new Date(myReading.completedAt).toLocaleDateString("ja-JP")}</p>
                )}
              </div>
            )
          )}
        </div>

        {error && <p role="alert" className="mt-2 text-sm text-accent">{error}</p>}
        {myReading?.status === "READING" && readingState === "ready" && (
          <ReadingControls bookId={book.id} title={book.title} readingId={myReading.id}
            current={myReading.currentPage} total={personalTotalPages}
            onUpdatePage={async (id, currentPage, totalPages) => {
              const updated = await updateReading(id, { currentPage, totalPages });
              setMyReading(r => r && ({ ...r, currentPage: updated.currentPage, totalPages: updated.totalPages, updatedAt: updated.updatedAt }));
              setReadersRefreshKey(k => k + 1);
            }}
            onStatusChange={async (id, status) => {
              await updateReading(id, { status });
              await fetchMyReading();
              refreshReaders();
            }}
            onRemoveReading={() => { setMyReading(null); refreshReaders(); }}
          />
        )}

        {isCompleted && myReading && (
          <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-border-subtle pt-4">
            <Link href={`/books/${book.id}/read?settings=1`} className="btn-secondary-sm inline-flex min-h-10 items-center gap-2 whitespace-nowrap">
              <FiSettings aria-hidden />地域・年代・ジャンル設定
            </Link>
            <Link
              href={`/books/${book.id}/chat`}
              className="btn-primary-sm whitespace-nowrap"
            >
              読了チャットに参加
            </Link>
            <button
              type="button" disabled={busy} onClick={startReading}
              className="whitespace-nowrap text-xs text-[var(--color-ink-faint)] hover:text-[var(--color-accent)]"
            >
              読みかけに戻す
            </button>
          </div>
        )}

        {isCompleted && myReading && (
          <section className="mt-5 w-full rounded-md border border-[var(--color-border-subtle)] bg-[var(--color-bg-soft)] p-4 sm:p-5">
            <div className="mb-4">
              <h2 className="text-sm font-medium text-[var(--color-ink-primary)]">
                読了メモ・感想
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[var(--color-ink-muted)]">
                読了した本について、自分の感想を残せます。
              </p>
            </div>
            <div className="space-y-3">
              <CompletedBookImpressionEditor
                bookId={book.id}
                workId={impressionWorkId}
                editionId={myReading.editionId}
              />
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                <Link
                  href={appendReturnTo(
                    impressionWorkId ? `/works/${impressionWorkId}` : `/books/${book.id}/impressions`
                  )}
                  className="whitespace-nowrap text-xs text-[var(--color-accent)] hover:underline"
                >
                  みんなの感想を見る
                </Link>
                <Link
                  href="/mypage/completed"
                  className="whitespace-nowrap text-xs text-[var(--color-ink-faint)] hover:text-[var(--color-accent)]"
                >
                  読了本一覧に戻る
                </Link>
              </div>
            </div>
          </section>
        )}
      </div>

      {/* 今読んでいる人 */}
      <div className="mt-5 card-base p-5">
        <CurrentlyReadingList bookId={bookId} refreshKey={readersRefreshKey} />
      </div>

      {/* 読書会の予定 */}
      <div className="mt-5" id="events">
        <ReadingEvents bookId={bookId} bookTitle={book?.title} />
      </div>

      {/* チャットへのリンク */}
      <div className="mt-5 card-base p-4 text-center">
        <Link
          href={`/books/${book.id}/chat`}
          className="font-serif text-sm text-[var(--color-accent)] hover:underline"
        >
          読了チャットを見る →
        </Link>
      </div>
    </div>
  );
}

function getSafeSearchReturnTo(value: string | null) {
  if (!value || typeof window === "undefined") return null;

  try {
    const url = new URL(value, window.location.origin);
    if (url.origin !== window.location.origin) return null;
    if (url.pathname !== "/books/search") return null;

    return `${url.pathname}${url.search}`;
  } catch {
    return null;
  }
}
