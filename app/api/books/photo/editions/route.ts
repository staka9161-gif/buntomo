import { prisma } from "@/lib/db";
import { normalizeLookupIsbn } from "@/lib/isbn";
import { normalizeText, removeSymbols } from "@/lib/normalize";
import type { EditionChoice } from "@/lib/book-photo/registration";

type Item = {
  title?: string; author?: string; isbn?: string; publisherName?: string; seriesName?: string;
  salesDate?: string; itemPages?: string; largeImageUrl?: string; itemCaption?: string;
};

async function byTitle(title: string, signal: AbortSignal): Promise<EditionChoice[]> {
  const applicationId = process.env.RAKUTEN_APPLICATION_ID;
  const accessKey = process.env.RAKUTEN_ACCESS_KEY;
  if (!applicationId || !accessKey) throw new Error("Unavailable catalog");
  // A book already on the reader's shelf can be out of print.
  const url = new URL("https://openapi.rakuten.co.jp/services/api/BooksBook/Search/20170404");
  url.search = new URLSearchParams({
    applicationId, accessKey, title, outOfStockFlag: "1", hits: "30", sort: "standard",
  }).toString();
  const referer = process.env.RAKUTEN_REFERER || "https://buntomo.bunkare.jp/";
  const response = await fetch(url, {
    headers: { Referer: referer, Origin: new URL(referer).origin },
    signal: AbortSignal.any([signal, AbortSignal.timeout(6500)]),
    cache: "no-store", redirect: "error",
  });
  if (!response.ok) throw new Error("Unavailable catalog");
  const { Items }: { Items: { Item: Item }[] } = await response.json();
  return Items.flatMap(({ Item: item }) => {
    const isbn = normalizeLookupIsbn(item?.isbn);
    if (!isbn || !item.title?.trim()) return [];
    return [{
      title: item.title, author: item.author ?? "", publisher: item.publisherName ?? null,
      label: item.seriesName || null, isbn, bookDbId: null, publishedDate: item.salesDate || null,
      totalPages: Number.parseInt(item.itemPages ?? "", 10) || 0,
      coverImageUrl: item.largeImageUrl || null, description: item.itemCaption || null,
    }];
  });
}

// Do not call metaSearch: its cache, learning signals and background upserts belong
// to the normal search page. Photo lookups must not write even on an empty shelf.
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const title = normalizeText(params.get("title") ?? "");
  const author = normalizeText(params.get("author") ?? "");
  if (!title || title.length > 250 || author.length > 250) {
    return Response.json({ error: "書名・著者名を確認してください。" }, { status: 400 });
  }
  const normalized = removeSymbols(title).toLowerCase();
  const local = await prisma.book.findMany({
    where: {
      OR: [
        { title: { contains: title } },
        ...(normalized ? [{ titleNormalized: { contains: normalized } }] : []),
      ],
      ...(author ? { author: { contains: author } } : {}),
    },
    select: {
      id: true, title: true, author: true, isbn: true, publisher: true, publishedDate: true,
      totalPages: true, coverImageUrl: true, description: true, label: true, volume: true,
    },
    take: 60, orderBy: { title: "asc" },
  });
  const books: EditionChoice[] = local.map(({ id, ...entry }) => ({ ...entry, bookDbId: id }));
  let unavailable = false;
  if (!author) {
    try {
      books.push(...await byTitle(title, request.signal));
    } catch {
      unavailable = true;
    }
  }
  return Response.json({ books, unavailable }, { headers: { "Cache-Control": "private, no-store" } });
}
