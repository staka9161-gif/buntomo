import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PATCH } from "./route";

const mocks = vi.hoisted(() => ({ auth: vi.fn(), active: vi.fn(), update: vi.fn() }));
vi.mock("@/lib/auth", () => ({ auth: mocks.auth }));
vi.mock("@/lib/active-user", () => ({ requireActiveUser: mocks.active }));
vi.mock("@/lib/db", () => ({ prisma: { user: { update: mocks.update } } }));

function patch(defaultReadingSort: unknown) {
  return PATCH(new NextRequest("http://localhost/api/me/profile", {
    method: "PATCH", body: JSON.stringify({ userId: "other", defaultReadingSort }),
  }));
}

describe("reading order preference", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.auth.mockResolvedValue({ user: { id: "self" } });
    mocks.active.mockResolvedValue({ ok: true, userId: "self" });
  });

  it.each(["recent", "progress", "remaining", "title"])("saves %s for the signed-in user only", async defaultReadingSort => {
    mocks.update.mockResolvedValue({ defaultReadingSort });
    const response = await patch(defaultReadingSort);
    expect(response.status).toBe(200);
    expect((await response.json()).profile.defaultReadingSort).toBe(defaultReadingSort);
    expect(mocks.update).toHaveBeenCalledWith({
      where: { id: "self" }, data: { defaultReadingSort }, select: expect.objectContaining({ defaultReadingSort: true }),
    });
  });

  it.each(["newest", "toString", "", null, 1])("rejects %s", async value => {
    expect((await patch(value)).status).toBe(400);
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it("rejects suspended and logged-out users", async () => {
    mocks.active.mockResolvedValue({ ok: false, error: "suspended", status: 403 });
    expect((await patch("title")).status).toBe(403);
    mocks.auth.mockResolvedValue(null);
    expect((await patch("title")).status).toBe(401);
    expect(mocks.update).not.toHaveBeenCalled();
  });
});
