"use client";

import { useEffect, useId, useRef, useState } from "react";
import { FiEdit } from "react-icons/fi";
import { parseBookInfo, type ReadingBookInfo } from "@/lib/reading-book-info";
import { isValidTotalPages } from "@/lib/reading-pages";
import { updateReading, type SavedBookInfo } from "./shelf";

type Props = ReadingBookInfo & {
  readingId: string;
  bookId: string;
  updatedAt: string;
  totalPages: number;
  currentPage: number;
  disabled?: boolean;
  onSaved: (reading: SavedBookInfo) => void;
};

const inputClass = "mt-1 block h-11 w-full min-w-0 rounded-md border border-ink-primary/20 bg-white px-3 text-base text-ink-primary focus:outline-accent";

export default function BookInfoButton({
  readingId, bookId, updatedAt, title, author, publisher, isbn, totalPages, currentPage, disabled, onSaved,
}: Props) {
  const headingId = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [version, setVersion] = useState("");

  useEffect(() => {
    if (version) dialog.current?.showModal();
  }, [version]);

  function open() {
    setVersion(updatedAt);
    setSaved(false);
    setError("");
  }

  async function save(form: HTMLFormElement) {
    if (busy || disabled) return;
    const fields = new FormData(form);
    const parsed = parseBookInfo(Object.fromEntries(fields), isbn);
    if ("error" in parsed) return setError(parsed.error);
    const pages = String(fields.get("totalPages")).normalize("NFKC").trim();
    const next = Number(pages);
    if ((pages || totalPages) && (!/^\d+$/.test(pages) || !isValidTotalPages(next))) {
      return setError("総ページ数は1〜100000の整数で入力してください");
    }
    if (next !== totalPages && next < currentPage) {
      return setError(`現在の読書位置（${currentPage}ページ）以上の総ページ数を入力してください`);
    }
    setBusy(true);
    setError("");
    try {
      const result = await updateReading(readingId, {
        bookInfo: parsed.info, expectedUpdatedAt: version,
        ...(next !== totalPages ? { totalPages: next } : {}),
      });
      if (result.book.id !== bookId) throw new Error("対象の本を確認できませんでした");
      // Only replace editable fields; keep the shelf's validated Work/Edition links.
      onSaved({
        id: readingId, updatedAt: result.updatedAt, totalPages: result.totalPages,
        book: { id: bookId, ...parsed.info, coverImageUrl: result.book.coverImageUrl },
      });
      setSaved(true);
      dialog.current?.close();
    } catch (cause) {
      setError(cause instanceof Error && !(cause instanceof TypeError) ? cause.message : "書籍情報を保存できませんでした。通信状態を確認してください。");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button type="button" aria-label={`「${title}」の書籍情報を編集`} aria-haspopup="dialog" title="書籍情報を編集"
        disabled={busy || disabled} onClick={open}
        className="group absolute -right-4 -top-4 grid size-10 place-items-center rounded-full disabled:opacity-60">
        <span className="grid size-6 place-items-center rounded-full border border-ink-primary/15 bg-white text-ink-primary opacity-70 shadow-sm transition-opacity group-hover:bg-accent-soft group-hover:text-accent group-hover:opacity-100 group-focus-visible:opacity-100 group-active:opacity-100">
          <FiEdit aria-hidden size={12} />
        </span>
      </button>
      <span role="status" className="sr-only">{saved && "書籍情報を保存しました"}</span>
      <dialog ref={dialog} aria-labelledby={headingId} onCancel={event => { if (busy) event.preventDefault(); }}
        onClose={() => setVersion("")}
        className="fixed m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-lg bg-white p-5 text-left text-ink-primary shadow-lg backdrop:bg-black/40">
        {version && (
          <form onSubmit={e => { e.preventDefault(); void save(e.currentTarget); }} onInput={() => setError("")}>
            <h2 id={headingId} className="font-serif text-xl font-semibold">書籍情報を編集</h2>
            <p className="mt-1 text-xs text-ink-muted">自分の読書記録にのみ反映されます。</p>
            <fieldset disabled={busy} className="mt-4 grid min-w-0 gap-3 text-sm">
              <label className="min-w-0">書名
                <input name="title" required maxLength={300} defaultValue={title} className={inputClass} />
              </label>
              <label className="min-w-0">著者
                <input name="author" required maxLength={300} defaultValue={author} className={inputClass} />
              </label>
              <label className="min-w-0">出版社
                <input name="publisher" maxLength={200} defaultValue={publisher ?? ""} className={inputClass} />
              </label>
              <div className="grid grid-cols-[minmax(0,1fr)_6rem] gap-3 max-[360px]:grid-cols-1">
                <label className="min-w-0">ISBN
                  <input name="isbn" maxLength={128} defaultValue={isbn ?? ""} className={inputClass} />
                </label>
                <label className="min-w-0">総ページ数
                  <input name="totalPages" inputMode="numeric" required={totalPages > 0} defaultValue={totalPages || ""} className={inputClass} />
                </label>
              </div>
            </fieldset>
            {error && <p role="alert" className="mt-3 text-sm text-accent">{error}</p>}
            <div className="mt-5 grid grid-cols-2 gap-2">
              <button type="button" disabled={busy} onClick={() => dialog.current?.close()} className="btn-secondary-sm min-h-11">キャンセル</button>
              <button type="submit" disabled={busy || disabled} className="btn-dark min-h-11 disabled:opacity-50">{busy ? "保存中…" : "保存"}</button>
            </div>
          </form>
        )}
      </dialog>
    </>
  );
}
