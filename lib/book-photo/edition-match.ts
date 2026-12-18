import type { Candidate } from "./candidates";
import { candidateQuery, sameEdition, searchEditions, selectable, type EditionChoice } from "./registration";

type Hints = Pick<Candidate, "title" | "author" | "volume" | "publisher" | "imprint">;

// Comparison keys only. Keep the original OCR and the catalog's spelling intact.
function key(value: string) {
  return value.normalize("NFKC").toLowerCase()
    .replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 96))
    .replace(/[\s\p{P}=]+/gu, "");
}

function person(value: string) {
  return key(value.replace(/(?:著者|著|作)$/, "")).replace(/[ー−]/g, "");
}

export function authorAffinity(input: string, credit: string) {
  const given = person(input);
  if (!given) return 0;
  // Avoid attributing a translator's name to the primary author.
  const primary = credit.split(/[／/;；、]|(?:著|作)\s+/, 1)[0].trim();
  if (/(?:訳|訳者|翻訳)$/.test(primary)) return 0;
  const actual = person(primary);
  if (given === actual) return 2;
  const surname = (s: string) => person(s.normalize("NFKC").trim().split(/[・.=\s]+/).at(-1) ?? "");
  const family = surname(input);
  if (family.length >= 3 && (family === surname(primary) || actual.endsWith(family))) return 1;
  if (given.length >= 3 && actual.startsWith(given)) return 1;
  return 0;
}

function editionKey(value: string) {
  return key(value).replace(/^第?(\d+)巻$/, "$1");
}

function score(book: Hints, edition: EditionChoice) {
  const title = key(book.title);
  const actual = key(edition.title);
  const volume = editionKey(book.volume);
  const rest = actual.startsWith(title) ? actual.slice(title.length) : "";
  const volumeMatch = volume && (editionKey(rest) === volume || editionKey(edition.volume ?? "") === volume);
  const exact = actual === title || volumeMatch;
  const author = authorAffinity(book.author, edition.author);
  const publisher = book.publisher && key(edition.publisher ?? "") === key(book.publisher);
  const label = book.imprint && key(edition.label ?? "").startsWith(key(book.imprint));
  const related = !!title && (actual.includes(title) || (actual.length >= 3 && title.startsWith(actual)));
  if (!related) return 0;
  return (exact ? 60 : 24) + (volumeMatch ? 35 : 0) +
    author * 12 + (publisher ? 9 : 0) + (label ? 6 : 0) + (selectable(edition) ? 10 : 0);
}

// Sorting and ISBN deduplication are confined to the photo picker.
export function photoMatches(book: Hints, candidates: EditionChoice[]) {
  const ranked = candidates.map(edition => ({ edition, score: score(book, edition) }))
    .filter(match => match.score > 0)
    .sort((a, b) => b.score - a.score);
  const results: EditionChoice[] = [];
  for (const { edition } of ranked) {
    const index = results.findIndex(other => sameEdition(other, edition));
    if (index === -1) results.push(edition);
    else if (!results[index].bookDbId && edition.bookDbId) results[index] = { ...results[index], bookDbId: edition.bookDbId };
  }
  return results;
}

export async function lookupPhoto(book: Candidate, input: string, signal: AbortSignal) {
  const automatic = input.trim() === candidateQuery(book) && !!book.title.trim();
  const hints = automatic ? book : { ...book, title: input.trim(), author: "", volume: "", publisher: "", imprint: "" };
  let exact: EditionChoice[] = [];
  if (hints.author.trim()) {
    exact = await searchEditions(hints.title, false, signal, hints.author.trim());
    const matched = photoMatches(hints, exact);
    if (matched.some(entry => selectable(entry) && key(entry.title) === key(hints.title) &&
      authorAffinity(hints.author, entry.author) === 2 && !hints.volume &&
      (!hints.publisher || key(entry.publisher ?? "") === key(hints.publisher)) &&
      (!hints.imprint || key(entry.label ?? "").startsWith(key(hints.imprint))))) {
      return matched;
    }
  }
  signal.throwIfAborted();
  const broad = await searchEditions(hints.title, false, signal);
  return photoMatches(hints, [...exact, ...broad]);
}
