import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
const mock = vi.hoisted(() => ({ session: vi.fn() }));
vi.mock("next-auth/react", () => ({ useSession: mock.session }));
import ReadingMode from "./ReadingMode";
import ForestMap from "./ForestMap";
import ClassificationForm, { changeClassificationScope } from "./ClassificationForm";
import { readyForPlacement } from "./PlacementReview";
import { placeBooks } from "./place-books";
import type { Classification } from "@/lib/literature-forest/model";

beforeEach(() => mock.session.mockReturnValue({ status: "authenticated", data: { user: { id: "A" } } }));

describe("private forest component boundaries", () => {
  it("remounts both progress/draft and map/filter state when the account changes", () => {
    expect(ReadingMode({ bookId: "book" }).key).toBe("A:book");
    expect(ForestMap({ scope: "world" }).key).toBe("A:world");
    mock.session.mockReturnValue({ status: "authenticated", data: { user: { id: "B" } } });
    expect(ReadingMode({ bookId: "book" }).key).toBe("B:book");
    expect(ForestMap({ scope: "world" }).key).toBe("B:world");
  });
  it("also resets progress when the book changes", () => {
    expect(ReadingMode({ bookId: "other-book" }).key).toBe("A:other-book");
  });
  it("does not mount private content until the session is known or after logout", () => {
    mock.session.mockReturnValue({ status: "loading", data: null });
    expect(renderToStaticMarkup(<ReadingMode bookId="book" />)).toContain("読み込み中");
    mock.session.mockReturnValue({ status: "unauthenticated", data: null });
    expect(renderToStaticMarkup(<ReadingMode bookId="book" />)).toContain('href="/login"');
    expect(renderToStaticMarkup(<ForestMap scope="world" />)).toContain('href="/login"');
  });
});

describe("classification region selection", () => {
  const world: Classification = { literatureScope: "world", countryCode: "FR", prefectureCode: null, era: "1948", mainGenreId: "fiction", subgenreIds: [], customGenreTags: [] };
  it("uses the suggestion only for a new placement, never ahead of a saved value", () => {
    const suggestion = { draft: world, sources: ["作品辞書"], wikidataId: "Q123" };
    const render = (initial: Classification | null) => renderToStaticMarkup(
      <ClassificationForm initial={initial} suggestion={suggestion} onSave={vi.fn()} onCancel={vi.fn()} />,
    );
    const fresh = render(null);
    expect(fresh).toContain("書誌からの候補（未保存）");
    expect(fresh).toContain("www.wikidata.org/wiki/Q123");
    expect(fresh).toContain('value="1948"');
    const saved = render({ ...world, era: "1910" });
    expect(saved).toContain('value="1910"');
    expect(saved).not.toContain("書誌からの候補");
    expect(saved).not.toContain("wikidata.org");
  });
  it("does not offer incomplete suggestions for bulk placement", () => {
    expect(readyForPlacement(world)).toBe(true);
    for (const missing of [{ countryCode: null }, { era: "" }, { mainGenreId: "" }]) {
      expect(readyForPlacement({ ...world, ...missing })).toBe(false);
    }
  });
  it("requires server confirmation of the exact number of saved books", async () => {
    const send = vi.fn()
      .mockResolvedValueOnce(Response.json({ count: 0 }))
      .mockResolvedValueOnce(Response.json({ error: "再読み込み" }, { status: 409 }))
      .mockResolvedValueOnce(Response.json({ count: 1 }, { status: 201 }));
    vi.stubGlobal("fetch", send);
    try {
      const items = [{ readingStatusId: "reading", bookId: "book", classification: world }];
      await expect(placeBooks(items)).rejects.toThrow("保存を確認できません");
      await expect(placeBooks(items)).rejects.toThrow("再読み込み");
      await expect(placeBooks(items)).resolves.toBeUndefined();
      expect(send).toHaveBeenCalledWith("/api/me/literature-forest", expect.objectContaining({
        method: "POST", body: JSON.stringify(items),
      }));
    } finally {
      vi.unstubAllGlobals();
    }
  });
  it("keeps the chosen country/prefecture when the selected scope is clicked again", () => {
    expect(changeClassificationScope(world, "world")).toBe(world);
    const japan: Classification = { ...world, literatureScope: "japan", countryCode: null, prefectureCode: "JP-26" };
    expect(changeClassificationScope(japan, "japan")).toBe(japan);
  });
  it("resets only the region fields when actually changing scope", () => {
    expect(changeClassificationScope(world, "japan")).toEqual({ ...world, literatureScope: "japan", countryCode: null, prefectureCode: null });
  });
});
