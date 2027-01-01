"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { FiBookOpen, FiCalendar, FiCheckCircle, FiEdit2, FiSettings } from "react-icons/fi";
import BookCover from "./BookCover";
import BookInfoButton from "./BookInfoButton";
import { completedDate, type SavedBookInfo } from "./shelf";
import ReadingControls, { PageMeter, PageNumbers } from "./ReadingControls";
import { CoverRoundButton, type RoundSaved } from "./ReadingRoundButton";

interface BookCardProps {
  id: string;
  title: string;
  author: string;
  publisher?: string | null;
  isbn?: string | null;
  updatedAt?: string;
  onBookSaved?: (reading: SavedBookInfo) => void;
  coverImageUrl: string | null;
  currentPage?: number;
  totalPages: number;
  status?: string;
  completedAt?: string | null;
  readingId?: string;
  readingRound?: number;
  onRoundSaved?: RoundSaved;
  readingCount?: number;
  completedCount?: number;
  eventCount?: number;
  onUpdatePage?: (readingId: string, page: number, totalPages: number) => Promise<void>;
  onStatusChange?: (readingId: string, status: string) => Promise<void> | void;
  onCompletedAtChange?: (readingId: string, completedAt: string) => Promise<boolean> | boolean;
  onDelete?: (readingId: string) => Promise<void> | void;
  onRemoveReading?: (readingStatusId: string) => Promise<void> | void;
  showCompletedDate?: boolean;
  impressionHref?: string;
  impressionEditor?: ReactNode;
}

