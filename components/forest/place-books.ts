import { apiUrl } from "@/lib/api";
import type { Classification } from "@/lib/literature-forest/model";

export type Placement = {
  bookId: string;
  readingStatusId: string;
  classification: Classification;
};

export async function placeBooks(items: Placement[]) {
  const response = await fetch(apiUrl("/api/me/literature-forest"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(items),
  });
  const body = await response.json().catch(() => null);
  if (!response.ok || body?.count !== items.length)
    throw new Error(body?.error || "保存を確認できません。再読み込みしてください。");
}
