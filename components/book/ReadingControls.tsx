"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { FiBookOpen, FiCheck, FiCheckCircle } from "react-icons/fi";
import { isValidCurrentPage, isValidTotalPages } from "@/lib/reading-pages";
import ReadingStatusRemoveButton from "./ReadingStatusRemoveButton";
import ProgressBar from "./ProgressBar";

type ProgressProps = { current: number; total: number };

export function PageMeter({ current, total }: ProgressProps) {
  if (total <= 0) return null;
  return (
    <div className="mt-1 text-xs tabular-nums sm:mt-3">
      <ProgressBar percent={Math.min(100, Math.floor((current / total) * 100))} />
    </div>
  );
}

export function PageNumbers({ current, total }: ProgressProps) {
  return (
    <div className={`col-start-2 row-start-2 mt-3 flex flex-wrap justify-between gap-x-3 text-xs tabular-nums text-ink-muted ${total > 0 ? "sm:mt-1" : ""}`}>
      <span>{current} / {total > 0 ? `${total} ページ` : "総ページ数未設定"}</span>
      {total > 0 && <span>残り{Math.max(0, total - current)}ページ</span>}
    </div>
  );
}

type Props = {
  bookId: string;
  title: string;
  readingId: string;
  current: number;
  total: number;
  onUpdatePage?: (id: string, current: number, total: number) => Promise<void>;
  onStatusChange?: (id: string, status: string) => Promise<void> | void;
  onRemoveReading?: (id: string) => Promise<void> | void;
};

const inputClass = "mt-1 block h-10 w-full min-w-0 rounded-md border border-ink-primary/20 bg-white px-2 text-base tabular-nums text-ink-primary focus:outline-accent";

export default function ReadingControls({
  bookId, title, readingId, current, total, onUpdatePage, onStatusChange, onRemoveReading,
}: Props) {
  const [draft, setDraft] = useState<{ page?: string; total?: string; baseTotal?: number }>({});
  if (draft.baseTotal !== undefined && draft.baseTotal !== total) {
    setDraft({ page: draft.page });
  }
  const [pending, setPending] = useState<"progress" | "finish" | "remove" | null>(null);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const sending = useRef(false);
  const fields = {
    page: draft.page ?? (current ? String(current) : ""),
    total: draft.total ?? (total ? String(total) : ""),
  };
  const nextPage = Number(fields.page);
  const nextTotal = Number(fields.total);
  const over = nextTotal > 0 && nextPage > nextTotal;

  function edit(field: "page" | "total", value: string) {
    setDraft({ ...draft, [field]: value.normalize("NFKC").replace(/[^0-9]/g, ""),
      ...(field === "total" ? { baseTotal: total } : {}) });
    setError("");
    setSaved(false);
  }

  async function submit(action: "progress" | "finish") {
    if (sending.current || pending) return;
    setSaved(false);
    setError("");
    if (action === "progress" && (!isValidTotalPages(nextTotal) || !isValidCurrentPage(nextPage) || over)) {
      setError("現在ページは0〜100000、総ページ数は1〜100000の整数で入力してください");
      return;
    }
    sending.current = true;
    setPending(action);
    try {
      if (action === "progress" && onUpdatePage) {
        await onUpdatePage(readingId, nextPage, nextTotal);
        setDraft({});
        setSaved(true);
      } else if (action === "finish" && onStatusChange) {
        await onStatusChange(readingId, "COMPLETED");
      }
    } catch (cause) {
      setError(cause instanceof Error && !(cause instanceof TypeError) ? cause.message : "読書記録を更新できませんでした。通信状態を確認してください。");
    } finally {
      sending.current = false;
      setPending(null);
    }
  }

  return (
    <fieldset disabled={pending !== null} className="mt-4 min-w-0 border-t border-border-subtle pt-3 disabled:opacity-70">
      <legend className="sr-only">{title}の読書記録</legend>
      {onUpdatePage && (
        <form onSubmit={e => { e.preventDefault(); void submit("progress"); }}
          className="grid grid-cols-[1fr_1.2fr_auto] items-end gap-2 sm:grid-cols-[7rem_8rem_auto] sm:justify-start">
          <label className="min-w-0 text-xs text-ink-muted">現在ページ
            <input inputMode="numeric" value={fields.page} placeholder="0" aria-invalid={over}
              onChange={e => edit("page", e.target.value)} className={inputClass} />
          </label>
          <label className="min-w-0 text-xs text-ink-muted">総ページ数<span className="hidden sm:inline">（自分用）</span>
            <input inputMode="numeric" value={fields.total} placeholder="未設定" aria-label="この読書記録の総ページ数"
              onChange={e => edit("total", e.target.value)} className={inputClass} />
          </label>
          <button type="submit" disabled={over} className="inline-flex h-10 w-20 items-center justify-center gap-1 rounded-md bg-ink-primary px-2 text-sm whitespace-nowrap text-white disabled:opacity-50">
            {pending === "progress" ? "更新中" : saved ? <><FiCheck aria-hidden />更新済</> : "更新"}
          </button>
        </form>
      )}
      {over && <p role="alert" className="mt-2 text-sm text-accent">現在ページが総ページ数を超えています</p>}
      {error && <p role="alert" className="mt-2 text-sm text-accent">{error}</p>}
      <span role="status" className="sr-only">{saved && "ページ数を更新しました"}</span>
      <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] sm:gap-x-5 sm:text-sm">
        {onUpdatePage && (
          <Link href={`/books/${bookId}/read`} aria-disabled={!!pending} onClick={event => { if (pending) event.preventDefault(); }}
            className="inline-flex min-h-10 items-center gap-1 rounded-md bg-status-success px-2 font-medium whitespace-nowrap text-white hover:bg-[#23533f] sm:px-3">
            <FiBookOpen aria-hidden />{current ? "続きを読む" : "本を開く"}
          </Link>
        )}
        {onStatusChange && (
          <button type="button" onClick={() => void submit("finish")} className="inline-flex min-h-10 items-center gap-1 whitespace-nowrap text-status-success hover:underline">
            <FiCheckCircle aria-hidden />{pending === "finish" ? "変更中…" : "読了にする"}
          </button>
        )}
        {onRemoveReading && (
          <ReadingStatusRemoveButton readingStatusId={readingId} bookTitle={title} onRemoved={onRemoveReading}
            onRemovingChange={removing => setPending(removing ? "remove" : null)}
            className="min-h-10 whitespace-nowrap text-xs text-ink-muted hover:text-accent hover:underline" />
        )}
      </div>
    </fieldset>
  );
}
