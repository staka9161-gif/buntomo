import { auth } from "@/lib/auth";
import { requireActiveUser } from "@/lib/active-user";
import { listForest, placeUnclassified } from "@/lib/literature-forest/server";
import { forestFailure, forestJson } from "@/lib/literature-forest/http";

export async function GET(request: Request) {
  const session = await auth();
  if (!session?.user?.id)
    return forestJson({ error: "ログインが必要です" }, 401);
  try {
    const suggest = new URL(request.url).searchParams.get("suggestions") === "1";
    return forestJson({ trees: await listForest(session.user.id, suggest) });
  } catch (error) {
    return forestFailure(error);
  }
}

export async function POST(request: Request) {
  const user = await requireActiveUser();
  if (!user.ok) return forestJson({ error: user.error }, user.status);
  try {
    const items = await request.json().catch(() => null);
    return forestJson({ count: await placeUnclassified(user.userId, items) }, 201);
  } catch (error) {
    return forestFailure(error);
  }
}
