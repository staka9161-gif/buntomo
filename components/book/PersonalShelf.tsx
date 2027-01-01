"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useSession } from "next-auth/react";
import { FiBookmark, FiBookOpen, FiCheck, FiChevronRight, FiFilter, FiRefreshCw, FiSearch, FiX } from "react-icons/fi";
import { isReadingSort, readingSortLabels } from "@/lib/reading-sort";
import BookCard from "./BookCard";
import CompletedBookImpressionEditor from "./CompletedBookImpressionEditor";
import { completionMonth, saveReadingSort, selectShelf, type ShelfKind, type ShelfSort } from "./shelf";
import { useShelf } from "./useShelf";
import { ShelfError, ShelfLoading } from "./ShelfState";

export default function PersonalShelf({ kind }: { kind: ShelfKind }) {
  const { data: session, status } = useSession();
  const router = useRouter();
  const params = useSearchParams();
  const month = kind === "completed" ? params.get("month") ?? "" : "";
  const initialMonth = /^\d{4}-(0[1-9]|1[0-2])$/.test(month) ? month : "";
  useEffect(() => {
    if (status === "unauthenticated") router.replace("/login");
  }, [status, router]);
  if (status !== "authenticated" || !session.user?.id || session.user.accountStatus === "suspended") {
    return <ShelfLoading />;
  }
  return <Shelf key={`${session.user.id}:${kind}`} kind={kind} month={initialMonth} />;
}

const chip = "min-h-9 shrink-0 rounded-full border border-border-subtle bg-white px-3 text-xs text-ink-muted hover:border-accent aria-pressed:border-ink-primary aria-pressed:bg-ink-primary aria-pressed:text-white";

