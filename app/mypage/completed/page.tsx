import { Suspense } from "react";
import PersonalShelf from "@/components/book/PersonalShelf";
import { ShelfLoading } from "@/components/book/ShelfState";

export default function CompletedPage() {
  return (
    <Suspense fallback={<ShelfLoading />}>
      <PersonalShelf kind="completed" />
    </Suspense>
  );
}
