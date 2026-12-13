"use client";

import { useSyncExternalStore } from "react";
import { usePathname, useRouter } from "next/navigation";
import { FiArrowLeft, FiArrowRight } from "react-icons/fi";
import { historySnapshot, subscribeHistory } from "@/lib/browser-history";

export { historyAvailability } from "@/lib/browser-history";

function getSnapshot() {
  return historySnapshot(window);
}

function getServerSnapshot() {
  return 0;
}

function subscribe(onChange: () => void) {
  return subscribeHistory(window, onChange);
}

export default function HistoryNavigation() {
  // Also refresh availability on client route changes in History-only browsers.
  usePathname();
  const router = useRouter();
  const available = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const buttonClass =
    "inline-flex h-10 w-9 shrink-0 items-center justify-center rounded-md text-ink-primary hover:bg-accent-soft focus-visible:outline-2 disabled:cursor-default disabled:opacity-30 disabled:hover:bg-transparent";

  return (
    <nav
      aria-label="ページの履歴"
      className="-ml-2 flex items-center border-r border-border-subtle pr-1"
    >
      <button
        type="button"
        aria-label="戻る"
        title="前のページに戻る"
        disabled={!(available & 1)}
        className={buttonClass}
        onClick={() => router.back()}
      >
        <FiArrowLeft aria-hidden className="h-4 w-4" />
      </button>
      <button
        type="button"
        aria-label="進む"
        title="次のページへ進む"
        disabled={!(available & 2)}
        className={buttonClass}
        onClick={() => router.forward()}
      >
        <FiArrowRight aria-hidden className="h-4 w-4" />
      </button>
    </nav>
  );
}
