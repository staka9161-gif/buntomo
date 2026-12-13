"use client";

import { useState } from "react";
import { FiEye, FiEyeOff } from "react-icons/fi";

export default function PasswordField({ value, onChange, creating = false }: {
  value: string; onChange: (next: string) => void; creating?: boolean;
}) {
  const [visible, setVisible] = useState(false);
  const label = visible ? "パスワードを隠す" : "パスワードを表示";
  return (
    <div>
      <label htmlFor="password" className="mb-1.5 block text-sm font-medium">
        パスワード{creating && "（8文字以上）"}
      </label>
      <div className="relative">
        <input id="password" name="password" type={visible ? "text" : "password"}
          autoComplete={creating ? "new-password" : "current-password"}
          autoCapitalize="none" spellCheck={false}
          value={value} onChange={e => onChange(e.target.value)} required minLength={creating ? 8 : undefined}
          className="h-12 w-full rounded-md border border-ink-primary/20 bg-white pr-12 pl-3 text-base focus:outline-accent" />
        <button type="button" className="absolute top-0 right-0 grid size-12 place-items-center text-ink-muted hover:text-accent"
          aria-label={label} title={label} onClick={() => setVisible(v => !v)}>
          {visible ? <FiEyeOff aria-hidden /> : <FiEye aria-hidden />}
        </button>
      </div>
    </div>
  );
}
