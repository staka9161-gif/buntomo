import Link from "next/link";
import { pressLine } from "@/lib/book-photo/candidates";
import { sameEdition, readingLabels, type Choice, type ShelfEntry } from "@/lib/book-photo/registration";
import EditionPicker, { EditionInfo } from "./EditionPicker";

const fields = [
  ["title", "書名"], ["author", "著者"], ["volume", "巻・版"],
  ["publisher", "出版社"], ["imprint", "レーベル"],
] as const;
type Field = typeof fields[number][0];

type Props = {
  book: Choice;
  index: number;
  warning: string;
  extraLines: string[];
  shelf: ShelfEntry[];
  selected: Choice[];
  onChange: (updated: Choice) => void;
};

export default function CandidateEditor({ book, index, warning, extraLines, shelf, selected, onChange }: Props) {
  const lines = Array.from(new Set([...extraLines, ...book.lines]));
  const edition = book.edition;
  const duplicate = edition && selected.some(other => other !== book && other.edition && sameEdition(other.edition, edition));
  const registered = edition && shelf.some(entry => sameEdition(entry, edition));
  if (book.saved && edition) {
    return (
      <div className="border-l-2 border-status-success py-1 pl-3">
        <p className="mb-1 text-sm font-medium text-status-success">{book.saved.duplicate ? "登録済み・変更なし" : readingLabels[book.status] + "に登録しました"}</p>
        <EditionInfo edition={edition} />
        {book.saved.bookId && <Link href={"/books/" + encodeURIComponent(book.saved.bookId)} className="mt-2 inline-block text-sm underline">本ページを見る</Link>}
      </div>
    );
  }
  function update(field: Field, value: string) {
    const next = { ...book, [field]: value, edition: undefined, selected: false, error: undefined };
    if (field === "imprint" && !book.publisher) next.publisher = pressLine(value)?.publisher ?? "";
    onChange(next);
  }
  return (
    <fieldset className="min-w-0 rounded-lg border border-border-subtle bg-bg-elevated p-4 shadow-card">
      <legend className="sr-only">候補 {index + 1}</legend>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-medium">候補 {index + 1}</span>
        <span className="text-xs font-medium text-accent" role="status">
          {registered ? "登録済み" : duplicate ? "他で選択済み" : warning || (edition ? "" : !book.title.trim() ? "書名未判別" : !book.author.trim() ? "著者未判別" : book.uncertain ? "要確認" : "")}
        </span>
      </div>
      {edition ? (
        <div className="space-y-3">
          <EditionInfo edition={edition} />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="flex min-h-11 items-center gap-2 text-sm font-medium">
              <input type="checkbox" checked={book.selected} disabled={!!duplicate || !!registered} className="size-5 accent-status-success"
                onChange={e => onChange({ ...book, selected: e.target.checked, error: undefined })} />
              登録する
            </label>
            <select aria-label="読書状態" value={book.status} className="min-h-11 rounded border border-border-subtle px-3 text-base"
              onChange={e => onChange({ ...book, status: e.target.value as Choice["status"] })}>
              <option value="READING">読みかけ</option>
              <option value="COMPLETED">読了</option>
            </select>
          </div>
          <button type="button" className="min-h-10 text-sm underline"
            onClick={() => onChange({ ...book, selected: false, edition: undefined, error: undefined })}>読み取り内容に戻る</button>
        </div>
      ) : <>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-6">
          {fields.map(([field, label]) => (
            <label key={field} className={"min-w-0 text-xs font-medium text-ink-muted " +
              (field === "title" ? "col-span-2 sm:col-span-6" : field === "author" ? "col-span-2 sm:col-span-4" :
                field === "volume" ? "col-span-2" : "sm:col-span-3")}>
              {label}
              <input className="mt-1 block min-h-11 w-full rounded border border-ink-faint/40 bg-white/60 px-2.5 text-base font-normal text-ink-primary focus:outline-status-success"
                value={book[field]} autoComplete="off" placeholder={field === "volume" ? "例：第2巻" : "未判別"}
                onChange={e => update(field, e.target.value)} />
            </label>
          ))}
        </div>
        {lines.length > 0 && (
          <details key={extraLines.length} open={extraLines.length > 0} className="mt-3 text-sm">
            <summary className="cursor-pointer py-2 text-status-success">読み取り文字から入力（{lines.length}行）</summary>
            {lines.map(line => (
              <div key={line} className="flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle py-2">
                <span className="min-w-0 flex-1 break-all">{line}</span>
                <select value="" aria-label={line + " の入力先"} onChange={e => update(e.target.value as Field, line)}
                  className="min-h-10 rounded border border-border-subtle px-2">
                  <option value="" disabled>入力先</option>
                  {fields.map(([field, label]) => <option key={field} value={field}>{label}</option>)}
                </select>
              </div>
            ))}
          </details>
        )}
      </>}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle pt-3">
        <span className="text-xs text-ink-muted">{edition ? "選択した書誌で登録" : "書名・著者名またはISBNで照合"}</span>
        <EditionPicker book={book} selected={selected} shelf={shelf}
          choose={edition => onChange({ ...book, selected: true, edition, error: undefined })} />
      </div>
      {book.error && <p role="alert" className="mt-2 text-sm text-accent">{book.error}</p>}
    </fieldset>
  );
}
