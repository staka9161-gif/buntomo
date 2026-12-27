import { useState } from "react";
import { FiBookOpen } from "react-icons/fi";

const colors = ["#356859", "#535582", "#98503e", "#276079", "#965070", "#775526"];

export default function BookCover({ title, url, className, hasBadge = false }: {
  title: string; url: string | null; className: string; hasBadge?: boolean;
}) {
  const [failed, setFailed] = useState<string | null>(null);
  const index = Array.from(title).reduce((sum, ch) => sum + ch.charCodeAt(0), 0) % colors.length;
  return (
    <span className={`relative block shrink-0 overflow-hidden rounded-r shadow-cover ${className}`}>
      {url && failed !== url ? (
        // Covers can come from multiple external catalogs.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt={title} loading="lazy" className="size-full object-cover" onError={() => setFailed(url)} />
      ) : (
        <span aria-hidden className="flex size-full flex-col items-center justify-between border-l-4 border-black/15 px-2 py-3 text-white"
          style={{ backgroundColor: colors[index] }}>
          <span className="w-full border-t border-white/60" />
          <span className="line-clamp-3 text-center font-serif text-xs leading-snug break-all">{title}</span>
          <FiBookOpen className={hasBadge ? "size-4 sm:mb-1.5" : "size-4"} />
        </span>
      )}
    </span>
  );
}