export default function BookCard({
  id,
  title,
  author,
  publisher,
  isbn,
  updatedAt,
  onBookSaved,
  coverImageUrl,
  currentPage,
  totalPages,
  status,
  completedAt,
  readingId,
  readingRound = 1,
  onRoundSaved,
  readingCount = 0,
  completedCount = 0,
  eventCount = 0,
  onUpdatePage,
  onStatusChange,
  onCompletedAtChange,
  onDelete,
  onRemoveReading,
  showCompletedDate = false,
  impressionHref,
  impressionEditor,
}: BookCardProps) {
  const [editing, setEditing] = useState(false);
  const [date, setDate] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const reading = status === "READING";
  const completed = status === "COMPLETED";
  const showRound = readingId && onRoundSaved && (reading || completed);
  const mine = readingId && (onStatusChange || onCompletedAtChange || onDelete);
  const actionClass = "inline-flex min-h-10 items-center gap-1.5 whitespace-nowrap text-[13px] hover:underline";

  async function perform(action: () => void | Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (cause) {
      setError(cause instanceof Error && !(cause instanceof TypeError) ? cause.message : "読書記録を更新できませんでした。通信状態を確認してください。");
    } finally {
      setBusy(false);
    }
  }

  return (
    <article className="min-w-0 rounded-lg border border-border-subtle bg-white p-4 shadow-card sm:p-5">
      <div className="grid grid-cols-[74px_minmax(0,1fr)] items-start gap-x-4 sm:flex">
        <div className="contents sm:relative sm:block sm:shrink-0">
          <div className="relative">
            <Link href={`/books/${id}`} aria-label={`${title}の本ページ`} className="block">
              <BookCover title={title} url={coverImageUrl} hasBadge={!!showRound} className="h-[108px] w-[74px] sm:h-32 sm:w-[88px]" />
            </Link>
            {readingId && updatedAt && onBookSaved && (reading || completed) && (
              <BookInfoButton readingId={readingId} bookId={id} title={title} author={author} publisher={publisher ?? null}
                isbn={isbn ?? null} totalPages={totalPages} currentPage={currentPage ?? 0} updatedAt={updatedAt}
                disabled={busy} onSaved={onBookSaved} />
            )}
          </div>
          {showRound && (
            <CoverRoundButton readingId={readingId} title={title} round={readingRound} disabled={busy} onSaved={onRoundSaved} />
          )}
        </div>
        <div className="contents sm:block sm:min-w-0 sm:flex-1">
          <div className="col-start-2 row-start-1 min-w-0">
            <Link href={`/books/${id}`} className="block w-fit max-w-full font-serif text-[17px] font-semibold [overflow-wrap:anywhere] hover:text-accent sm:text-lg">
              {title}
            </Link>
            <p className="text-[13px] text-ink-muted [overflow-wrap:anywhere]">{author}</p>
            <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-xs text-ink-muted">
              <span className="inline-flex items-center gap-1"><FiBookOpen aria-hidden />{readingCount}人が読書中</span>
              <span className="inline-flex items-center gap-1"><FiCheckCircle aria-hidden />{completedCount}人が読了</span>
              <Link href={`/books/${id}#events`} className="inline-flex items-center gap-1 hover:text-accent hover:underline">
                <FiCalendar aria-hidden />{eventCount}件の読書会
              </Link>
            </div>
            {reading && <PageMeter current={currentPage ?? 0} total={totalPages} />}
          </div>
          {reading && <PageNumbers current={currentPage ?? 0} total={totalPages} />}
          {completed && (completedAt || showCompletedDate || mine) && (
            <div className="col-start-2 row-start-2 mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-muted sm:mt-3">
              <span className="rounded bg-[#e8f3ed] px-2 py-1 font-medium text-status-success">読了</span>
              <span className="max-sm:order-last">{completedDate(completedAt) || "読了日未設定"}</span>
              <span>{totalPages > 0 ? `総ページ数: ${totalPages}` : "総ページ数未設定"}</span>
            </div>
          )}
        </div>
      </div>
      {reading && readingId && (onUpdatePage || onStatusChange || onRemoveReading) && (
        <ReadingControls bookId={id} title={title} readingId={readingId} current={currentPage ?? 0}
          total={totalPages} onUpdatePage={onUpdatePage} onStatusChange={onStatusChange} onRemoveReading={onRemoveReading} />
      )}
      {completed && (completedAt || showCompletedDate || mine) && (
        <>
          <div className="mt-3 flex flex-wrap items-center gap-x-4 border-t border-border-subtle pt-2 text-accent">
            <Link href={`/books/${id}`} className={actionClass}>本ページを見る</Link>
            <Link href={`/books/${id}/chat`} className={actionClass}>読了チャットに参加</Link>
            {impressionHref && <Link href={impressionHref} className={actionClass}>みんなの感想を見る</Link>}
          </div>
          {mine && readingId && (
            <fieldset disabled={busy} className="min-w-0 text-ink-muted disabled:opacity-60">
              <div className="flex flex-wrap items-center gap-x-4">
                {onCompletedAtChange && !editing && (
                  <button type="button" onClick={() => { setDate(completedDate(completedAt)); setEditing(true); }} className={actionClass}>
                    <FiEdit2 aria-hidden />読了日を変更
                  </button>
                )}
                <Link href={`/books/${id}/read?settings=1`} className={actionClass}>
                  <FiSettings aria-hidden />地域・年代・ジャンル設定
                </Link>
                {onStatusChange && (
                  <button type="button" onClick={() => void perform(() => onStatusChange(readingId, "READING"))} className={actionClass}>読みかけに戻す</button>
                )}
                {onDelete && (
                  <button type="button" className={`${actionClass} hover:text-accent`} onClick={() => {
                    if (confirm(`「${title}」を本棚から削除しますか？`)) void perform(() => onDelete(readingId));
                  }}>削除</button>
                )}
              </div>
              {editing && onCompletedAtChange && (
                <form className="flex flex-wrap items-center gap-2 py-2" onSubmit={e => {
                  e.preventDefault();
                  void perform(async () => {
                    if (await onCompletedAtChange(readingId, date)) setEditing(false);
                  });
                }}>
                  <input type="date" required aria-label="読了日" value={date} onChange={e => setDate(e.target.value)}
                    className="h-10 max-w-full rounded border border-ink-primary/20 px-2 text-base text-ink-primary" />
                  <button type="submit" disabled={!date} className="btn-dark min-h-10 disabled:opacity-50">保存</button>
                  <button type="button" onClick={() => { setEditing(false); setError(""); }} className={actionClass}>キャンセル</button>
                </form>
              )}
              {error && <p role="alert" className="text-sm text-accent">{error}</p>}
            </fieldset>
          )}
          {impressionEditor && <div className="mt-2 [overflow-wrap:anywhere]">{impressionEditor}</div>}
        </>
      )}
    </article>
  );
}
