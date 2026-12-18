import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import CameraHelp, { suggestCameraGuide } from "./CameraHelp";

afterEach(() => vi.unstubAllGlobals());

describe("camera help", () => {
  it.each([
    ["iPhone Version/18.0 Mobile Safari/604.1", "safari"],
    ["Macintosh Version/18.0 Safari/605.1.15", "safari"],
    ["iPhone CriOS/140 Mobile Safari/604.1", "iosChrome"],
    ["iPhone FxiOS/135 Mobile Safari/605.1", "ios"],
    ["iPad EdgiOS/129.0 Version/18.0 Safari/605.1", "ios"],
    ["Android 14 Chrome/130 Mobile Safari/537.36", "androidChrome"],
    ["Android 14 SamsungBrowser/25 Chrome/120", "android"],
    ["Android 13 Chrome/120 EdgA/120", "android"],
    ["Android 13 Firefox/130", "android"],
    ["Android 14; wv) Version/4.0 Chrome/130", "inApp"],
    ["iPhone Line/14.0 Version/18.0 Safari/604.1", "inApp"],
    ["iPhone Mobile/15E148 Instagram 350.0", "inApp"],
    ["", "other"],
  ])("suggests the permission guide for %s", (userAgent, guide) => {
    expect(suggestCameraGuide(userAgent, 5)).toBe(guide);
  });

  it("does not mistake Mac Safari for iPad Safari", () => {
    expect(suggestCameraGuide("Macintosh Version/18.0 Safari/605.1", 0)).toBe("other");
  });

  it.each([
    ["Android Chrome/127", "サイトの設定", "support.apple.com"],
    ["iPhone CriOS/125", "アドレスバー", "Webサイトの設定"],
    ["Android; wv) Chrome/120", "リンクをコピー", "support.google.com"],
    ["Unknown", "端末のプライバシー設定", "support.apple.com"],
  ])("renders only the relevant instructions for %s", (userAgent, included, excluded) => {
    vi.stubGlobal("navigator", { userAgent, maxTouchPoints: 1 });
    const html = renderToStaticMarkup(<CameraHelp expanded />);
    expect(html).toContain('aria-label="端末・ブラウザ"');
    expect(html).toContain(included);
    expect(html).not.toContain(excluded);
  });
});
