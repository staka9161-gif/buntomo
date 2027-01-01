"use client";

import { useCallback, useEffect, useState } from "react";
import type { ReadingSort } from "@/lib/reading-sort";
import { loadShelf, removeCompleted, sortReadings, updateReading, type SavedBookInfo, type ShelfKind, type ShelfReading } from "./shelf";

// All callers mount the shelf inside an account-keyed component.
export function useShelf(kind: ShelfKind) {
  const [books, setBooks] = useState<ShelfReading[]>([]);
  const [sort, setSort] = useState<ReadingSort>("recent");
  const [defaultSort, setDefaultSort] = useState<ReadingSort>("recent");
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [request, setRequest] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    loadShelf(kind, controller.signal).then(({ books, defaultSort }) => {
      if (controller.signal.aborted) return;
      setBooks(books);
      setSort(defaultSort);
      setDefaultSort(defaultSort);
      setState("ready");
    }).catch(() => {
      if (!controller.signal.aborted) setState("error");
    });
    return () => controller.abort();
  }, [kind, request]);

  const reload = useCallback(() => {
    setState("loading");
    setRequest(n => n + 1);
  }, []);

  function remove(id: string) {
    setBooks(current => current.filter(item => item.id !== id));
  }

  function applySort(next: ReadingSort) {
    setSort(next);
    setBooks(current => sortReadings(current, next));
  }

  function roundSaved(id: string, readingRound: number, updatedAt: string) {
    setBooks(current => current.map(item => item.id === id ? { ...item, readingRound, updatedAt } : item));
  }

  function bookSaved({ id, book, updatedAt, totalPages }: SavedBookInfo) {
    setBooks(current => current.map(item => item.id === id && item.book.id === book.id
      ? { ...item, book: { ...item.book, ...book }, updatedAt, totalPages } : item));
  }

  async function updatePage(id: string, currentPage: number, totalPages: number) {
    const result = await updateReading(id, { currentPage, totalPages });
    // Keep the current positions until the next explicit sort or shelf load.
    setBooks(current => current.map(item => item.id !== id ? item : {
      ...item, currentPage: result.currentPage, totalPages: result.totalPages, updatedAt: result.updatedAt,
    }));
  }

  async function changeStatus(id: string, status: string) {
    await updateReading(id, { status });
    remove(id);
  }

  async function updateDate(id: string, completedAt: string) {
    const result = await updateReading(id, { completedAt });
    setBooks(current => current.map(item => item.id !== id ? item : { ...item, completedAt: result.completedAt, updatedAt: result.updatedAt }));
    return true;
  }

  async function deleteCompleted(id: string) {
    await removeCompleted(id);
    remove(id);
  }

  return { books, state, reload, remove, updatePage, changeStatus, updateDate, deleteCompleted,
    sort, applySort, defaultSort, setDefaultSort, roundSaved, bookSaved };
}
