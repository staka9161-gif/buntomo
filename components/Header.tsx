"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { useSession, signOut } from "next-auth/react";
import {
  FiAward, FiBell, FiBookOpen, FiCalendar, FiCheckCircle, FiChevronDown,
  FiGlobe, FiHome, FiLogOut, FiMenu, FiMessageCircle, FiSearch,
  FiSettings, FiUsers, FiX,
} from "react-icons/fi";
import { apiUrl } from "@/lib/api";
import HistoryNavigation from "./HistoryNavigation";

const primary = [
  { href: "/mypage", label: "マイページ", icon: FiHome },
  { href: "/books/search", label: "本を探す", icon: FiSearch },
  { href: "/mypage/forest/world", label: "読書マップ", icon: FiGlobe },
  { href: "/events", label: "読書会", icon: FiCalendar },
];
const library = [
  { href: "/mypage/reading", label: "読みかけの本", icon: FiBookOpen },
  { href: "/mypage/completed", label: "読了した本", icon: FiCheckCircle },
  { href: "/mypage/friends", label: "友だち", icon: FiUsers },
  { href: "/mypage/messages", label: "メッセージ", icon: FiMessageCircle },
  { href: "/mypage/profile", label: "プロフィール編集", icon: FiSettings },
];
const rankings = [
  { href: "/rankings/reading", label: "読まれてる本トップ10", icon: FiAward },
  { href: "/rankings/completed", label: "読了者が多い本トップ10", icon: FiAward },
];
const extra = [primary[2], { href: "/updates", label: "お知らせ", icon: FiBell }];
const trigger = "inline-flex h-11 items-center justify-center gap-1 rounded-md hover:bg-accent-soft";
const panel = "absolute top-full z-50 mt-1 max-h-[calc(100dvh-5rem)] overflow-auto rounded-lg border border-border-subtle bg-white p-2 shadow-lg";

