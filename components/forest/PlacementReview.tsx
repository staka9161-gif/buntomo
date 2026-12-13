"use client";

import { useRef, useState } from "react";
import { FiCheck, FiChevronDown, FiChevronUp, FiEdit2 } from "react-icons/fi";
import {
  genres, literaryYear, regionLabel, type Classification, type ForestEntry,
} from "@/lib/literature-forest/model";
import ClassificationForm, { SuggestionSource } from "./ClassificationForm";
import { placeBooks, type Placement } from "./place-books";
import styles from "./forest.module.css";

export function readyForPlacement(value?: Classification): value is Classification {
  return !!value && !!(value.literatureScope === "world" ? value.countryCode : value.prefectureCode)
    && literaryYear(value.era) !== null && !!value.mainGenreId;
}

function Summary({ value }: { value?: Classification }) {
  const year = value && literaryYear(value.era);
  const region = value && (value.countryCode || value.prefectureCode) ? regionLabel(value) : "";
  const genre = genres.find(g => g.id === value?.mainGenreId);
  const tags = value && genre ? [
    ...genre.groups.flatMap(g => g.subgenres).filter(s => value.subgenreIds.includes(s.id)).map(s => s.label),
    ...value.customGenreTags,
  ] : [];
  return (
    <div className="mt-1 flex flex-wrap gap-x-2 text-sm text-[#285d4a]">
      {region || <span className="text-gray-500">地域未設定</span>}
      {year ? <span>{year < 0 ? "紀元前" : ""}{Math.abs(year)}年</span> : <span className="text-gray-500">年代未設定</span>}
      {genre?.label || <span className="text-gray-500">ジャンル未設定</span>}
      {!!tags.length && <span className="w-full break-words text-xs text-gray-600">{tags.join("・")}</span>}
    </div>
  );
}

