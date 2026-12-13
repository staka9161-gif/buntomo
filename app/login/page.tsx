"use client";

import { useState, useCallback } from "react";
import { signIn } from "next-auth/react";
import Link from "next/link";
import PasswordField from "@/components/auth/PasswordField";
import { useRouter } from "next/navigation";
import { apiUrl } from "@/lib/api";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [showResend, setShowResend] = useState(false);
  const [resendMsg, setResendMsg] = useState("");
  const [resending, setResending] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setShowResend(false);
    setResendMsg("");
    setLoading(true);

    try {
      const result = await signIn("credentials", {
        email,
        password,
        redirect: false,
      });

      if (!result?.error) {
        router.push("/mypage");
      } else {
        setError("メールアドレスまたはパスワードが正しくありません");
        setShowResend(true);
      }
    } catch {
      setError("通信できませんでした。接続を確認して、もう一度お試しください。");
    } finally {
      setLoading(false);
    }
  };

  const handleResend = useCallback(async () => {
    if (!email.trim() || resending) return;
    setResending(true);
    setResendMsg("");

    try {
      const res = await fetch(apiUrl("/api/auth/resend-verification"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim() }),
      });
      const data = await res.json();

      if (res.ok) {
        setResendMsg("確認メールを送信しました。受信箱をご確認ください。");
      } else {
        setResendMsg(data.error || "送信に失敗しました");
      }
    } catch {
      setResendMsg("通信エラーが発生しました");
    } finally {
      setResending(false);
    }
  }, [email, resending]);

  return (
    <div className="flex min-h-[72vh] items-center justify-center px-4 py-8">
      <div className="w-full max-w-md rounded-lg border border-border-subtle bg-white p-5 shadow-card md:p-8">
        <h1 className="mb-4 text-center font-serif text-xl font-medium tracking-[0.06em] text-[var(--color-ink-primary)] md:mb-6 md:text-2xl">
          ログイン
        </h1>

        {error && (
          <div role="alert" className="mb-4 rounded bg-[var(--color-accent-soft)] p-3 text-sm text-[var(--color-accent)]">
            <p>{error}</p>
            {showResend && (
              <div className="mt-2 border-t border-[var(--color-border-subtle)] pt-2">
                <p className="text-xs text-[var(--color-ink-muted)]">
                  メールアドレスの確認がまだの場合
                </p>
                {resendMsg ? (
                  <p className="mt-1 text-xs">{resendMsg}</p>
                ) : (
                  <button
                    type="button"
                    onClick={handleResend}
                    disabled={resending}
                    className="mt-1 text-xs text-[var(--color-accent)] hover:underline disabled:opacity-50"
                  >
                    {resending ? "送信中..." : "確認メールを再送する"}
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="email" className="mb-1.5 block text-sm font-medium text-[var(--color-ink-primary)]">
              メールアドレス
            </label>
            <input
              id="email" name="email" autoComplete="username" type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              className="h-12 w-full rounded-md border border-ink-primary/20 bg-white px-3 text-base focus:outline-accent"
              placeholder="example@mail.com"
            />
          </div>
          <PasswordField value={password} onChange={setPassword} />
          <button
            type="submit"
            disabled={loading}
            className="min-h-12 w-full rounded-md bg-accent text-white hover:bg-accent-strong disabled:opacity-50"
          >
            {loading ? "ログイン中..." : "ログイン"}
          </button>
        </form>

        <div className="mt-6 space-y-2 text-center text-sm text-[var(--color-ink-muted)]">
          <p>
            アカウントをお持ちでないですか？{" "}
            <Link href="/signup" className="text-[var(--color-accent)] hover:underline">
              新規登録
            </Link>
          </p>
          <p>
            <Link
              href="/forgot-password"
              className="text-xs text-[var(--color-ink-muted)] hover:text-[var(--color-accent)] hover:underline"
            >
              パスワードを忘れた方
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
