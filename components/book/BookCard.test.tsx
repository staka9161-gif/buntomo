import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import BookCard from "./BookCard";

const props = {
  id: "book", title: "Book", author: "Author", coverImageUrl: null,
  readingId: "reading", currentPage: 100, totalPages: 250, status: "READING",
};

describe("BookCard personal pages", () => {
  it.each(["READING", "COMPLETED"])("only shows the cover edit button for editable %s records", status => {
    const card = { ...props, status, updatedAt: "2026-12-27T10:00:00Z" };
    const html = renderToStaticMarkup(<BookCard {...card} onBookSaved={vi.fn()} />);
    expect(html).toContain("「Book」の書籍情報を編集");
    expect(html.indexOf("「Book」の書籍情報を編集")).toBeGreaterThan(html.indexOf("</a>"));
    expect(html).not.toContain("<input");
    expect(renderToStaticMarkup(<BookCard {...card} />)).not.toContain("書籍情報を編集");
  });

  it.each(["READING", "COMPLETED"])("shows the editable round only on my %s card", status => {
    const personal = { ...props, status, onRoundSaved: vi.fn() };
    expect(renderToStaticMarkup(<BookCard {...personal} />)).toContain("読書回数を変更（1周目）");
    expect(renderToStaticMarkup(<BookCard {...personal} readingRound={3} />)).toContain("再読・3周目");
    expect(renderToStaticMarkup(<BookCard {...props} status={status} readingRound={3} />)).not.toContain("周目");
  });

  it("shows personal progress and both editable page inputs", () => {
    const html = renderToStaticMarkup(<BookCard {...props} onUpdatePage={vi.fn()} />);
    expect(html).toContain("100 / 250");
    expect(html).toContain("40%");
    expect(html).toContain('value="250"');
    expect(html).toContain('aria-label="この読書記録の総ページ数"');
    expect(html).toContain('type="submit"');
    expect(html).toContain('href="/books/book/read"');
    expect(html).toContain("残り150ページ");
  });

  it("unknown personal total remains unset and editable", () => {
    const html = renderToStaticMarkup(<BookCard {...props} totalPages={0} onUpdatePage={vi.fn()} />);
    expect(html).toContain("総ページ数未設定");
    expect(html).toContain('placeholder="未設定"');
    expect(html).not.toContain("100 / 250");
  });

  it("completed records keep the personal total and date controls", () => {
    const html = renderToStaticMarkup(<BookCard {...props} status="COMPLETED" completedAt="2026-09-18" onCompletedAtChange={() => true} />);
    expect(html).toContain("総ページ数: 250");
    expect(html).toContain("読了日を変更");
    expect(html).toContain('href="/books/book/read?settings=1"');
    expect(html).not.toContain('<form');
  });

  it("does not expose editing controls for another user's card", () => {
    const html = renderToStaticMarkup(<BookCard {...props} />);
    expect(html).toContain("40%");
    expect(html).not.toContain('<input');
    expect(html).not.toContain('/books/book/read');
    expect(html).not.toContain("読みかけを解除");
    const completed = renderToStaticMarkup(<BookCard {...props} status="COMPLETED" completedAt="2026-10-10" />);
    expect(completed).not.toContain("/read?settings");
    expect(completed).not.toContain("<button");
  });
});
