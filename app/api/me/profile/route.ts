import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { parseVisibility } from "@/lib/visibility";
import { normalizeHandle, isValidHandle } from "@/lib/handle";
import { requireActiveUser } from "@/lib/active-user";
import { isReadingSort } from "@/lib/reading-sort";

const PROFILE_SELECT = {
  email: true,
  handle: true,
  name: true,
  image: true,
  bio: true,
  linkX: true,
  linkInstagram: true,
  linkWebsite: true,
  linkWebsiteLabel: true,
  area: true,
  customLinks: true,
  visibility: true,
  defaultReviewVisibility: true,
  defaultReadingSort: true,
} as const;

const ALLOWED_REVIEW_VISIBILITIES = new Set(["public", "friends", "private"]);

export async function GET() {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "ログインが必要です" }, { status: 401 });
    }

    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: PROFILE_SELECT,
    });

    if (!user) {
      return NextResponse.json({ error: "ユーザーが見つかりません" }, { status: 404 });
    }

    let customLinks: unknown[] = [];
    if (user.customLinks) {
      try { customLinks = JSON.parse(user.customLinks); } catch { /* corrupted data */ }
    }

    return NextResponse.json({
      profile: {
        ...user,
        customLinks,
        visibility: parseVisibility(user.visibility),
      },
    });
  } catch (e) {
    console.error("Profile GET error:", e);
    return NextResponse.json({ error: "サーバーエラーが発生しました" }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "ログインが必要です" }, { status: 401 });
    }

    const activeUser = await requireActiveUser();
    if (!activeUser.ok) {
      return NextResponse.json({ error: activeUser.error }, { status: activeUser.status });
    }
    const myId = activeUser.userId;

    const body = await request.json();
    const updateData: Record<string, unknown> = {};

    if (body.name !== undefined) {
      const name = body.name?.trim();
      if (!name) {
        return NextResponse.json({ error: "名前は必須です" }, { status: 400 });
      }
      if (name.length > 20) {
        return NextResponse.json({ error: "名前は20文字以内にしてください" }, { status: 400 });
      }
      updateData.name = name;
    }

    if (body.bio !== undefined) {
      if (body.bio && body.bio.trim().length > 40) {
        return NextResponse.json({ error: "一言は40文字以内にしてください" }, { status: 400 });
      }
      updateData.bio = body.bio?.trim() || null;
    }

    if (body.linkX !== undefined) {
      updateData.linkX = body.linkX?.trim() || null;
    }
    if (body.linkInstagram !== undefined) {
      updateData.linkInstagram = body.linkInstagram?.trim() || null;
    }
    if (body.linkWebsite !== undefined) {
      updateData.linkWebsite = body.linkWebsite?.trim() || null;
    }
    if (body.linkWebsiteLabel !== undefined) {
      const label = body.linkWebsiteLabel?.trim() || null;
      if (label && label.length > 20) {
        return NextResponse.json({ error: "Webサイトのラベルは20文字以内にしてください" }, { status: 400 });
      }
      updateData.linkWebsiteLabel = label;
    }

    if (body.area !== undefined) {
      if (body.area && body.area.trim().length > 15) {
        return NextResponse.json({ error: "エリアは15文字以内にしてください" }, { status: 400 });
      }
      updateData.area = body.area?.trim() || null;
    }

    if (body.handle !== undefined) {
      const handle = normalizeHandle(body.handle);
      if (!isValidHandle(handle)) {
        return NextResponse.json({ error: "IDの形式が正しくありません（半角英数字と_、3〜20文字）" }, { status: 400 });
      }
      const dup = await prisma.user.findUnique({ where: { handle } });
      if (dup && dup.id !== myId) {
        return NextResponse.json({ error: "このIDは既に使われています" }, { status: 400 });
      }
      updateData.handle = handle;
    }

    if (body.visibility !== undefined) {
      updateData.visibility = JSON.stringify(body.visibility);
    }

    if (body.defaultReviewVisibility !== undefined) {
      if (
        typeof body.defaultReviewVisibility !== "string" ||
        !ALLOWED_REVIEW_VISIBILITIES.has(body.defaultReviewVisibility)
      ) {
        return NextResponse.json({ error: "読了メモ・感想の初期公開範囲が正しくありません" }, { status: 400 });
      }
      updateData.defaultReviewVisibility = body.defaultReviewVisibility;
    }

    if (body.defaultReadingSort !== undefined) {
      if (!isReadingSort(body.defaultReadingSort)) {
        return NextResponse.json({ error: "読みかけの本の並び順が正しくありません" }, { status: 400 });
      }
      updateData.defaultReadingSort = body.defaultReadingSort;
    }

    if (body.customLinks !== undefined) {
      if (!Array.isArray(body.customLinks) || body.customLinks.length > 3) {
        return NextResponse.json({ error: "追加リンクは3つまでです" }, { status: 400 });
      }
      for (const link of body.customLinks) {
        if (!link.label?.trim() || !link.url?.trim()) {
          return NextResponse.json({ error: "リンクにはラベルとURLが必要です" }, { status: 400 });
        }
      }
      updateData.customLinks = JSON.stringify(
        body.customLinks.map((l: { label: string; url: string }) => ({
          label: l.label.trim(),
          url: l.url.trim(),
        }))
      );
    }

    const user = await prisma.user.update({
      where: { id: myId },
      data: updateData,
      select: PROFILE_SELECT,
    });

    let customLinks: unknown[] = [];
    if (user.customLinks) {
      try { customLinks = JSON.parse(user.customLinks); } catch { /* corrupted data */ }
    }

    return NextResponse.json({
      profile: {
        ...user,
        customLinks,
        visibility: parseVisibility(user.visibility),
      },
    });
  } catch (e) {
    console.error("Profile PATCH error:", e);
    return NextResponse.json({ error: "サーバーエラーが発生しました" }, { status: 500 });
  }
}
