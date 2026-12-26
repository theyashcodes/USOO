import { allowedSource } from "./core";

const youtubeHosts = new Set([
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "youtu.be",
  "www.youtube-nocookie.com",
]);
const videoIdPattern = /^[A-Za-z0-9_-]{11}$/;

export type WatchSource =
  | { kind: "youtube"; id: string; url: string; start: number }
  | { kind: "platform"; label: string; url: string }
  | { kind: "direct"; url: string };

function seconds(value: string | null) {
  if (!value) return 0;
  if (/^\d+$/.test(value)) return Math.min(Number(value), 864000);
  const match = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/.exec(value);
  return match
    ? Math.min(
        Number(match[1] || 0) * 3600 +
          Number(match[2] || 0) * 60 +
          Number(match[3] || 0),
        864000,
      )
    : 0;
}

export function watchSource(input: string): WatchSource {
  const url = new URL(allowedSource(input));
  const host = url.hostname;
  if (youtubeHosts.has(host)) {
    const [, path, item] = url.pathname.split("/");
    const id =
      host === "youtu.be"
        ? path
        : path === "watch"
          ? url.searchParams.get("v")
          : ["shorts", "live", "embed"].includes(path)
            ? item
            : null;
    if (!id || !videoIdPattern.test(id))
      throw Error("Paste a link to one YouTube video, Short or livestream.");
    const start = seconds(
      url.searchParams.get("t") ?? url.searchParams.get("start"),
    );
    const canonical = new URL("https://www.youtube.com/watch");
    canonical.searchParams.set("v", id);
    if (start) canonical.searchParams.set("t", String(start));
    return { kind: "youtube", id, start, url: canonical.href };
  }
  if (/\.(mp4|m4v|webm|ogg|ogv|m3u8)$/i.test(url.pathname))
    return { kind: "direct", url: url.href };
  const label = /(^|\.)netflix\.com$/.test(host)
    ? "Netflix"
    : /(^|\.)primevideo\.com$/.test(host) || /(^|\.)amazon\.[a-z.]+$/.test(host)
      ? "Prime Video"
      : host;
  return { kind: "platform", label, url: url.href };
}
