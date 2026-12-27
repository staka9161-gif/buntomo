"use client";

import { useId, useRef, useState } from "react";
import { FiEdit2, FiMinus, FiPlus } from "react-icons/fi";
import { isValidReadingRound, MAX_READING_ROUND } from "@/lib/reading-round";
import { updateReading } from "./shelf";

export type RoundSaved = (id: string, readingRound: number, updatedAt: string) => void;

type Props = {
  readingId: string;
  title: string;
  round: number;
  disabled?: boolean;
  onSaved: RoundSaved;
};

// On mobile the cover and its badge occupy separate rows of the book grid.
export function CoverRoundButton(props: Props) {
  return (
    <div className="col-start-1 row-start-2 mt-0.5 -mb-2.5 flex justify-center sm:absolute sm:inset-x-0 sm:-bottom-4 sm:my-0">
      <ReadingRoundButton {...props} />
    </div>
  );
}

export default function ReadingRoundButton({ readingId, title, round = 1, disabled, onSaved }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const headingId = useId();
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const next = /^[0-9]+$/.test(draft) ? Number(draft) : NaN;
  const valid = isValidReadingRound(next);
  const label = round > 1 ? `再読・${round}周目` : "1周目";

  function change(value: string) {
    setDraft(value.normalize("NFKC").trim());
    setError("");
  }

  async function save() {
    if (busy || disabled || !valid || next === round) return;
    setBusy(true);
    setError("");
    try {
      const result = await updateReading(readingId, { readingRound: next });
      onSaved(readingId, result.readingRound, result.updatedAt);
      dialog.current?.close();
    } catch (cause) {
      setError(cause instanceof Error && !(cause instanceof TypeError) ? cause.message : "読書回数を保存できませんでした。通信状態を確認してください。");
    } finally {
      setBusy(false);
    }
  }

  const stepClass = "grid size-11 shrink-0 place-items-center rounded-md border border-ink-primary/20 text-ink-primary hover:bg-accent-soft disabled:opacity-30";
  return (
    <>
      <button type="button" disabled={disabled || busy} aria-haspopup="dialog"
        aria-label={`${title}の読書回数を変更（${label}）`} title={`${label}の設定を変更`}
        onClick={() => { change(String(round)); dialog.current?.showModal(); }}
        className="inline-flex min-h-9 shrink-0 items-center rounded disabled:opacity-60">
        <span className={`inline-flex h-6 min-w-16 items-center justify-center gap-1 whitespace-nowrap rounded-md border px-1.5 text-[11px] font-medium tabular-nums shadow-sm ${round > 1
          ? "border-status-success/30 bg-[#e8f3ed] text-status-success"
          : "border-border-subtle bg-white text-ink-muted hover:text-accent"}`}>
          {`${round}周目`}<FiEdit2 aria-hidden />
        </span>
      </button>
      <dialog ref={dialog} aria-labelledby={headingId} onCancel={e => { if (busy) e.preventDefault(); }}
        className="fixed m-auto w-[calc(100%-2rem)] max-w-sm rounded-lg bg-white p-5 text-left text-ink-primary shadow-lg backdrop:bg-black/40">
        <form onSubmit={e => { e.preventDefault(); void save(); }}>
          <h2 id={headingId} className="text-lg font-semibold">何周目ですか？</h2>
          <p className="mt-1 break-words text-sm text-ink-muted">{title}</p>
          <fieldset disabled={busy} className="mt-5 flex min-w-0 items-center justify-center gap-3">
            <button type="button" aria-label="1周減らす" className={stepClass} disabled={!valid || next <= 1}
              onClick={() => change(String(next - 1))}><FiMinus aria-hidden /></button>
            <label className="flex min-w-0 items-center gap-2 whitespace-nowrap text-base">
              <input aria-label="読書回数" inputMode="numeric" value={draft} aria-invalid={!valid}
                onChange={e => change(e.target.value)} onFocus={e => e.target.select()}
                className="h-12 w-20 min-w-0 rounded-md border border-ink-primary/20 text-center text-2xl font-semibold tabular-nums focus:outline-accent" />
              周目
            </label>
            <button type="button" aria-label="1周増やす" className={stepClass} disabled={!valid || next >= MAX_READING_ROUND}
              onClick={() => change(String(next + 1))}><FiPlus aria-hidden /></button>
          </fieldset>
          {(!valid || error) && <p role="alert" className="mt-3 text-sm text-accent">
            {error || `1〜${MAX_READING_ROUND}の整数で入力してください`}
          </p>}
          <div className="mt-6 grid grid-cols-2 gap-2">
            <button type="button" disabled={busy} className="btn-secondary-sm min-h-11" onClick={() => dialog.current?.close()}>キャンセル</button>
            <button type="submit" disabled={busy || disabled || !valid || next === round} className="btn-dark min-h-11 disabled:opacity-50">
              {busy ? "保存中…" : "保存"}
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}
