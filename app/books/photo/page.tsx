import type { Metadata } from "next";
import PhotoReader from "@/components/book/photo/PhotoReader";
import works from "@/lib/literature-forest/works.json";

export const metadata: Metadata = {
  title: "写真で追加",
  robots: { index: false, follow: false },
};

// Only punctuation hints from the public bibliography cross the client boundary.
const surnames = Array.from(new Set(works.map(work => work.author.split("・").at(-1) ?? "")
  .filter(name => name.includes("＝"))));

export default function BookPhotoPage() {
  return <PhotoReader surnames={surnames} />;
}
