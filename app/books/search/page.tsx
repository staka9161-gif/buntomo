"use client";

import { startTransition, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useSession } from "next-auth/react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { FiCamera, FiChevronRight } from "react-icons/fi";
import { apiUrl } from "@/lib/api";
import IsbnSearchPanel from "@/components/book/IsbnSearchPanel";

interface SearchResult {
  isbn: string | null;
  title: string;
  author: string;
  publisher: string | null;
  publishedDate: string | null;
  totalPages: number;
  coverImageUrl: string | null;
  description: string | null;
  bookDbId: string | null;
  workDbId?: string | null;
  workId?: string | null;
  migratedWorkId?: string | null;
  readingCount: number;
  completedCount: number;
  eventCount: number;
}

function buildSearchReturnTo(params: URLSearchParams, fallbackQuery: string) {
  const nextParams = new URLSearchParams(params.toString());
  nextParams.delete("returnTo");
  const queryString = nextParams.toString();
  if (queryString) return `/books/search?${queryString}`;

  const trimmedQuery = fallbackQuery.trim();
  return trimmedQuery ? `/books/search?q=${encodeURIComponent(trimmedQuery)}` : "/books/search";
}

function buildScrollStorageKey(searchUrl: string) {
  return `bookSearch:scrollY:${encodeURIComponent(searchUrl)}`;
}

export default function BookSearchPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-3xl px-4 py-8">
          <p className="text-[var(--color-ink-faint)]">読み込み中...</p>
        </div>
      }
    >
      <BookSearchClient />
    </Suspense>
  );
}

