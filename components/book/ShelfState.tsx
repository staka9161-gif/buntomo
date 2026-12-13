export function ShelfLoading() {
  return <p role="status" className="py-16 text-center text-sm text-ink-muted">本棚を読み込み中…</p>;
}

export function ShelfError({ retry }: { retry: () => void }) {
  return (
    <div role="alert" className="flex flex-wrap items-center justify-center gap-3 py-6 text-sm">
      本棚を読み込めませんでした。
      <button type="button" onClick={retry} className="btn-secondary-sm min-h-10">再読み込み</button>
    </div>
  );
}
