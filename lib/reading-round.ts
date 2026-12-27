export const MAX_READING_ROUND = 999;

export function isValidReadingRound(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= MAX_READING_ROUND;
}