function MemberMenu({ userId }: { userId: string }) {
  const pathname = usePathname();
  const [notifTotal, setNotifTotal] = useState(0);
  const [open, setOpen] = useState<"ranking" | "menu" | null>(null);
  const rankingButton = useRef<HTMLButtonElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  const container = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    const fetchCounts = () => {
      fetch(apiUrl("/api/me/notifications/counts"), { signal: controller.signal })
        .then((r) => r.ok ? r.json() : null)
        .then((data) => { if (data) setNotifTotal(data.total ?? 0); })
        .catch(() => {});
    };
    fetchCounts();
    const interval = setInterval(fetchCounts, 60000);
    window.addEventListener("notifications-seen", fetchCounts);
    return () => {
      controller.abort();
      clearInterval(interval);
      window.removeEventListener("notifications-seen", fetchCounts);
    };
  }, [userId]);

  useEffect(() => {
    if (!open) return;
    const outside = (event: Event) => {
      if (!container.current?.contains(event.target as Node)) setOpen(null);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      (open === "menu" ? menuButton : rankingButton).current?.focus();
      setOpen(null);
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  const links = (items: typeof primary) => items.map(({ href, label, icon: Icon }) => (
    <Link key={href} href={href} onClick={() => setOpen(null)}
      aria-current={pathname === href ? "page" : undefined}
      className="flex min-h-11 items-center gap-3 rounded px-3 hover:bg-accent-soft aria-[current=page]:text-accent">
      <Icon aria-hidden className="size-4" />{label}
    </Link>
  ));

  return (
    <>
      <nav aria-label="メイン" className="order-last grid w-full grid-cols-4 lg:order-none lg:flex lg:w-auto lg:gap-2">
        {primary.map(({ href, label, icon: Icon }) => {
          const active = href === pathname ||
            (href === "/mypage/forest/world" && pathname.startsWith("/mypage/forest/")) ||
            (href === "/mypage" && library.some(item => item.href === pathname));
          return (
            <Link key={href} href={href} aria-current={active ? "page" : undefined}
              onClick={() => setOpen(null)}
              className={`flex min-h-11 items-center justify-center gap-1 whitespace-nowrap border-b-2 text-xs hover:text-accent lg:min-h-16 lg:gap-2 lg:px-2 lg:text-sm ${active ? "border-accent font-semibold text-accent" : "border-transparent text-ink-muted"}`}>
              <Icon aria-hidden className="hidden size-4 min-[375px]:block" />{label}
            </Link>
          );
        })}
      </nav>
      <div ref={container} className="relative ml-auto flex items-center gap-0.5 text-sm lg:ml-0 lg:gap-3">
        <div className="relative hidden lg:block">
          <button ref={rankingButton} type="button" className={trigger}
            onClick={() => setOpen(open === "ranking" ? null : "ranking")}
            aria-expanded={open === "ranking"}>
            ランキング <FiChevronDown aria-hidden />
          </button>
          {open === "ranking" && (
            <nav aria-label="ランキング" className={`${panel} right-0 w-60`}>{links(rankings)}</nav>
          )}
        </div>
        <Link href="/updates" className="hidden hover:text-accent lg:block" onClick={() => setOpen(null)}>お知らせ</Link>
        <Link href="/mypage/notifications" onClick={() => setOpen(null)}
          className={`relative w-10 ${trigger}`} aria-label={notifTotal ? `通知（未読${notifTotal}件）` : "通知"} title="通知">
          <FiBell aria-hidden className="size-5" />
          {notifTotal > 0 && (
            <span className="absolute top-0 right-0 flex h-4 min-w-4 items-center justify-center rounded-full bg-accent px-1 text-[10px] font-bold text-white">
              {notifTotal > 99 ? "99+" : notifTotal}
            </span>
          )}
        </Link>
        <button ref={menuButton} type="button" className={`w-10 ${trigger}`} aria-label="メニュー"
          title="メニュー" aria-expanded={open === "menu"} onClick={() => setOpen(open === "menu" ? null : "menu")}>
          {open === "menu" ? <FiX aria-hidden className="size-6" /> : <FiMenu aria-hidden className="size-6" />}
        </button>
        {open === "menu" && (
          <nav aria-label="ユーザーメニュー" className={`${panel} right-0 w-64`}>
            {links(library)}
            <div className="border-y border-border-subtle lg:hidden">
              {links(rankings)}
              {links(extra)}
            </div>
            <button type="button" onClick={() => { setOpen(null); void signOut({ callbackUrl: "/" }); }}
              className="flex min-h-11 w-full items-center gap-3 rounded px-3 text-ink-muted hover:bg-accent-soft">
              <FiLogOut aria-hidden />ログアウト
            </button>
          </nav>
        )}
      </div>
    </>
  );
}

export default function Header() {
  const { data: session, status } = useSession();
  return (
    <header className="relative border-b border-border-subtle bg-white">
      <a href="#main-content" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-white focus:p-3">本文へ移動</a>
      <div className="mx-auto flex min-h-14 max-w-6xl flex-wrap items-center justify-between px-3 sm:px-5 lg:min-h-16">
        <div className="flex min-h-14 items-center gap-2 sm:gap-4">
          <HistoryNavigation />
          <Link href="/" className="flex h-11 items-center">
            <Image src="/logo.png" alt="ブントモ" height={40} width={151} priority className="h-auto w-[84px] min-[375px]:w-28 sm:w-36" />
          </Link>
        </div>
        {session?.user?.accountStatus === "suspended" ? (
          <div className="flex items-center gap-2 whitespace-nowrap text-xs sm:text-sm">
            <Link href="/account/suspended" className="text-amber-800 hover:underline">利用停止中</Link>
            <button type="button" className={trigger} onClick={() => signOut({ callbackUrl: "/" })}>ログアウト</button>
          </div>
        ) : session?.user?.id ? (
          <MemberMenu key={session.user.id} userId={session.user.id} />
        ) : status !== "loading" && (
          <nav className="flex items-center gap-2 whitespace-nowrap text-xs sm:gap-4 sm:text-sm">
            <Link href="/login" className={trigger}>ログイン</Link>
            <Link href="/signup" className="rounded-md bg-accent px-2 py-2 text-white hover:bg-accent-strong sm:px-4">新規登録</Link>
          </nav>
        )}
      </div>
    </header>
  );
}
