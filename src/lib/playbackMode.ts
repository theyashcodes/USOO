export const localTabShareKey = (space: string) => "usoo.tab-share." + space;
export const localCoreKey = (space: string) => "usoo.core." + space;

interface ShareState {
  status: string;
  expires_at: string;
}

export function activeTabShare(share: ShareState | null | undefined) {
  return (
    share?.status === "accepted" && Date.parse(share.expires_at) > Date.now()
  );
}

export function localTabShareIsActive(space: string) {
  return activeTabShare(
    JSON.parse(localStorage.getItem(localTabShareKey(space)) ?? "null"),
  );
}

export function followsVideoTimeline(media: string) {
  return (
    /^(local:|https:\/\/www\.youtube\.com\/watch\?)/.test(media) ||
    /\.(mp4|m4v|webm|ogg|ogv|m3u8)(?:[?#]|$)/i.test(media)
  );
}
