export const readingSortLabels = {
  recent: "更新が新しい順",
  progress: "進捗率が高い順",
  remaining: "残りページが少ない順",
  title: "タイトル順",
} as const;

export type ReadingSort = keyof typeof readingSortLabels;

export function isReadingSort(value: unknown): value is ReadingSort {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(readingSortLabels, value);
}
