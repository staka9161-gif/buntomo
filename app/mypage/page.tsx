"use client";

import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  FiArrowRight, FiBookOpen, FiCheckCircle, FiChevronRight, FiHeart,
  FiMessageCircle, FiSearch, FiSettings, FiUsers,
} from "react-icons/fi";
import { apiUrl } from "@/lib/api";
import BookCard from "@/components/book/BookCard";
import BookCover from "@/components/book/BookCover";
import { useShelf } from "@/components/book/useShelf";
import { recentMonths, selectShelf } from "@/components/book/shelf";
import { ShelfError, ShelfLoading } from "@/components/book/ShelfState";
import ForestSummary from "@/components/forest/ForestSummary";

interface ChatHistoryItem {
  book: {
    id: string;
    title: string;
    author: string;
    coverImageUrl: string | null;
  };
  lastMessageAt: string;
  myMessageCount: number;
  totalMessageCount: number;
}

function formatRelativeTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return "たった今";
  if (minutes < 60) return `${minutes}分前`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}時間前`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}日前`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months}ヶ月前`;
  return `${Math.floor(months / 12)}年前`;
}

type Profile = { name: string | null; image: string | null; handle: string | null };

export default function MyPage() {
  const { data: session, status } = useSession();
  const router = useRouter();
  useEffect(() => {
    if (status === "unauthenticated") router.replace("/login");
  }, [status, router]);

  if (status !== "authenticated" || !session.user?.id || session.user.accountStatus === "suspended") {
    return <ShelfLoading />;
  }
  return <Dashboard key={session.user.id} userId={session.user.id} name={session.user.name} image={session.user.image} />;
}

function Dashboard({ userId, name, image }: { userId: string; name?: string | null; image?: string | null }) {
  const reading = useShelf("reading");
  const completed = useShelf("completed");
  const [chatHistory, setChatHistory] = useState<ChatHistoryItem[]>([]);
  const [friendCount, setFriendCount] = useState<number | null>(null);
  const [pending, setPending] = useState(0);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [missing, setMissing] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [avatarError, setAvatarError] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    async function load<T>(path: string, apply: (data: T) => void) {
      try {
        const response = await fetch(apiUrl("/api/me/" + path), { signal: controller.signal, cache: "no-store" });
        if (!response.ok) throw new Error();
        const data = await response.json();
        if (!controller.signal.aborted) apply(data);
      } catch {
        if (!controller.signal.aborted) setMissing(true);
      }
    }
    void load<{ profile: Profile }>("profile", data => setProfile(data.profile));
    void load<{ friends: unknown[] }>("friends", data => setFriendCount(data.friends.length));
    void load<{ received: unknown[] }>("friends/requests", data => setPending(data.received.length));
    void load<{ chatHistory: ChatHistoryItem[] }>("chat-history", data => setChatHistory(data.chatHistory));
    return () => controller.abort();
  }, [attempt]);

  const avatar = profile?.image || image;
  const displayName = profile?.name || name || "マイページ";
  const recent = selectShelf(completed.books, "", "", "newest").slice(0, 3);
  const months = recentMonths(completed.books, new Date());
  const maxCount = Math.max(1, ...months.map(m => m.count));
  const stats = [
    { href: "/mypage/reading", label: "読みかけ", number: reading.state === "ready" ? reading.books.length : null, icon: FiBookOpen },
    { href: "/mypage/completed", label: "読了", number: completed.state === "ready" ? completed.books.length : null, icon: FiCheckCircle },
    { href: "/mypage/friends", label: "友だち", number: friendCount, icon: FiUsers },
  ];
  const heading = "font-serif text-xl font-semibold tracking-normal";
  const more = "inline-flex min-h-10 items-center gap-1 text-[13px] text-accent hover:underline";
  const cardProps = { onStatusChange: async (id: string, status: string) => {
    const finishing = status === "COMPLETED";
    await (finishing ? reading : completed).changeStatus(id, status);
    (finishing ? completed : reading).reload();
  } };

  return (
    <div className="mx-auto max-w-6xl px-4 py-5 sm:px-5 sm:py-8">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-ink-primary/15 pb-4 sm:pb-6">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <Link href={`/users/${userId}`} className="flex min-w-0 items-center gap-3 hover:text-accent" title="プロフィールを見る">
            {avatar && !avatarError ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={avatar} alt="" onError={() => setAvatarError(true)}
                className="size-11 shrink-0 rounded-full object-cover sm:size-14" />
            ) : (
              <span className="grid size-11 shrink-0 place-items-center rounded-full bg-accent-soft font-serif text-xl text-accent sm:size-14">
                {Array.from(displayName)[0]}
              </span>
            )}
            <div className="min-w-0">
              <h1 className="truncate font-serif text-lg font-semibold tracking-normal sm:text-2xl">{displayName}</h1>
              <p className="truncate text-xs text-ink-muted">{profile?.handle ? "@" + profile.handle : "プロフィールを見る"}</p>
            </div>
          </Link>
          <Link href="/mypage/profile" aria-label="プロフィール編集" title="プロフィール編集"
            className="grid size-10 shrink-0 place-items-center rounded-md text-ink-muted hover:bg-white hover:text-accent">
            <FiSettings aria-hidden className="size-[18px]" />
          </Link>
        </div>
        <Link href="/books/search" className="order-none inline-flex min-h-11 items-center gap-2 rounded-md bg-accent px-3 text-sm font-medium whitespace-nowrap text-white hover:bg-accent-strong sm:order-last sm:px-5">
          <FiSearch aria-hidden />本を探す
        </Link>
        <nav aria-label="読書記録" className="grid w-full grid-cols-3 divide-x divide-ink-primary/15 sm:mr-4 sm:w-auto">
          {stats.map(({ href, label, number, icon: Icon }) => (
            <Link key={href} href={href} className="group relative flex min-h-12 flex-col items-center justify-center gap-1 px-3 md:px-6">
              <span className="text-xl leading-none font-medium tabular-nums group-hover:text-accent">{number ?? "–"}</span>
              <span className="flex items-center gap-1 whitespace-nowrap text-xs text-ink-muted group-hover:text-accent"><Icon aria-hidden />{label}</span>
              {label === "友だち" && pending > 0 && (
                <span className="absolute -top-1 right-1 rounded-full bg-accent px-1.5 text-xs text-white" aria-label={`申請${pending}件`}>{pending}</span>
              )}
            </Link>
          ))}
        </nav>
      </div>
      {missing && (
        <div role="alert" className="mt-3 text-sm text-accent">
          プロフィールや交流情報の一部を読み込めませんでした。
          <button type="button" className="min-h-10 underline" onClick={() => { setMissing(false); setAttempt(a => a + 1); }}>再読み込み</button>
        </div>
      )}

      <div className="mt-5 grid min-w-0 grid-cols-1 gap-y-7 lg:grid-cols-[minmax(0,1fr)_330px] lg:gap-x-10">
        <section className="min-w-0">
          <div className="mb-3 flex items-center justify-between">
            <h2 className={heading}>読みかけの本</h2>
            <Link href="/mypage/reading" className={more}>すべて見る <FiArrowRight aria-hidden /></Link>
          </div>
          {reading.state === "loading" ? <ShelfLoading /> : reading.state === "error" ? <ShelfError retry={reading.reload} /> :
            reading.books.length ? (
              <div className="space-y-4">
                {reading.books.slice(0, 3).map(r => (
                  <BookCard key={r.id} {...r.book} currentPage={r.currentPage} totalPages={r.totalPages ?? 0}
                    readingRound={r.readingRound} onRoundSaved={reading.roundSaved}
                    updatedAt={r.updatedAt} onBookSaved={r.canEditBookInfo ? reading.bookSaved : undefined}
                    status={r.status} readingId={r.id} readingCount={r.readingCount} completedCount={r.completedCount}
                    eventCount={r.eventCount} onUpdatePage={reading.updatePage} onRemoveReading={reading.remove} {...cardProps} />
                ))}
              </div>
            ) : (
              <div className="border-y border-border-subtle py-7 text-center text-sm text-ink-muted">
                <FiBookOpen className="mx-auto mb-3 size-8 text-status-success" aria-hidden />
                <p>読みかけの本はまだありません</p>
                <Link href="/books/search" className={more}>次に読む本を探す <FiArrowRight aria-hidden /></Link>
              </div>
            )}
        </section>

        <aside aria-label="読書と交流" className="min-w-0 lg:col-start-2 lg:row-span-2 lg:row-start-1">
          <section className="pb-5">
            <div className="mb-3 flex min-h-10 items-center justify-between">
              <h2 className={heading}>月ごとの読了数</h2>
              <span className="text-xs text-ink-muted">直近6か月</span>
            </div>
            {completed.state === "ready" ? (
              <div className="grid grid-cols-6 gap-2" role="group" aria-label="月別の読了本">
                {months.map(({ month, label, count }, i) => (
                  <Link key={month} href={`/mypage/completed?month=${month}`}
                    aria-label={`${month.slice(0, 4)}年${label}の読了本 ${count}冊`}
                    className="group flex flex-col items-center justify-end gap-1 text-xs tabular-nums text-ink-muted">
                    <span className="font-medium text-ink-primary">{count}</span>
                    <span className={`w-3/5 max-w-8 rounded-t-sm group-hover:bg-accent ${!count ? "bg-ink-primary/20" : i === 5 ? "bg-accent" : "bg-status-success"}`}
                      style={{ height: count ? Math.max(4, count * 78 / maxCount) : 2 }} />
                    <span className="group-hover:underline">{label}</span>
                  </Link>
                ))}
              </div>
            ) : completed.state === "loading" ? <ShelfLoading /> : <ShelfError retry={completed.reload} />}
          </section>
          {reading.state !== "loading" && completed.state !== "loading" && (
            <ForestSummary refreshKey={[...reading.books, ...completed.books].map(r => `${r.id}:${r.status}:${r.currentPage}:${r.totalPages}`).join(",")} />
          )}
          <div className="divide-y divide-border-subtle border-y border-border-subtle">
            {[{ href: "/mypage/messages", label: "メッセージ", icon: FiMessageCircle },
              { href: "/mypage/interested-events", label: "気になる読書会", icon: FiHeart }].map(({ href, label, icon: Icon }) => (
              <Link key={href} href={href} className="flex min-h-12 items-center gap-3 text-sm hover:text-accent">
                <Icon aria-hidden className="size-4 text-accent" />{label}<FiChevronRight className="ml-auto" aria-hidden />
              </Link>
            ))}
          </div>
          {chatHistory.length > 0 && (
            <section className="mt-6">
              <h2 className={heading}>最近のチャット</h2>
              {chatHistory.slice(0, 5).map(item => (
                <Link key={item.book.id} href={`/books/${item.book.id}/chat`}
                  className="flex items-center gap-3 border-b border-border-subtle py-3 hover:text-accent">
                  <BookCover title={item.book.title} url={item.book.coverImageUrl} className="h-20 w-14" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm">{item.book.title}</p>
                    <p className="truncate text-xs text-ink-muted">{item.book.author}</p>
                  </div>
                  <div className="text-right text-xs text-ink-muted">
                    <p>{formatRelativeTime(item.lastMessageAt)}</p>
                    <p>{item.totalMessageCount}件{item.myMessageCount > 0 && ` (自分${item.myMessageCount}件)`}</p>
                  </div>
                </Link>
              ))}
            </section>
          )}
        </aside>

        <section className="min-w-0">
          <div className="mb-3 flex items-center justify-between">
            <h2 className={heading}>最近読了した本</h2>
            <Link href="/mypage/completed" className={more}>すべて見る <FiArrowRight aria-hidden /></Link>
          </div>
          {completed.state === "ready" && (recent.length ? (
            <div className="space-y-4">
              {recent.map(r => (
                <BookCard key={r.id} {...r.book} status={r.status} totalPages={r.totalPages ?? 0}
                  readingRound={r.readingRound} onRoundSaved={completed.roundSaved}
                  currentPage={r.currentPage} updatedAt={r.updatedAt} onBookSaved={r.canEditBookInfo ? completed.bookSaved : undefined}
                  completedAt={r.completedAt} readingId={r.id} readingCount={r.readingCount} completedCount={r.completedCount}
                  eventCount={r.eventCount} onDelete={completed.deleteCompleted} {...cardProps} />
              ))}
            </div>
          ) : <p className="py-5 text-sm text-ink-muted">読了した本はまだありません</p>)}
        </section>
      </div>
    </div>
  );
}
