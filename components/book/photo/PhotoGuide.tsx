import { useEffect, useRef, useState } from "react";
import { FiArrowRight, FiCamera, FiCheck, FiHelpCircle, FiImage, FiPlus, FiX } from "react-icons/fi";

const key = "book-photo:guide-seen:v1";
const steps = [
  {
    title: "文字を大きく、正面から",
    body: "表紙は1冊ずつ、背表紙は数冊ずつ。反射を避け、下の文庫名まで入れてください。解像度が低いと小さいカナを誤読しやすくなります。",
  },
  {
    title: "撮影するか、写真を選ぶ",
    body: "「カメラで撮影」でカメラの使用を許可し、「撮影して読み取る」を押します。「写真を選ぶ」では複数選べます。写真は端末内で処理し、送信しません。初回は約40MBのダウンロードがあります。",
  },
  {
    title: "一冊ずつ照らし合わせる",
    body: "誤字や著者と訳者の取り違えを直し、書名かISBNで書誌を検索します。巻・版を照合し、読みかけか読了を選び、最後にチェックした本だけを登録します。",
  },
];

export function BooksIllustration() {
  return (
    <div aria-hidden className="relative flex h-27 w-40 shrink-0 items-end justify-center gap-1 pb-3">
      {["top-0 left-0 border-l-2 border-t-2", "right-0 top-0 border-r-2 border-t-2",
        "bottom-0 left-0 border-b-2 border-l-2", "right-0 bottom-0 border-b-2 border-r-2"].map(c =>
        <span key={c} className={"absolute size-4 border-status-success " + c} />)}
      <div className="relative mr-2 h-20 w-15 rounded-[3px] border-l-4 border-[#9f4639] bg-[#c4664d] shadow-sm">
        <span className="absolute inset-1.5 border border-[#f9ddbd]/70" />
        <span className="absolute inset-x-4 top-5 h-1.5 border-y border-[#f9ddbd]" />
        <span className="absolute inset-x-5 bottom-4 h-2.5 rotate-45 bg-[#f9ddbd]" />
      </div>
      {["h-[74px] bg-[#274566]", "h-[82px] bg-[#448270]", "h-[70px] bg-[#d19648]"].map(c =>
        <div key={c} className={"flex w-4 flex-col items-center rounded-[2px] py-2 shadow-sm " + c}>
          <span className="h-1 w-3 border-y border-white/80" />
          <span className="mt-1.5 h-6 border-l-2 border-white/75" />
          <span className="mt-auto size-1.5 rounded-sm bg-white/85" />
        </div>)}
      <span className="absolute inset-x-1 top-1/2 border-t-2 border-emerald-300 shadow-[0_0_4px_#81ebbe]" />
    </div>
  );
}

function Illustration({ step }: { step: number }) {
  if (step === 0) return <BooksIllustration />;
  if (step === 1) {
    return (
      <div aria-hidden className="flex items-center gap-4 text-status-success">
        <FiCamera size={44} />
        <FiPlus size={20} />
        <div className="relative mr-2">
          <FiImage size={44} className="rotate-12 text-ink-muted" />
          <FiImage size={44} className="absolute top-1 -left-2 -rotate-6 bg-[#edf2eb]" />
        </div>
      </div>
    );
  }
  return (
    <div aria-hidden className="flex items-center gap-3 text-sm">
      <span className="text-ink-muted line-through">吾輩は描である</span><FiArrowRight />
      <span className="inline-flex items-center gap-1 font-medium text-status-success"><FiCheck />吾輩は猫である</span>
    </div>
  );
}

export default function PhotoGuide() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [step, setStep] = useState(0);
  useEffect(() => {
    try {
      if (localStorage.getItem(key)) return;
    } catch { /* Storage is optional. */ }
    dialog.current?.showModal();
  }, []);

  function dismiss() {
    dialog.current?.close();
    try {
      localStorage.setItem(key, "1");
    } catch { /* Nothing else is persisted. */ }
  }

  return (
    <>
      <button type="button" onClick={() => { setStep(0); dialog.current?.showModal(); }}
        className="inline-flex min-h-11 items-center gap-1.5 text-sm text-status-success hover:underline">
        <FiHelpCircle aria-hidden />使い方
      </button>
      <dialog ref={dialog} aria-labelledby="guide-heading" onCancel={dismiss}
        className="m-auto w-[calc(100%-2rem)] max-w-md rounded-lg bg-bg-elevated p-5 text-ink-primary shadow-xl backdrop:bg-black/40 sm:p-6">
        <div className="mb-3 flex items-center justify-between">
          <span className="text-sm font-medium">写真で追加　{step + 1} / 3</span>
          <button type="button" className="inline-flex min-h-10 items-center gap-1 text-sm text-ink-muted" onClick={dismiss}>
            {step < 2 ? "スキップ" : "閉じる"}<FiX aria-hidden size={17} />
          </button>
        </div>
        <div className="flex h-36 items-center justify-center rounded-md bg-[#edf2eb]">
          <Illustration step={step} />
        </div>
        <div className="mt-5 min-h-36" aria-live="polite">
          <h2 className="text-lg" id="guide-heading">{steps[step].title}</h2>
          <p className="mt-2 text-sm leading-6 text-ink-muted">{steps[step].body}</p>
        </div>
        <div className="mt-4 flex items-center justify-between">
          <div className="flex gap-1.5" aria-hidden>
            {steps.map((s, i) => <span key={s.title} className={"h-1 w-5 rounded " + (i === step ? "bg-accent" : "bg-border-subtle")} />)}
          </div>
          <div className="flex items-center gap-4">
            {step > 0 && <button type="button" onClick={() => setStep(step - 1)} className="min-h-11 text-sm">前へ</button>}
            <button type="button" className="btn-primary min-h-11" onClick={() => step === 2 ? dismiss() : setStep(step + 1)}>
              {step === 2 ? "はじめる" : "次へ"}
            </button>
          </div>
        </div>
      </dialog>
    </>
  );
}
