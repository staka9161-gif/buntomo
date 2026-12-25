import { normalizeLookupIsbn } from "./isbn";

// Book JAN uses the first EAN-13. The second (192...) encodes category and price.
export function bookBarcodes(values: string[]): string[] {
  const codes = new Set<string>();
  for (const value of values) {
    if (!/^97[89]\d{10}$/.test(value) || value.startsWith("9790")) continue;
    const isbn = normalizeLookupIsbn(value);
    if (isbn) codes.add(isbn);
  }
  return [...codes];
}

export function printedIsbns(text: string): string[] {
  const codes = new Set<string>();
  const lines = text.normalize("NFKC").toUpperCase()
    .replace(/[‐‑‒–—―−ー]/g, "-")
    .replace(/[I1L]S[B8]N(?:[ -]1[03](?=[ :]))? *:? */g, "\nISBN:")
    .split(/[\r\n]+/);
  for (const line of lines) {
    // Never rescue an invalid EAN by treating a substring as an ISBN-10.
    for (const match of line.matchAll(/\d(?:[ \t-]*[\dX])+/g)) {
      const raw = match[0];
      const digits = raw.replace(/[ \t-]/g, "");
      if (digits.length === 13) {
        for (const code of bookBarcodes([digits])) codes.add(code);
      } else if (digits.length === 10 && digits !== "0000000000" &&
          (line.startsWith("ISBN:") || line.trim() === raw)) {
        const isbn = normalizeLookupIsbn(digits);
        if (isbn) codes.add(isbn);
      }
    }
  }
  return [...codes];
}
