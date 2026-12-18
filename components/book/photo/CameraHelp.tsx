import { useState } from "react";
import { FiCopy } from "react-icons/fi";

const guides = {
  safari: "iPhone・iPad / Safari",
  iosChrome: "iPhone・iPad / Chrome",
  ios: "iPhone・iPad / その他",
  androidChrome: "Android / Chrome",
  android: "Android / その他",
  inApp: "アプリ内ブラウザ",
  other: "PC・その他の環境",
};

type Guide = keyof typeof guides;

// This is only a hint for the help selector, never a gate on camera access.
export function suggestCameraGuide(ua: string, touchPoints: number): Guide {
  if (/;\s*wv\b|\b(?:Line|Instagram|FBAN|FBAV|GSA|MicroMessenger)\b/i.test(ua)) return "inApp";
  if (/iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && touchPoints > 1)) {
    if (/CriOS\//i.test(ua)) return "iosChrome";
    if (/FxiOS|EdgiOS|OPiOS|DuckDuckGo|YaBrowser/i.test(ua)) return "ios";
    return /Version\/.*Safari\//i.test(ua) ? "safari" : "ios";
  }
  if (/Android/i.test(ua)) {
    return /Chrome\//i.test(ua) && !/SamsungBrowser|EdgA|OPR|Firefox|DuckDuckGo|YaBrowser|Vivaldi/i.test(ua)
      ? "androidChrome" : "android";
  }
  return "other";
}

export function OpenInBrowser() {
  const [result, setResult] = useState<string | null>(null);

  async function copy() {
    const url = window.location.origin + window.location.pathname;
    try {
      await navigator.clipboard.writeText(url);
      setResult("copied");
    } catch {
      setResult(url);
    }
  }

  return (
    <>
      <p>別のブラウザで開くには、リンクをコピーしてください。アプリ内ならメニューの「ブラウザで開く」もお試しください。</p>
      <p className="text-xs text-ink-muted">読み取り中の写真や候補は引き継がれません。</p>
      <button type="button" onClick={copy} className="inline-flex min-h-11 items-center gap-2 text-status-success underline">
        <FiCopy aria-hidden />このページのリンクをコピー
      </button>
      {result === "copied" && <p role="status">コピーしました。</p>}
      {result && result !== "copied" && <input readOnly aria-label="このページのリンク" value={result} onFocus={e => e.target.select()}
        className="w-full rounded border border-border-subtle p-2 text-base" />}
    </>
  );
}

function Instructions({ guide }: { guide: Guide }) {
  if (guide === "inApp") return <OpenInBrowser />;
  if (guide === "safari") return (
    <>
      <p>ページメニューの「Webサイトの設定」で、このサイトのカメラを「許可」にしてください。</p>
      <p>項目がない場合は、端末の「設定」→「アプリ」→「Safari」→「カメラ」を「確認」にします。</p>
      <a href="https://support.apple.com/ja-jp/guide/iphone/iphb01fc3c85/ios" target="_blank" rel="noreferrer"
        className="inline-block py-1 text-status-success underline">Safariの設定（Apple）</a>
    </>
  );
  const site = "ブラウザのサイト設定で、このサイトのカメラを許可してください。";
  if (guide === "ios" || guide === "iosChrome") return (
    <>
      <p>{guide === "iosChrome" ? "アドレスバー左のカメラアイコンがあれば、タップしてカメラを許可してください。" : site}</p>
      <p>端末の「設定」→「プライバシーとセキュリティ」→「カメラ」で、使っているブラウザをオンにします。</p>
      <a href="https://support.apple.com/ja-jp/guide/iphone/iph168c4bbd5/ios" target="_blank" rel="noreferrer"
        className="inline-block py-1 text-status-success underline">アプリの権限設定（Apple）</a>
    </>
  );
  if (guide === "android" || guide === "androidChrome") return (
    <>
      <p>{guide === "androidChrome" ? "Chromeのメニュー →「設定」→「サイトの設定」→「カメラ」で、このサイトのブロックを解除してください。" : site}</p>
      <p>端末の「設定」→「アプリ」→ 使用中のブラウザ →「権限」→「カメラ」で、使用中のアクセスを許可します。</p>
      <a href="https://support.google.com/android/answer/9431959?hl=ja" target="_blank" rel="noreferrer"
        className="inline-block py-1 text-status-success underline">アプリの権限設定（Google）</a>
    </>
  );
  return <><p>{site}</p><p>端末のプライバシー設定でも、使っているブラウザにカメラの使用を許可してください。</p></>;
}

export default function CameraHelp({ expanded }: { expanded: boolean }) {
  const [guide, setGuide] = useState<Guide>(() =>
    typeof navigator === "undefined" ? "other" : suggestCameraGuide(navigator.userAgent, navigator.maxTouchPoints));
  return (
    <details className="space-y-2" open={expanded}>
      <summary className="cursor-pointer font-medium">カメラの設定を確認</summary>
      <select aria-label="端末・ブラウザ" value={guide} onChange={e => setGuide(e.target.value as Guide)}
        className="min-h-11 w-full rounded border border-border-subtle bg-bg-elevated px-2 text-base">
        {Object.entries(guides).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select>
      <Instructions guide={guide} />
      {guide !== "inApp" && (
        <button type="button" onClick={() => setGuide("inApp")} className="block py-1 text-status-success underline">
          アプリ内で開いている場合
        </button>
      )}
    </details>
  );
}
