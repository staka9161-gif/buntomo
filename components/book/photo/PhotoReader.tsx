"use client";

import Link from "next/link";
import Image from "next/image";
import { useSession } from "next-auth/react";
import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { FiArrowLeft, FiCamera, FiCrop, FiImage, FiLock, FiPlus, FiX } from "react-icons/fi";
import { blankCandidate, similarity } from "@/lib/book-photo/candidates";
import { createScanner, decodePhoto } from "@/lib/book-photo/scanner";
import CandidateEditor from "./CandidateEditor";
import { EditionInfo } from "./EditionPicker";
import { newChoice, readingLabels, registerChoice, selectedBooks, type Choice, type ShelfEntry } from "@/lib/book-photo/registration";
import CropReader from "./CropReader";
import PhotoGuide, { BooksIllustration } from "./PhotoGuide";

type Page = {
  id: number;
  file?: File;
  thumbnail: string;
  note: string;
  books: Choice[];
  extraLines: string[];
};

type Progress = { index: number; total: number; status: string };

function thumbnail(photo: HTMLCanvasElement) {
  const scale = Math.min(1, 480 / Math.max(photo.width, photo.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(photo.width * scale);
  canvas.height = Math.round(photo.height * scale);
  canvas.getContext("2d")!.drawImage(photo, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", .82);
}

export default function PhotoReader({ surnames }: { surnames: string[] }) {
  const { data: session, status } = useSession();
  const userId = session?.user?.id;
  if (status === "loading" && !userId) return <p role="status" className="p-8 text-center">読み込み中…</p>;
  return <PhotoSession key={userId ?? "guest"} surnames={surnames} userId={userId} />;
}

function PhotoSession({ surnames, userId }: { surnames: string[]; userId?: string }) {
  const camera = useRef<HTMLInputElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const task = useRef<AbortController | null>(null);
  const nextId = useRef(0);
  const [pages, setPages] = useState<Page[]>([]);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [cropId, setCropId] = useState<number | null>(null);
  const [notice, setNotice] = useState("");
  const [shelf, setShelf] = useState<ShelfEntry[] | null>(null);
  const [shelfError, setShelfError] = useState("");
  const [retry, setRetry] = useState(0);
  const [saving, setSaving] = useState("");
  const [summary, setSummary] = useState("");
  const confirmation = useRef<HTMLDialogElement>(null);
  const submission = useRef<AbortController | null>(null);
  const active = pages.find(page => page.id === cropId);
  const manual = pages.find(page => !page.file);
  const books = pages.flatMap(page => page.books);
  const selected = selectedBooks(books);
  const locked = !!progress || !!saving;

  useEffect(() => () => {
    task.current?.abort();
    submission.current?.abort();
  }, []);

  useEffect(() => {
    if (!userId) return;
    const controller = new AbortController();
    fetch("/api/me/readings/photo", { cache: "no-store", signal: controller.signal })
      .then(async response => {
        const data = await response.json();
        if (!response.ok || data.userId !== userId || !Array.isArray(data.books)) {
          throw new Error(data.error || "ログイン状態を確認してください。");
        }
        if (!controller.signal.aborted) setShelf(data.books);
      })
      .catch(error => {
        if (!controller.signal.aborted) setShelfError(error instanceof TypeError || error instanceof SyntaxError
          ? "登録状況を確認できませんでした。" : error.message);
      });
    return () => controller.abort();
  }, [userId, retry]);

  async function register() {
    if (submission.current || !userId || !selected.length || locked || !shelf) return;
    const controller = new AbortController();
    submission.current = controller;
    setSummary("");
    confirmation.current?.close();
    let added = 0;
    let skipped = 0;
    let failed = 0;
    const replace = (target: Choice, updated: Choice) => setPages(prev => prev.map(page => ({
      ...page, books: page.books.map(book => book === target ? updated : book),
    })));
    try {
      for (const book of selected) {
        setSaving("登録中　" + (added + skipped + failed + 1) + " / " + selected.length);
        try {
          const saved = await registerChoice(userId, book, controller.signal);
          if (controller.signal.aborted) return;
          if (saved.duplicate) skipped++;
          else added++;
          replace(book, { ...book, saved, selected: false, error: undefined });
          setShelf(prev => [...(prev ?? []), { bookDbId: saved.bookId, isbn: book.edition.isbn, title: book.edition.title }]);
        } catch (error) {
          if (controller.signal.aborted) return;
          failed++;
          replace(book, { ...book, error: error instanceof Error ? error.message : "登録できませんでした。" });
        }
      }
      setSummary(added + "冊を登録しました。" + (skipped ? " 登録済み " + skipped + "冊は変更していません。" : "") +
        (failed ? " " + failed + "冊の登録結果をご確認ください。" : ""));
    } finally {
      submission.current = null;
      if (!controller.signal.aborted) setSaving("");
    }
  }

  function changePage(id: number, change: Partial<Page>) {
    setSummary("");
    setPages(prev => prev.map(page => page.id === id ? { ...page, ...change } : page));
  }

  function addManual() {
    const book = newChoice(blankCandidate());
    const page = { id: nextId.current++, thumbnail: "", note: "", books: [book], extraLines: [] };
    setPages(prev => [...prev, page]);
    setSummary("");
  }

  async function choose(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (task.current || submission.current || !files.length) return;
    const controller = new AbortController();
    task.current = controller;
    const { signal } = controller;
    setNotice("");
    setSummary("");
    let index = 0;
    const report = (status: string) => {
      if (!signal.aborted) setProgress({ index, total: files.length, status });
    };
    const scanner = createScanner(signal, report);
    try {
      for (const file of files) {
        index++;
        report("画像を開いています…");
        const page: Page = { id: nextId.current++, file, thumbnail: "", note: "", books: [], extraLines: [] };
        let canvas: HTMLCanvasElement | undefined;
        try {
          canvas = await decodePhoto(file, signal);
          page.thumbnail = thumbnail(canvas);
          const { books: candidates, partial } = await scanner.scan(canvas, surnames);
          if (signal.aborted) return;
          page.books = candidates.map(newChoice);
          if (!candidates.some(b => b.title)) page.note = "書名を判別できません。範囲指定か手入力をお試しください。";
          else if (partial) page.note = "縦書きの再確認ができませんでした。カナの誤りにご注意ください。";
          else if (Math.max(canvas.width, canvas.height) < 800) page.note = "解像度が低いため、小さい文字をご確認ください。";
        } catch {
          if (signal.aborted) return;
          page.note = canvas ? "自動認識に失敗しました。範囲指定か手入力をお試しください。" :
            "画像を開けません。JPEG・PNGで撮り直すか、手入力してください。";
        } finally {
          if (canvas) canvas.width = canvas.height = 0;
        }
        if (!page.books.length) page.books.push(newChoice(blankCandidate()));
        // Keep the manual group last so it doesn't count towards photo numbers.
        setPages(prev => manual ? [...prev.filter(p => p.file), page, manual] : [...prev, page]);
      }
    } finally {
      scanner.close();
      if (task.current === controller) {
        task.current = null;
        setProgress(null);
      }
    }
  }

  function cancel() {
    task.current?.abort();
    task.current = null;
    setProgress(null);
    setNotice("読み取りを中止しました。");
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-6 sm:py-8">
      <Link href="/books/search" className="inline-flex items-center gap-2 text-sm text-ink-muted hover:underline">
        <FiArrowLeft aria-hidden />本を探す
      </Link>
      <div className="mt-3 flex items-center justify-between">
        <h1 className="text-xl md:text-2xl">写真で追加</h1>
        <PhotoGuide />
      </div>
      {!userId && <p className="mt-3 text-sm text-ink-muted">
        登録する場合は、撮影前に<Link href="/login" className="text-accent underline">ログイン</Link>してください。画面を離れると候補は消えます。
      </p>}
      {shelfError && <div role="alert" className="mt-3 text-sm text-accent">
        {shelfError} <button type="button" className="underline" onClick={() => { setShelfError(""); setRetry(n => n + 1); }}>再試行</button>
      </div>}
      {userId && !shelf && !shelfError && <p role="status" className="mt-3 text-sm">登録済みの本を確認中…</p>}
      <fieldset disabled={!!saving || (!!userId && !shelf)} className="min-w-0">
        <section className="mt-4 border-y border-border-subtle py-5">
          {!pages.length && !progress && (
            <div className="mb-5 flex flex-col items-center gap-4 sm:flex-row sm:justify-center sm:gap-8">
              <BooksIllustration />
              <div className="text-center sm:text-left">
                <h2 className="text-lg">表紙も、並んだ背表紙も</h2>
                <p className="mt-1 text-sm text-ink-muted">書名や著者、出版社の候補を読み取ります。</p>
              </div>
            </div>
          )}
          <input ref={camera} className="hidden" type="file" accept="image/*" capture="environment" aria-label="カメラで撮影" onChange={choose} />
          <input ref={picker} className="hidden" type="file" accept="image/*" multiple aria-label="写真を複数選択" onChange={choose} />
          {progress ? (
            <div className="flex items-center gap-4">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium">写真 {progress.index} / {progress.total}</p>
                <progress aria-label="写真の読み取り中" className="h-2 w-full accent-status-success" />
                <p className="text-sm text-ink-muted" role="status">{progress.status}</p>
              </div>
              <button type="button" className="btn-secondary shrink-0" onClick={cancel}>中止</button>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2 sm:gap-3">
              <button type="button" className="btn-primary flex min-h-12 items-center justify-center gap-2 px-1 tracking-normal" onClick={() => camera.current?.click()}>
                <FiCamera aria-hidden size={18} />カメラで撮影
              </button>
              <button type="button" className="btn-secondary flex min-h-12 items-center justify-center gap-2 px-1 tracking-normal" onClick={() => picker.current?.click()}>
                <FiImage aria-hidden size={18} />写真を選ぶ<span className="hidden sm:inline">（複数可）</span>
              </button>
            </div>
          )}
          <div className="mt-3 text-xs leading-5 text-ink-muted">
            <p className="flex items-start gap-1.5"><FiLock className="mt-1 shrink-0" aria-hidden />複数枚に対応。写真は端末内で処理し、送信しません。</p>
            <p className="pl-[18px]">初回の認識データは約40MBです。</p>
          </div>
        </section>
        {notice && <p className="mt-4 text-sm" role="status">{notice}</p>}
        <div className="mt-5 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-lg">読み取り候補</h2>
          <span className="text-sm text-ink-muted">{books.length}件中 {selected.length}件選択</span>
        </div>
        <p className="mt-1 text-sm text-ink-muted">検索には書名・著者名またはISBNだけを使います。登録済みの本は変更しません。</p>
        {!manual && <button type="button" disabled={locked} onClick={addManual}
          className="mt-2 inline-flex min-h-11 items-center gap-1.5 text-sm text-status-success hover:underline">
          <FiPlus aria-hidden />手入力で候補を追加
        </button>}
        {pages.map((page, i) => (
          <section key={page.id} className="mt-6 space-y-3">
            <div className="flex flex-wrap items-center gap-3">
              {page.thumbnail && <Image unoptimized src={page.thumbnail} width={64} height={80} alt={"写真 " + (i + 1)}
                className="h-20 w-16 rounded bg-black/5 object-contain" />}
              <h3 className="mr-auto text-base">{page.file ? "写真 " + (i + 1) : "手入力"}</h3>
              {page.thumbnail && <button type="button" disabled={locked} onClick={() => setCropId(page.id)}
                className="btn-secondary-sm inline-flex min-h-10 items-center gap-1 disabled:opacity-50">
                <FiCrop aria-hidden />範囲指定
              </button>}
              <button type="button" disabled={locked} aria-label={(page.file ? "写真 " + (i + 1) : "手入力") + " を候補から外す"}
                title="このグループを外す" className="grid size-10 place-items-center disabled:opacity-50"
                onClick={() => setPages(prev => prev.filter(p => p.id !== page.id))}><FiX size={18} /></button>
            </div>
            {page.note && <p role="alert" className="text-sm text-accent">{page.note}</p>}
            <fieldset className="min-w-0 space-y-3" disabled={locked}>
              {page.books.map((book, j) => (
                <CandidateEditor key={j} book={book} index={j} warning={similarity(book, books)} extraLines={page.extraLines}
                  selected={selected} shelf={shelf ?? []}
                  onChange={updated => changePage(page.id, { books: page.books.map((b, k) => k === j ? updated : b) })} />
              ))}
              <button type="button" className="inline-flex min-h-11 items-center gap-1.5 text-sm text-status-success hover:underline"
                onClick={() => changePage(page.id, { books: [...page.books, newChoice(blankCandidate())] })}>
                <FiPlus aria-hidden />{page.file ? "この写真に候補を手入力で追加" : "手入力で候補を追加"}
              </button>
            </fieldset>
          </section>
        ))}
      </fieldset>
      {books.length > 0 && (
        <div className="sticky bottom-0 z-10 mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle bg-bg-elevated px-3 py-3 shadow-card">
          <div className="min-w-0 flex-1 text-sm">
            <p role="status">{saving || summary || (selected.length + "冊選択中")}</p>
            {summary && <Link href="/mypage" className="text-status-success underline">マイページを見る</Link>}
          </div>
          {userId ? (
            <button type="button" disabled={locked || !selected.length || !shelf} onClick={() => confirmation.current?.showModal()}
              className="btn-primary min-h-11 px-3 disabled:opacity-50">選択した本を確認</button>
          ) : <span className="text-sm text-ink-muted">登録にはログインが必要です</span>}
        </div>
      )}
      <dialog ref={confirmation} aria-labelledby="confirm-photo" className="m-auto max-h-[85dvh] w-[calc(100%-2rem)] max-w-lg rounded-lg bg-bg-elevated p-5 text-ink-primary backdrop:bg-black/50">
        <h2 id="confirm-photo" className="text-lg">登録する本の確認</h2>
        <ul className="my-4 divide-y divide-border-subtle">
          {selected.map((book, i) => (
            <li key={i} className="flex items-center gap-2 py-3">
              <EditionInfo edition={book.edition} />
              <span className="text-sm font-medium text-status-success">{readingLabels[book.status]}</span>
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" className="btn-secondary px-3" onClick={() => confirmation.current?.close()}>戻る</button>
          <button type="button" className="btn-primary px-4" disabled={locked || !selected.length} onClick={register}>{selected.length}冊を登録する</button>
        </div>
      </dialog>
      {active?.file && <CropReader file={active.file} onClose={() => setCropId(null)} onRead={lines => {
        changePage(active.id, { extraLines: Array.from(new Set([...lines, ...active.extraLines])), note: "再読取した文字の入力先を選んでください。" });
        setCropId(null);
      }} />}
    </div>
  );
}
