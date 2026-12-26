import { useEffect, useState } from "react";
import { Download, Laptop, Share, Smartphone, X } from "lucide-react";

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

type Platform = "android" | "ios" | "mac" | "windows" | "other";

function detectPlatform(): Platform {
  if (typeof navigator === "undefined") return "other";
  const ua = navigator.userAgent;
  if (/Android/i.test(ua)) return "android";
  if (/iPhone|iPad|iPod/i.test(ua)) return "ios";
  if (/Macintosh|Mac OS X/i.test(ua)) return "mac";
  if (/Windows/i.test(ua)) return "windows";
  return "other";
}

function isStandalone() {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    Boolean((navigator as { standalone?: boolean }).standalone)
  );
}

const apkUrl = String(import.meta.env.VITE_ANDROID_APK_URL ?? "").trim();

export default function InstallApp() {
  const [promptEvent, setPromptEvent] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(isStandalone);
  const [guideOpen, setGuideOpen] = useState(false);
  const platform = detectPlatform();

  useEffect(() => {
    function onPrompt(event: Event) {
      event.preventDefault();
      setPromptEvent(event as BeforeInstallPromptEvent);
    }
    function onInstalled() {
      setInstalled(true);
      setPromptEvent(null);
      setGuideOpen(false);
    }
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (installed) return null;

  const hasApk = platform === "android" && /^https:\/\/.+/.test(apkUrl);
  const showGuide =
    platform === "ios" ||
    (platform === "mac" && !promptEvent) ||
    (platform === "android" && !promptEvent && !hasApk);

  if (!promptEvent && !hasApk && !showGuide) return null;

  const label =
    platform === "android"
      ? "Install Android app"
      : platform === "ios"
        ? "Install on iPhone"
        : platform === "mac"
          ? "Install on Mac"
          : platform === "windows"
            ? "Install Windows app"
            : "Install USOO app";

  const Icon =
    platform === "android" || platform === "ios" ? Smartphone : Laptop;

  async function installNow() {
    if (!promptEvent) {
      setGuideOpen((v) => !v);
      return;
    }
    await promptEvent.prompt();
    const choice = await promptEvent.userChoice;
    if (choice.outcome === "accepted") {
      setInstalled(true);
      setPromptEvent(null);
    }
  }

  return (
    <div className="install-app-wrap">
      {(promptEvent || showGuide) && (
        <button
          type="button"
          className="install-app-btn"
          onClick={() => void installNow()}
        >
          <Icon size={16} />
          <span>{label}</span>
        </button>
      )}
      {hasApk && (
        <a
          className="install-app-btn"
          href={apkUrl}
          target="_blank"
          rel="noopener noreferrer"
        >
          <Download size={16} />
          <span>Download APK</span>
        </a>
      )}
      {guideOpen && (
        <div className="install-guide" role="status">
          <div className="install-guide-head">
            <strong>{label}</strong>
            <button
              type="button"
              aria-label="Close install guide"
              onClick={() => setGuideOpen(false)}
            >
              <X size={13} />
            </button>
          </div>
          {platform === "ios" ? (
            <p>
              Tap <Share size={12} style={{ display: "inline" }} />{" "}
              <strong>Share</strong> in Safari, then choose{" "}
              <strong>Add to Home Screen</strong>.
            </p>
          ) : platform === "mac" ? (
            <p>
              In Safari click <strong>File → Add to Dock</strong>, or in Chrome
              click the install icon in the address bar.
            </p>
          ) : (
            <p>
              Open browser menu (<strong>⋮</strong>) and tap{" "}
              <strong>Install app</strong> or <strong>Add to Home screen</strong>.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
