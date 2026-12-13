"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { FiGlobe, FiMap } from "react-icons/fi";
import { apiUrl } from "@/lib/api";
import TreeIllustration from "./TreeIllustration";
import { effectiveReadPages, type ForestEntry } from "@/lib/literature-forest/model";
import styles from "./forest.module.css";

export default function ForestSummary({ refreshKey }: { refreshKey: string }) {
  const [trees, setTrees] = useState<ForestEntry[] | null>(null);
  const unplaced = trees?.filter(t => !t.classification).length;
  const preview = trees?.filter(t => t.classification).slice(0, 6);
  useEffect(() => {
    const controller = new AbortController();
    fetch(apiUrl("/api/me/literature-forest"), {
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (r) => {
        if (!r.ok) throw new Error();
        return r.json();
      })
      .then((data: { trees: ForestEntry[] }) => {
        if (!controller.signal.aborted && Array.isArray(data.trees)) setTrees(data.trees);
      })
      .catch(() => {
        if (!controller.signal.aborted) setTrees(null);
      });
    return () => controller.abort();
  }, [refreshKey]);
  return (
    <section
      aria-label="読書マップ"
      className={`${styles.surface} border-t border-[var(--color-border-subtle)] py-4`}
    >
      {!!preview?.length && (
        <div className="mb-3 flex h-24 items-end justify-center rounded-md bg-[#e7f1ea] px-2">
          {preview.map(tree => (
            <Link key={tree.readingStatusId} href={`/books/${tree.bookId}/read${tree.status === "COMPLETED" ? "?settings=1" : ""}`}
              aria-label={`${tree.title}の木を見る`} title={tree.title}
              className="h-full min-w-0 flex-1 max-w-20 origin-bottom transition-transform motion-safe:hover:scale-110">
              <TreeIllustration pages={effectiveReadPages(tree)} classification={tree.classification} />
            </Link>
          ))}
        </div>
      )}
      <div className={styles.summaryLinks}>
        <Link
          href="/mypage/forest/world"
          className={`${styles.button} ${styles.summaryLink}`}
        >
          <FiGlobe aria-hidden />
          世界の読書マップ
        </Link>
        <Link
          href="/mypage/forest/japan"
          className={`${styles.button} ${styles.summaryLink}`}
        >
          <FiMap aria-hidden />
          日本の読書マップ
        </Link>
      </div>
      {(unplaced === undefined || unplaced > 0) && (
        <Link
          href="/mypage/forest/unplaced"
          className="mt-3 inline-block py-1 text-sm underline"
        >
          地域未設定の本{unplaced !== undefined && `（${unplaced}冊）`}
        </Link>
      )}
    </section>
  );
}