function BookSearchClient() {
  const { data: session } = useSession();
  const router = useRouter();
  const searchParams = useSearchParams();
  const restoredQueryRef = useRef<string | null>(null);
  const searchRequestRef = useRef<AbortController | null>(null);
  const pendingScrollRestoreRef = useRef<string | null>(null);
  const [query, setQuery] = useState("");
  const [searchedQuery, setSearchedQuery] = useState("");
  const [searchError, setSearchError] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [addingIndex, setAddingIndex] = useState<number | null>(null);
  const [showManual, setShowManual] = useState(false);
  const [manualForm, setManualForm] = useState({
    title: "",
    author: "",
    publisher: "",
    totalPages: "",
    isbn: "",
  });
  const [manualSubmitting, setManualSubmitting] = useState(false);

  const runSearch = useCallback(async (nextQuery: string, restoreScrollForUrl?: string) => {
    const trimmedQuery = nextQuery.trim();
    if (!trimmedQuery) return;
    searchRequestRef.current?.abort();
    const controller = new AbortController();
    searchRequestRef.current = controller;
    pendingScrollRestoreRef.current = null;
    setLoading(true);
    setResults([]);
    setSearchError("");
    setSearchedQuery(trimmedQuery);
    try {
      const res = await fetch(apiUrl(`/api/books/search?q=${encodeURIComponent(trimmedQuery)}`), { signal: controller.signal });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "検索に失敗しました。再度お試しください。");
      if (controller.signal.aborted) return;
      if (restoreScrollForUrl) {
        pendingScrollRestoreRef.current = restoreScrollForUrl;
      }
      setResults(data.books || []);
    } catch (error) {
      if (controller.signal.aborted) return;
      setResults([]);
      setSearchError(error instanceof Error ? error.message : "検索に失敗しました。再度お試しください。");
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    // Old ISBN links belong exclusively to IsbnSearchPanel.
    if (searchParams.get("mode") === "isbn") return;
    const urlQuery = searchParams.get("q") ?? "";
    if (restoredQueryRef.current === urlQuery) return;

    const nextReturnTo = buildSearchReturnTo(searchParams, urlQuery);
    restoredQueryRef.current = urlQuery;
    startTransition(() => {
      setQuery(urlQuery);
      if (urlQuery.trim()) {
        void runSearch(urlQuery, nextReturnTo);
      } else {
        searchRequestRef.current?.abort();
        setResults([]);
        setSearchedQuery("");
        setSearchError("");
        setLoading(false);
      }
    });
  }, [runSearch, searchParams]);

  useEffect(() => () => {
    searchRequestRef.current?.abort();
    restoredQueryRef.current = null;
  }, []);

  useEffect(() => {
    if (loading || results.length === 0 || !pendingScrollRestoreRef.current) return;

    const searchUrl = pendingScrollRestoreRef.current;
    pendingScrollRestoreRef.current = null;
    restoreSearchScroll(searchUrl);
  }, [loading, results.length]);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedQuery = query.trim();
    if (!trimmedQuery) return;

    const currentParams = new URLSearchParams(window.location.search);
    const isbn = currentParams.get("isbn") ?? (currentParams.get("mode") === "isbn" ? currentParams.get("q") : null);
    const nextReturnTo = `/books/search?q=${encodeURIComponent(trimmedQuery)}${isbn ? `&isbn=${encodeURIComponent(isbn)}` : ""}`;
    restoredQueryRef.current = trimmedQuery;
    window.history.replaceState(null, "", nextReturnTo);
    await runSearch(trimmedQuery);
  };

  const currentReturnTo = buildSearchReturnTo(searchParams, searchedQuery);

  const rememberSearchState = () => {
    if (typeof window === "undefined") return;
    try {
      sessionStorage.setItem(buildScrollStorageKey(currentReturnTo), String(window.scrollY));
    } catch {
      // sessionStorage may be unavailable.
    }
  };

  const buildReturnHref = (path: string, hash = "") => {
    const separator = path.includes("?") ? "&" : "?";
    return `${path}${separator}returnTo=${encodeURIComponent(currentReturnTo)}${hash}`;
  };

  const getResultDetailLink = (book: SearchResult) => {
    if (book.bookDbId) {
      return { href: buildReturnHref(`/books/${book.bookDbId}`), label: "本ページを見る" };
    }

    const workId = book.workDbId || book.workId || book.migratedWorkId;
    if (workId) {
      return { href: buildReturnHref(`/works/${workId}`), label: "作品ページを見る" };
    }

    return null;
  };

  // 学習シグナル送信（バックグラウンド）
  const sendFeedback = (isbn: string | null, rank: number, action: string) => {
    if (!query.trim()) return;
    fetch(apiUrl("/api/search/feedback"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query: query.trim(), clickedIsbn: isbn, rankShown: rank, action }),
    }).catch(() => {});
  };

  const handleAddBook = async (book: SearchResult, index: number, status: string) => {
    if (!session) {
      router.push("/login");
      return;
    }
    setAddingIndex(index);
    // 学習シグナル: 登録アクション
    sendFeedback(book.isbn, index + 1, status === "COMPLETED" ? "read" : "registered");
    try {
      const registerRes = await fetch(apiUrl("/api/books"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(book),
      });
      const { book: registeredBook } = await registerRes.json();

      const statusRes = await fetch(apiUrl("/api/me/readings"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bookId: registeredBook.id, status }),
      });

      if (statusRes.ok) {
        rememberSearchState();
        router.push(buildReturnHref(`/books/${registeredBook.id}`));
      } else {
        const err = await statusRes.json();
        if (err.error?.includes("既に")) {
          rememberSearchState();
          router.push(buildReturnHref(`/books/${registeredBook.id}`));
        } else {
          alert(err.error || "登録に失敗しました");
        }
      }
    } finally {
      setAddingIndex(null);
    }
  };

  const handleManualAdd = async (status: string) => {
    if (!session) {
      router.push("/login");
      return;
    }
    if (!manualForm.title.trim() || !manualForm.author.trim()) {
      alert("タイトルと著者名は必須です");
      return;
    }
    setManualSubmitting(true);
    try {
      const registerRes = await fetch(apiUrl("/api/books"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: manualForm.title.trim(),
          author: manualForm.author.trim(),
          publisher: manualForm.publisher.trim() || null,
          totalPages: parseInt(manualForm.totalPages) || 0,
          isbn: manualForm.isbn.trim() || null,
          coverImageUrl: manualForm.isbn.trim()
            ? `https://covers.openlibrary.org/b/isbn/${manualForm.isbn.trim()}-M.jpg`
            : null,
          description: null,
        }),
      });
      const { book: registeredBook } = await registerRes.json();

      const statusRes = await fetch(apiUrl("/api/me/readings"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bookId: registeredBook.id, status }),
      });

      if (statusRes.ok) {
        rememberSearchState();
        router.push(buildReturnHref(`/books/${registeredBook.id}`));
      } else {
        const err = await statusRes.json();
        if (err.error?.includes("既に")) {
          rememberSearchState();
          router.push(buildReturnHref(`/books/${registeredBook.id}`));
        } else {
          alert(err.error || "登録に失敗しました");
        }
      }
    } finally {
      setManualSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <h1 className="mb-6 font-serif text-xl font-medium tracking-[0.05em] text-[var(--color-ink-primary)] md:text-2xl">本を探す</h1>

      <div className="mb-4 space-y-4">
        <form onSubmit={handleSearch} aria-label="書名・著者名検索">
          <label htmlFor="book-keyword" className="mb-1.5 block text-sm font-medium text-[var(--color-ink-primary)]">
            書名・著者名で検索
          </label>
          <div className="flex gap-2">
            <input
              id="book-keyword"
              type="text"
              value={query}
              onChange={event => setQuery(event.target.value)}
              placeholder="書名・著者名を入力"
              className="min-w-0 flex-1 rounded border border-[var(--color-border-subtle)] bg-[var(--color-bg-base)] px-3 py-3 text-base focus:border-[var(--color-accent)] focus:outline-none transition-colors"
            />
            <button type="submit" disabled={loading} className="btn-primary shrink-0 whitespace-nowrap disabled:opacity-50">
              {loading ? "検索中..." : "検索"}
            </button>
          </div>
        </form>

        {searchError && <p role="alert" className="text-sm text-red-700">{searchError}</p>}
        {loading && <p role="status" className="text-sm text-[var(--color-ink-muted)]">検索中...</p>}
        <IsbnSearchPanel />
        <Link href="/books/photo" prefetch={false} className="flex items-center gap-3 rounded-lg border border-border-subtle bg-bg-elevated px-4 py-3 hover:border-accent">
          <FiCamera aria-hidden size={21} className="shrink-0 text-accent" />
          <span className="flex flex-1 flex-wrap items-baseline gap-x-3">
            <span className="text-sm font-medium">写真で追加</span>
            <span className="text-xs text-ink-muted">表紙・背表紙を読み取る</span>
          </span>
          <FiChevronRight aria-hidden size={18} />
        </Link>
      </div>

      {/* 手動登録ボタン */}
      <div className="mb-6 text-right">
        <button
          onClick={() => setShowManual(!showManual)}
          className="text-sm text-[var(--color-accent)] hover:underline"
        >
          {showManual ? "閉じる" : "検索で見つからない場合は手動で登録"}
        </button>
      </div>

      {/* 手動登録フォーム */}
      {showManual && (
        <div className="mb-8 card-base p-6">
          <h2 className="mb-4 font-serif text-lg font-medium text-[var(--color-ink-primary)]">本を手動で登録</h2>
          <div className="space-y-3">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-[var(--color-ink-primary)]">
                タイトル <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={manualForm.title}
                onChange={(e) => setManualForm({ ...manualForm, title: e.target.value })}
                className="w-full rounded border border-[var(--color-border-subtle)] bg-[var(--color-bg-base)] px-3 py-2 text-sm focus:border-[var(--color-accent)] focus:outline-none transition-colors"
                placeholder="例: 人間失格"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium text-[var(--color-ink-primary)]">
                著者 <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={manualForm.author}
                onChange={(e) => setManualForm({ ...manualForm, author: e.target.value })}
                className="w-full rounded border border-[var(--color-border-subtle)] bg-[var(--color-bg-base)] px-3 py-2 text-sm focus:border-[var(--color-accent)] focus:outline-none transition-colors"
                placeholder="例: 太宰治"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium text-[var(--color-ink-primary)]">
                出版社
              </label>
              <input
                type="text"
                value={manualForm.publisher}
                onChange={(e) => setManualForm({ ...manualForm, publisher: e.target.value })}
                className="w-full rounded border border-[var(--color-border-subtle)] bg-[var(--color-bg-base)] px-3 py-2 text-sm focus:border-[var(--color-accent)] focus:outline-none transition-colors"
                placeholder="例: 新潮社"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1.5 block text-sm font-medium text-[var(--color-ink-primary)]">
                  総ページ数
                </label>
                <input
                  type="number"
                  value={manualForm.totalPages}
                  onChange={(e) =>
                    setManualForm({ ...manualForm, totalPages: e.target.value })
                  }
                  className="w-full rounded border border-[var(--color-border-subtle)] bg-[var(--color-bg-base)] px-3 py-2 text-sm focus:border-[var(--color-accent)] focus:outline-none transition-colors"
                  placeholder="例: 300"
                  min={0}
                />
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-medium text-[var(--color-ink-primary)]">
                  ISBN（任意）
                </label>
                <input
                  type="text"
                  value={manualForm.isbn}
                  onChange={(e) =>
                    setManualForm({ ...manualForm, isbn: e.target.value })
                  }
                  className="w-full rounded border border-[var(--color-border-subtle)] bg-[var(--color-bg-base)] px-3 py-2 text-sm focus:border-[var(--color-accent)] focus:outline-none transition-colors"
                  placeholder="例: 9784101006055"
                />
              </div>
            </div>
            <div className="flex gap-3 pt-2">
              <button
                onClick={() => handleManualAdd("READING")}
                disabled={manualSubmitting}
                className="btn-primary-sm disabled:opacity-50"
              >
                読み始める
              </button>
              <button
                onClick={() => handleManualAdd("COMPLETED")}
                disabled={manualSubmitting}
                className="border border-[rgb(184_71_60_/_0.4)] text-[var(--color-accent)] bg-transparent px-3.5 py-1.5 rounded text-xs tracking-[0.08em] hover:bg-[var(--color-accent-soft)] transition-colors disabled:opacity-50"
              >
                読了にする
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 検索結果 */}
      {results.length > 0 && (
        <>
          <h2 className="mb-3 text-sm font-medium text-[var(--color-ink-primary)]">書名・著者名の検索結果</h2>
          <div className="space-y-4">
            {results.map((book, i) => {
              const detailLink = getResultDetailLink(book);

              return (
              <div
                key={`${book.isbn || book.title}-${i}`}
                className="card-base flex gap-4 p-4"
              >
                {book.coverImageUrl ? (
                  <img
                    src={book.coverImageUrl}
                    alt={book.title}
                    className="h-32 w-22 shrink-0 rounded object-cover"
                    onError={(e) => {
                      (e.target as HTMLImageElement).style.display = "none";
                      (e.target as HTMLImageElement).nextElementSibling?.classList.remove(
                        "hidden"
                      );
                    }}
                  />
                ) : null}
                <div
                  className={`flex h-32 w-22 shrink-0 items-center justify-center rounded-sm bg-[rgb(31_42_68_/_0.05)] text-xs text-[var(--color-ink-faint)] ${book.coverImageUrl ? "hidden" : ""}`}
                >
                  No Image
                </div>
                <div className="flex min-w-0 flex-1 flex-col">
                  <h3 className="font-serif text-base font-medium text-[var(--color-ink-primary)]">{book.title}</h3>
                  <p className="text-sm text-[var(--color-ink-muted)]">{book.author}</p>
                  <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5">
                    {book.publisher && (
                      <p className="text-xs text-[var(--color-ink-faint)]">{book.publisher}</p>
                    )}
                    {book.publishedDate && (
                      <p className="text-xs text-[var(--color-ink-faint)]">{book.publishedDate}</p>
                    )}
                    {book.totalPages > 0 && (
                      <p className="text-xs text-[var(--color-ink-faint)]">{book.totalPages}ページ</p>
                    )}
                  </div>
                  <div className="mt-1 flex flex-wrap gap-2">
                    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs ${book.readingCount > 0 ? "bg-[var(--color-accent-soft)] text-[var(--color-accent)]" : "bg-[rgb(31_42_68_/_0.04)] text-[var(--color-ink-faint)]"}`}>
                      📖 {book.readingCount}人が読書中
                    </span>
                    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs ${book.completedCount > 0 ? "bg-[rgb(45_106_79_/_0.08)] text-[var(--color-status-success)]" : "bg-[rgb(31_42_68_/_0.04)] text-[var(--color-ink-faint)]"}`}>
                      ✅ {book.completedCount}人が読了
                    </span>
                    {book.bookDbId ? (
                      <Link
                        href={buildReturnHref(`/books/${book.bookDbId}`, "#events")}
                        onClick={rememberSearchState}
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs ${book.eventCount > 0 ? "bg-[var(--color-accent-soft)] text-[var(--color-accent)] hover:bg-[var(--color-accent-soft)]" : "bg-[rgb(31_42_68_/_0.04)] text-[var(--color-ink-faint)]"}`}
                      >
                        📅 {book.eventCount}件の読書会
                      </Link>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[rgb(31_42_68_/_0.04)] px-2 py-0.5 text-xs text-[var(--color-ink-faint)]">
                        📅 0件の読書会
                      </span>
                    )}
                  </div>
                  {book.description && (
                    <p className="mt-1 line-clamp-2 text-xs text-[var(--color-ink-muted)]">
                      {book.description}
                    </p>
                  )}
                  <div className="mt-auto flex flex-wrap items-center gap-2 pt-2">
                    {detailLink && (
                      <Link
                        href={detailLink.href}
                        onClick={rememberSearchState}
                        className="inline-flex min-h-8 items-center justify-center whitespace-nowrap rounded border border-[var(--color-border-subtle)] bg-[var(--color-bg-elevated)] px-3 py-1.5 text-xs font-medium tracking-[0.06em] text-[var(--color-ink-muted)] transition-colors hover:border-[var(--color-accent)] hover:bg-[var(--color-accent-soft)] hover:text-[var(--color-accent)]"
                      >
                        {detailLink.label}
                      </Link>
                    )}
                    <button
                      onClick={() => handleAddBook(book, i, "READING")}
                      disabled={addingIndex === i}
                      className="btn-primary-sm disabled:opacity-50"
                    >
                      読み始める
                    </button>
                    <button
                      onClick={() => handleAddBook(book, i, "COMPLETED")}
                      disabled={addingIndex === i}
                      className="border border-[rgb(184_71_60_/_0.4)] text-[var(--color-accent)] bg-transparent px-3 py-1 rounded text-xs tracking-[0.08em] hover:bg-[var(--color-accent-soft)] transition-colors disabled:opacity-50"
                    >
                      読了にする
                    </button>
                  </div>
                </div>
              </div>
              );
            })}
          </div>
        </>
      )}

      {!loading && !searchError && results.length === 0 && searchedQuery && (
        <div className="card-base p-8 text-center">
          <p className="break-words text-[var(--color-ink-muted)]">「{searchedQuery}」の検索結果がありません</p>
          <p className="mt-2 text-sm text-[var(--color-ink-faint)]">
            上の「手動で登録」から直接本を追加できます
          </p>
        </div>
      )}
    </div>
  );
}

function restoreSearchScroll(searchUrl: string) {
  if (typeof window === "undefined") return;
  try {
    const savedScrollY = Number(sessionStorage.getItem(buildScrollStorageKey(searchUrl)) ?? "");
    if (!Number.isFinite(savedScrollY) || savedScrollY <= 0) return;
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        window.scrollTo({ top: savedScrollY });
      });
    });
  } catch {
    // sessionStorage may be unavailable.
  }
}