export default function PlacementReview({ trees, onPlaced }: {
  trees: ForestEntry[];
  onPlaced: (items: Placement[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const [edits, setEdits] = useState(new Map<string, Classification>());
  const [selected, setSelected] = useState(new Set<string>());
  const [editing, setEditing] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const pending = useRef(false);
  const rows = trees.filter(t => !t.classification).map(tree => ({
    tree, value: edits.get(tree.readingStatusId) ?? tree.suggestion?.draft,
  }));
  const ready = rows.filter(row => readyForPlacement(row.value));
  const items = ready.flatMap(({ tree: { bookId, readingStatusId }, value }) =>
    value && selected.has(readingStatusId) ? [{ bookId, readingStatusId, classification: value }] : []);
  const current = trees.find(t => t.readingStatusId === editing);
  const toggle = (id: string, checked: boolean) => {
    const next = new Set(selected);
    if (checked) next.add(id);
    else next.delete(id);
    setSelected(next);
  };
  const save = async () => {
    if (!confirm || !items.length || pending.current) return;
    pending.current = true;
    setSaving(true);
    setError("");
    try {
      await placeBooks(items);
      setSelected(new Set());
      setConfirm(false);
      setOpen(false);
      onPlaced(items);
    } catch (cause) {
      setError(cause instanceof Error && !(cause instanceof TypeError)
        ? cause.message : "通信に失敗しました。再読み込みして保存状況を確認してください。");
    } finally {
      pending.current = false;
      setSaving(false);
    }
  };
  if (!rows.length) return null;
  return (
    <section aria-label="未配置の本の自動分類" className="mb-5 border-y border-[#b5c9bf] bg-[#eff5f0] px-3 sm:px-5">
      <button type="button" aria-expanded={open} disabled={saving || !!current || confirm}
        className="flex w-full items-center justify-between gap-3 py-4 text-left"
        onClick={() => setOpen(!open)}>
        <span>
          <span className="block font-semibold">自動分類の候補を確認</span>
          <span className="mt-1 block text-xs text-[#456453]">配置候補 {ready.length}冊 ・ 入力が必要 {rows.length - ready.length}冊</span>
        </span>
        {open ? <FiChevronUp aria-hidden /> : <FiChevronDown aria-hidden />}
      </button>
      {open && (current ? (
        <div className="mx-auto max-w-2xl pb-5">
          <h2 className="mb-1 break-words font-serif text-lg">{current.title}</h2>
          <p className="mb-4 text-sm">{current.author}</p>
          <ClassificationForm key={editing} initial={edits.get(editing) ?? null}
            suggestion={current.suggestion} submitLabel="候補に反映"
            onCancel={() => setEditing("")}
            onSave={async classification => {
              setEdits(new Map(edits).set(editing, classification));
              if (selected.size < 100) toggle(editing, true);
              setEditing("");
            }} />
        </div>
      ) : (
        <div className="pb-4">
          {confirm ? (
            <h2 className="mb-3 font-semibold">この{items.length}冊を読書マップに配置しますか？</h2>
          ) : (
            <div className="mb-2 flex flex-wrap items-center justify-between gap-x-2 text-sm">
              <button type="button" className="min-h-11 underline" disabled={!ready.length}
                onClick={() => setSelected(selected.size ? new Set() : new Set(ready.slice(0, 100).map(r => r.tree.readingStatusId)))}>
                {selected.size ? "選択を解除" : ready.length > 100 ? "候補を100冊選択" : "配置候補をすべて選択"}
              </button>
              <span role="status">{items.length}冊選択中</span>
            </div>
          )}
          <ul key={confirm ? "confirm" : "choose"} className="max-h-[52dvh] divide-y divide-[#d3dfd6] overflow-y-auto overscroll-contain border-y border-[#b5c9bf] bg-white">
            {(confirm ? ready.filter(r => selected.has(r.tree.readingStatusId))
              : [...ready, ...rows.filter(r => !readyForPlacement(r.value))]).map(({tree, value}) => {
              const id = tree.readingStatusId;
              const complete = readyForPlacement(value);
              return (
                <li key={id} className="flex items-start gap-2 p-3">
                  {!confirm && complete && (
                    <input type="checkbox" className="mt-2 size-5 shrink-0 accent-[#285d4a]"
                      aria-label={tree.title + "を選択"} checked={selected.has(id)}
                      disabled={selected.size >= 100 && !selected.has(id)}
                      onChange={e => toggle(id, e.target.checked)} />
                  )}
                  <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                    <p className="font-serif font-medium">{tree.title}</p>
                    <p className="text-xs text-gray-600">{tree.author}</p>
                    <Summary value={value} />
                    {edits.has(id) ? <span className="text-xs">編集済み・未保存</span>
                      : tree.suggestion && <SuggestionSource suggestion={tree.suggestion} />}
                  </div>
                  {!confirm && <button type="button" aria-label={tree.title + "の候補を編集"}
                    className="inline-flex min-h-11 shrink-0 items-center gap-1 text-sm text-[#285d4a] underline"
                    onClick={() => setEditing(id)}>
                    <FiEdit2 aria-hidden />{complete ? "編集" : "入力"}
                  </button>}
                </li>
              );
            })}
          </ul>
          {error && <p role="alert" className="pt-2 text-sm text-red-700">{error}</p>}
          <div className="mt-3 flex flex-wrap justify-end gap-2">
            {confirm && <button type="button" disabled={saving} className={styles.button}
              onClick={() => { setConfirm(false); setError(""); }}>選び直す</button>}
            <button type="button" disabled={!items.length || saving} className={styles.button + " " + styles.primary}
              onClick={() => confirm ? void save() : setConfirm(true)}>
              <FiCheck aria-hidden />
              {saving ? "保存中..." : confirm ? `${items.length}冊を配置する` : "選択内容を確認"}
            </button>
          </div>
        </div>
      ))}
    </section>
  );
}