function Shelf({ kind, month }: { kind: ShelfKind; month: string }) {
  const completed = kind === "completed";
  const shelf = useShelf(kind);
  const [query, setQuery] = useState("");
  const [year, setYear] = useState("");
  const [completedSort, setCompletedSort] = useState<ShelfSort>("newest");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const [limit, setLimit] = useState(12);
  const counts = useMemo(() => {
    const counts = new Map<string, number>();
    if (completed) {
      for (const book of shelf.books) {
        const period = completionMonth(book.completedAt);
        const key = period === "unset" ? period : period.slice(0, 4);
        counts.set(key, (counts.get(key) ?? 0) + 1);
      }
    }
    return counts;
  }, [completed, shelf.books]);
  const selected = useMemo(() => selectShelf(shelf.books, query, month || year, completed ? completedSort : undefined),
    [shelf.books, query, month, year, completed, completedSort]);
  const isDefault = shelf.sort === shelf.defaultSort;
  async function saveDefault() {
    if (saving || isDefault) return;
    setSaving(true);
    setSaveError(false);
    try {
      await saveReadingSort(shelf.sort);
      shelf.setDefaultSort(shelf.sort);
    } catch {
      setSaveError(true);
    } finally {
      setSaving(false);
    }
  }
  const title = completed ? "読了した本" : "読みかけの本";
  function changePeriod(period: string) {
    if (month) window.history.replaceState(null, "", "/mypage/completed");
    setYear(period);
    setLimit(12);
  }
  const years = [...counts.keys()].filter(key => key !== "unset").sort().reverse();
  if (counts.has("unset")) years.push("unset");

  return (
    <div className="mx-auto max-w-3xl px-4 py-6 md:py-9">
      <nav aria-label="本棚" className="mb-4 flex items-center gap-2 text-sm text-ink-muted">
        <Link href="/mypage" className="hover:underline">マイページ</Link><FiChevronRight aria-hidden />
        <Link href={completed ? "/mypage/reading" : "/mypage/completed"} className="ml-auto flex min-h-10 items-center gap-1 hover:underline">
          {completed ? "読みかけの本へ" : "読了した本へ"}<FiChevronRight aria-hidden />
        </Link>
      </nav>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-serif text-2xl tracking-normal">{title}</h1>
        <Link href="/books/search" className="flex min-h-10 items-center gap-2 rounded-md bg-accent px-4 text-sm font-medium text-white hover:bg-accent-strong">
          <FiSearch aria-hidden />本を探す
        </Link>
      </div>
      {shelf.state === "loading" ? <ShelfLoading /> : shelf.state === "error" ? <ShelfError retry={shelf.reload} /> : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-0 basis-60 grow">
              <FiFilter aria-hidden className="absolute left-3 top-3.5 text-ink-muted" />
              <input type="text" value={query} aria-label="本棚をタイトル・著者で絞り込む"
                placeholder="書名・著者で絞り込み"
                className="h-11 w-full rounded-md border border-ink-primary/20 bg-white px-10 text-base focus:outline-accent"
                onChange={e => { setQuery(e.target.value); setLimit(12); }} />
              {query && <button type="button" title="入力をクリア" aria-label="入力をクリア"
                className="absolute top-0 right-0 grid size-11 place-items-center" onClick={() => { setQuery(""); setLimit(12); }}><FiX /></button>}
            </div>
            {completed ? (
              <select aria-label="並び順" value={completedSort} onChange={e => { setCompletedSort(e.target.value as ShelfSort); setLimit(12); }}
                className="h-11 rounded-md border border-ink-primary/20 bg-white px-2 text-sm">
                  <option value="newest">読了日が新しい順</option>
                  <option value="oldest">読了日が古い順</option>
                  <option value="title">タイトル順</option>
              </select>
            ) : (
              <div className="flex max-w-full flex-wrap items-center gap-2">
                <div className="flex h-11 max-w-full items-center rounded-md border border-ink-primary/20 bg-white">
                  <select aria-label="並び順" value={shelf.sort} disabled={saving}
                    className="h-full min-w-0 rounded-l-md px-2 text-sm"
                    onChange={e => {
                      if (!isReadingSort(e.target.value)) return;
                      shelf.applySort(e.target.value);
                      setLimit(12);
                      setSaveError(false);
                    }}>
                    {Object.entries(readingSortLabels).map(([value, label]) => (
                      <option key={value} value={value}>{label}</option>
                    ))}
                  </select>
                  <button type="button" aria-label="現在の並び順を再適用" title="現在の並び順を再適用"
                    className="grid h-full w-11 shrink-0 place-items-center rounded-r-md border-l border-border-subtle hover:bg-accent-soft"
                    onClick={() => shelf.applySort(shelf.sort)}>
                    <FiRefreshCw aria-hidden />
                  </button>
                </div>
                <button type="button" disabled={isDefault || saving} onClick={saveDefault}
                  className="inline-flex h-11 w-28 items-center justify-center gap-1.5 whitespace-nowrap rounded-md border border-accent/40 text-sm text-accent-strong hover:bg-accent-soft disabled:border-transparent disabled:bg-transparent disabled:text-status-success">
                  {isDefault ? <FiCheck aria-hidden /> : <FiBookmark aria-hidden />}
                  <span aria-live="polite">{saving ? "保存中…" : isDefault ? "既定の順" : "既定にする"}</span>
                </button>
              </div>
            )}
          </div>
          {saveError && <p role="alert" className="mt-2 text-sm text-accent">既定の並び順を保存できませんでした。もう一度お試しください。</p>}
          {completed && (
            <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="読了時期">
              <button type="button" className={chip} aria-pressed={!year && !month} onClick={() => changePeriod("")}>
                全期間 {shelf.books.length}冊
              </button>
              {month && <button type="button" aria-pressed className={`${chip} inline-flex items-center gap-1`}
                onClick={() => changePeriod("")}>{month.slice(0, 4)}年{Number(month.slice(5))}月 <FiX aria-hidden /></button>}
              {years.map(key => (
                <button key={key} type="button" aria-pressed={!month && year === key} onClick={() => changePeriod(key)} className={chip}>
                  {key === "unset" ? "未設定" : key + "年"} {counts.get(key)}冊
                </button>
              ))}
            </div>
          )}
          <div className="my-3 flex min-h-9 items-center justify-between text-sm text-ink-muted">
            <span role="status">{selected.length} / {shelf.books.length}冊</span>
            {(query || month || year) && <button type="button" className="min-h-9 text-accent hover:underline"
              onClick={() => { changePeriod(""); setQuery(""); }}>絞り込みを解除</button>}
          </div>
          {!selected.length ? (
            <div className="py-10 text-center text-ink-muted">
              <FiBookOpen aria-hidden className="mx-auto mb-3 size-7" />
              {shelf.books.length ? "条件に合う本はありません" : `${title}はまだありません`}
            </div>
          ) : (
            <div className="space-y-4">
              {selected.slice(0, limit).map(r => {
                const workId = r.workId ?? r.edition?.workId ?? r.book.migratedWorkId;
                return (
                  <BookCard key={r.id} {...r.book}
                    currentPage={r.currentPage} totalPages={r.totalPages ?? 0}
                    status={r.status} completedAt={r.completedAt} readingId={r.id}
                    readingRound={r.readingRound} onRoundSaved={shelf.roundSaved}
                    updatedAt={r.updatedAt} onBookSaved={r.canEditBookInfo ? shelf.bookSaved : undefined}
                    readingCount={r.readingCount} completedCount={r.completedCount} eventCount={r.eventCount}
                    onStatusChange={shelf.changeStatus}
                    onUpdatePage={completed ? undefined : shelf.updatePage}
                    onRemoveReading={completed ? undefined : shelf.remove}
                    onCompletedAtChange={completed ? shelf.updateDate : undefined}
                    onDelete={completed ? shelf.deleteCompleted : undefined}
                    showCompletedDate={completed}
                    impressionHref={!completed ? undefined : workId ? `/works/${workId}` : `/books/${r.book.id}/impressions`}
                    impressionEditor={completed && (
                      <CompletedBookImpressionEditor bookId={r.book.id} workId={workId} editionId={r.editionId} />
                    )}
                  />
                );
              })}
              {selected.length > limit && (
                <button className="btn-secondary w-full" type="button" onClick={() => setLimit(limit + 12)}>
                  さらに{Math.min(12, selected.length - limit)}冊を見る
                </button>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
