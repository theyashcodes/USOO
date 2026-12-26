import { useQuery } from "@tanstack/react-query";
import { pauseLocalWatchRoomForShare, useCoreEvents } from "./core";
import { localTabShareKey } from "./playbackMode";
import { db } from "./data";

export interface TabShare {
  workspace_id: string;
  id: string;
  host: string;
  viewer: string | null;
  status: "pending" | "accepted" | "declined";
  offer: string | null;
  answer: string | null;
  connected?: boolean;
  pause_requested_at?: string | null;
  pause_acknowledged_at?: string | null;
  expires_at: string;
}
export type TabAction =
  | "invite"
  | "accept"
  | "decline"
  | "offer"
  | "answer"
  | "connected"
  | "end";
const key = localTabShareKey;
const expiry = (minutes: number) =>
  new Date(Date.now() + minutes * 60000).toISOString();
const read = (space: string): TabShare | null =>
  JSON.parse(localStorage.getItem(key(space)) ?? "null");
const allowed = (share: TabShare, user: string) =>
  share.status === "pending" || share.host === user || share.viewer === user;

export async function readTabShare(space: string, user: string) {
  if (db) {
    const { data, error } = await db
      .from("tab_shares")
      .select("*")
      .eq("workspace_id", space)
      .maybeSingle();
    if (error) throw error;
    return data as TabShare | null;
  }
  const share = read(space);
  return share &&
    Date.parse(share.expires_at) > Date.now() &&
    allowed(share, user)
    ? share
    : null;
}

export function useTabShare(space: string, user: string) {
  const query = useQuery({
    queryKey: ["core", "tab_shares", space, user],
    queryFn: () => readTabShare(space, user),
  });
  useCoreEvents(space, "tab_shares");
  return query;
}

export async function changeTabShare(
  space: string,
  user: string,
  id: string,
  action: TabAction,
  description: string | null = null,
) {
  if (db) {
    const { error } = await db.rpc("change_tab_share", {
      space,
      session_id: id,
      action,
      description,
    });
    if (error) throw error;
    return;
  }
  const current = read(space);
  if (action === "invite") {
    if (
      current &&
      current.status !== "declined" &&
      Date.parse(current.expires_at) > Date.now()
    )
      throw Error("A tab share is already open.");
    const share: TabShare = {
      workspace_id: space,
      id,
      host: user,
      viewer: null,
      status: "pending",
      offer: null,
      answer: null,
      expires_at: expiry(2),
    };
    localStorage.setItem(key(space), JSON.stringify(share));
    return;
  }
  if (action === "end") {
    if (
      current?.id === id &&
      (current.host === user || current.viewer === user)
    )
      localStorage.removeItem(key(space));
    return;
  }
  if (
    !current ||
    current.id !== id ||
    Date.parse(current.expires_at) <= Date.now()
  )
    throw Error("This tab share has expired.");
  if (
    (action === "accept" || action === "decline") &&
    current.host !== user &&
    current.status === "pending"
  ) {
    current.viewer = user;
    current.status = action === "accept" ? "accepted" : "declined";
    current.expires_at = expiry(action === "accept" ? 1 : 2);
    if (action === "accept") pauseLocalWatchRoomForShare(space);
  } else if (
    action === "offer" &&
    current.host === user &&
    current.status === "accepted" &&
    !current.connected &&
    !current.answer &&
    !current.offer &&
    description
  ) {
    current.offer = description;
  } else if (
    action === "answer" &&
    current.viewer === user &&
    current.status === "accepted" &&
    current.offer &&
    !current.answer &&
    description
  ) {
    current.answer = description;
    current.offer = null;
  } else if (
    action === "connected" &&
    current.host === user &&
    current.status === "accepted" &&
    current.answer
  ) {
    current.answer = null;
    current.connected = true;
    current.expires_at = expiry(120);
  } else throw Error("This tab sharing action is unavailable.");
  localStorage.setItem(key(space), JSON.stringify(current));
}

export async function sendTabPause(
  space: string,
  user: string,
  id: string,
  requestTime: string | null = null,
) {
  if (db) {
    const { error } = await db.rpc("tab_share_pause", {
      space,
      session_id: id,
      request_time: requestTime,
    });
    if (error) throw error;
    return;
  }
  const current = read(space);
  if (
    !current ||
    current.id !== id ||
    current.status !== "accepted" ||
    !current.connected ||
    Date.parse(current.expires_at) <= Date.now()
  )
    throw Error("The tab share is no longer connected.");
  if (!requestTime && current.viewer === user) {
    if (
      current.pause_requested_at &&
      Date.now() - Date.parse(current.pause_requested_at) < 10000
    )
      throw Error("Please wait before sending another pause request.");
    current.pause_requested_at = new Date().toISOString();
    current.pause_acknowledged_at = null;
  } else if (
    requestTime &&
    current.host === user &&
    current.pause_requested_at === requestTime
  ) {
    current.pause_acknowledged_at ??= new Date().toISOString();
  } else throw Error("This pause request is unavailable.");
  localStorage.setItem(key(space), JSON.stringify(current));
}

export async function captureBrowserTab() {
  if (!navigator.mediaDevices?.getDisplayMedia)
    throw Error("Use a supported desktop browser over HTTPS to share a tab.");
  const options: DisplayMediaStreamOptions & {
    monitorTypeSurfaces: "exclude";
    systemAudio: "exclude";
    surfaceSwitching: "exclude";
  } = {
    video: {
      displaySurface: "browser",
      width: { ideal: 1280 },
      frameRate: { ideal: 24, max: 30 },
    },
    audio: true,
    monitorTypeSurfaces: "exclude",
    systemAudio: "exclude",
    surfaceSwitching: "exclude",
  };
  const stream = await navigator.mediaDevices.getDisplayMedia(options);
  const surface = stream.getVideoTracks()[0]?.getSettings().displaySurface;
  if (surface !== "browser" || !stream.getAudioTracks().length) {
    stream.getTracks().forEach((track) => track.stop());
    throw Error(
      surface !== "browser"
        ? "Choose a browser tab in the share picker."
        : "Select Share tab audio in the browser picker, then try again.",
    );
  }
  return stream;
}

// A bounded non-trickle exchange keeps setup to one offer and one answer.
export async function localDescription(
  peer: RTCPeerConnection,
  description: RTCSessionDescriptionInit,
  signal: AbortSignal,
) {
  await peer.setLocalDescription(description);
  if (peer.iceGatheringState !== "complete") {
    await new Promise<void>((resolve, reject) => {
      const finish = (error?: Error) => {
        window.clearTimeout(timer);
        peer.removeEventListener("icegatheringstatechange", complete);
        signal.removeEventListener("abort", abort);
        if (error) reject(error);
        else resolve();
      };
      const complete = () => {
        if (peer.iceGatheringState === "complete") finish();
      };
      const abort = () =>
        finish(new DOMException("Sharing stopped.", "AbortError"));
      const timer = window.setTimeout(() => finish(), 6000);
      signal.addEventListener("abort", abort, { once: true });
      peer.addEventListener("icegatheringstatechange", complete);
      if (signal.aborted) abort();
      else complete();
    });
  }
  if (signal.aborted) throw new DOMException("Sharing stopped.", "AbortError");
  const sdp = peer.localDescription?.sdp;
  if (!sdp) throw Error("The browser could not set up tab sharing.");
  return sdp;
}
