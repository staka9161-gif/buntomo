import { useEffect, useRef, useState } from "react";
import { FiCheck, FiSearch, FiX } from "react-icons/fi";
import { lookupPhoto } from "@/lib/book-photo/edition-match";
import { candidateQuery, sameEdition, searchEditions, selectable, type Choice, type EditionChoice, type ShelfEntry } from "@/lib/book-photo/registration";

export function EditionInfo({ edition }: { edition: EditionChoice }) {
  return (
    <div className="min-w-0 flex-1 text-sm break-words">
      <p className="font-medium">{edition.title}</p>
      <p className="text-ink-muted">{[edition.author, edition.publisher, edition.label, edition.volume, edition.publishedDate, edition.totalPages > 0 && edition.totalPages + "ページ"].filter(Boolean).join(" / ")}</p>
      <p className="mt-1 text-xs text-ink-muted">{edition.isbn ? "ISBN " + edition.isbn : "ISBNなし"}</p>
    </div>
  );
}

type Props = {
  book: Choice;
  shelf: ShelfEntry[];
  selected: Choice[];
  choose: (edition: EditionChoice) => void;
};

export default function EditionPicker({ book, shelf, selected, choose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const pending = useRef<AbortController | null>(null);
  const [term, setTerm] = useState("");
  const [isbnOnly, setIsbnOnly] = useState(false);
  const [results, setResults] = useState<EditionChoice[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  function stop() {
    pending.current?.abort();
    pending.current = null;
    setBusy(false);
    setMessage("");
    setResults([]);
  }
  useEffect(() => () => pending.current?.abort(), []);

  async function lookup(input: string, byIsbn: boolean) {
    stop();
    const controller = new AbortController();
    pending.current = controller;
    setBusy(true);
    try {
      const matches = byIsbn
        ? await searchEditions(input, true, controller.signal)
        : await lookupPhoto(book, input, controller.signal);
      if (controller.signal.aborted) return;
      setResults(matches);
      if (!matches.length) setMessage("該当する版がありません。検索語を変えるか、ISBNでお試しください。");
    } catch (error) {
      if (!controller.signal.aborted) setMessage(error instanceof Error ? error.message : "書誌を検索できませんでした。");
    } finally {
      if (pending.current === controller) {
        pending.current = null;
        setBusy(false);
      }
    }
  }

  function open() {
    const query = candidateQuery(book);
    setTerm(query);
    setIsbnOnly(false);
    dialog.current?.showModal();
    if (query) void lookup(query, false);
  }

  return (
    <>
      <button type="button" onClick={open} className="btn-secondary inline-flex min-h-11 items-center justify-center gap-2 px-3">
        <FiSearch aria-hidden />{book.edition ? "版を選び直す" : "書誌を検索"}
      </button>
      <dialog ref={dialog} onClose={stop} aria-label="書誌を検索して版を選ぶ"
        className="m-auto max-h-[90dvh] w-[calc(100%-1.5rem)] max-w-xl rounded-lg bg-bg-elevated text-ink-primary shadow-xl backdrop:bg-black/50">
        <div className="sticky top-0 z-10 border-b border-border-subtle bg-bg-elevated p-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg">版を選ぶ</h2>
            <button type="button" aria-label="検索を閉じる" onClick={() => dialog.current?.close()} className="grid size-10 place-items-center">
              <FiX size={20} />
            </button>
          </div>
          <p className="mb-3 line-clamp-2 break-all text-sm text-ink-muted">
            {[book.title, book.author, book.volume, book.publisher, book.imprint].filter(Boolean).join(" / ")}
          </p>
          <div className="mb-2 flex gap-4">
            {["書名・著者名", "ISBN"].map((label, index) => (
              <button type="button" key={label} aria-pressed={isbnOnly === !!index}
                className="min-h-10 border-b-2 border-transparent text-sm aria-pressed:border-accent aria-pressed:text-accent"
                onClick={() => { stop(); setIsbnOnly(!!index); setTerm(index ? "" : book.title); }}>{label}</button>
            ))}
          </div>
          <form onSubmit={e => { e.preventDefault(); void lookup(term, isbnOnly); }} className="flex gap-2">
            <input value={term} onChange={e => { stop(); setTerm(e.target.value); }}
              aria-label={isbnOnly ? "ISBN" : "書名・著者名"} autoComplete="off" maxLength={250}
              placeholder={isbnOnly ? "ISBN 10桁または13桁" : "書名・著者名"}
              className="min-h-11 min-w-0 flex-1 rounded border border-ink-faint/40 bg-white/60 px-2 text-base" />
            <button type="submit" disabled={busy || !term.trim()} className="btn-primary shrink-0 px-4 disabled:opacity-50">検索</button>
          </form>
        </div>
        {busy && <p role="status" className="p-4 text-sm">書誌を検索中…</p>}
        {message && <p role="status" className="p-4 text-sm text-accent">{message}</p>}
        <ul className="divide-y divide-border-subtle">
          {results.map((edition, i) => {
            const registered = shelf.some(entry => sameEdition(entry, edition));
            const alreadyChosen = selected.some(other => other !== book && other.edition && sameEdition(other.edition, edition));
            const similar = shelf.some(entry => entry.title.trim() === edition.title.trim());
            const reason = registered ? "登録済み" : alreadyChosen ? "他で選択済み" : !selectable(edition) ? "書誌未確定" : "";
            return (
              <li key={i} className="flex flex-wrap items-center justify-between gap-3 p-4">
                <div className="min-w-36 flex-1">
                  <EditionInfo edition={edition} />
                  {!registered && similar && <p className="mt-1 text-xs text-accent">同名の本が登録されています</p>}
                  {!selectable(edition) && <p className="mt-1 text-xs text-accent">ISBNまたは書誌情報を確認してください</p>}
                </div>
                <button type="button" className="btn-secondary-sm inline-flex min-h-11 items-center gap-1 disabled:border-transparent disabled:text-ink-muted"
                  disabled={!!reason} onClick={() => { dialog.current?.close(); choose(edition); }}>
                  {!reason && <FiCheck aria-hidden />}{reason || "この版を選ぶ"}
                </button>
              </li>
            );
          })}
        </ul>
      </dialog>
    </>
  );
}
