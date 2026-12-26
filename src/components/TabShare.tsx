import { useCallback, useEffect, useId, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocation, useNavigate } from "react-router-dom";
import { Film, MonitorPlay, Pause, Play, Square } from "lucide-react";
import { coreError, useCoreEvents } from "../lib/core";
import {
  captureBrowserTab,
  changeTabShare,
  localDescription,
  readTabShare,
  sendTabPause,
  type TabAction,
} from "../lib/tabShare";

interface Connection {
  id: string;
  role: "host" | "viewer";
  abort: AbortController;
  capture?: MediaStream;
  localUrl?: string;
  localVideo?: HTMLVideoElement;
  peer?: RTCPeerConnection;
  answering?: boolean;
  timer?: number;
  disconnectTimer?: number;
}

const stun = String(import.meta.env.VITE_TAB_SHARE_STUN_URL ?? "");
const iceServers: RTCIceServer[] = /^stuns?:[^\s]+$/.test(stun)
  ? [{ urls: stun }]
  : [];

function release(session: Connection) {
  session.abort.abort();
  window.clearTimeout(session.timer);
  window.clearTimeout(session.disconnectTimer);
  session.peer?.close();
  session.capture?.getTracks().forEach((track) => track.stop());
  if (session.localVideo) {
    session.localVideo.pause();
    session.localVideo.src = "";
  }
  if (session.localUrl) {
    URL.revokeObjectURL(session.localUrl);
  }
}

export default function TabSharePanel({
  space,
  user,
  partner,
}: {
  space: string;
  user: string;
  partner: string;
}) {
  const client = useQueryClient(),
    navigate = useNavigate(),
    location = useLocation();
  const queryKey = ["core", "tab_shares", space, user];
  const query = useQuery({
    queryKey,
    queryFn: () => readTabShare(space, user),
    refetchInterval: (entry) => (entry.state.data ? 5000 : false),
  });
  useCoreEvents(space, "tab_shares");
  const share = query.data;
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [status, setStatus] = useState("");
  const [remote, setRemote] = useState<MediaStream | null>(null);
  const [needsPlay, setNeedsPlay] = useState(false);
  const [playError, setPlayError] = useState("");
  const [showPreview, setShowPreview] = useState(false);
  const [localVideoUrl, setLocalVideoUrl] = useState<string | null>(null);
  const localFileRef = useRef<HTMLInputElement>(null);
  const localInputId = useId();
  const [pauseBusy, setPauseBusy] = useState(false);
  const [pauseMessage, setPauseMessage] = useState("");
  const [pauseError, setPauseError] = useState("");
  const [desktopPermission, setDesktopPermission] = useState(() =>
    typeof Notification === "undefined"
      ? "unsupported"
      : Notification.permission,
  );
  const playerRef = useRef<HTMLVideoElement>(null);

  const [, render] = useState(0);
  const active = useRef<Connection | null>(null);
  const attached = useRef(true);
  const busyRef = useRef(false);
  const activeRole = active.current?.role;
  const pauseRequest =
    share?.id === active.current?.id && !share?.pause_acknowledged_at
      ? share?.pause_requested_at
      : null;
  const showPause = activeRole === "host" && Boolean(pauseRequest);

  useEffect(() => {
    const player = playerRef.current;
    if (!remote || !player) return;
    let disposed = false;
    player.srcObject = remote;
    setNeedsPlay(false);
    setPlayError("");
    void player.play().catch(() => {
      if (!disposed) setNeedsPlay(true);
    });
    return () => {
      disposed = true;
      player.srcObject = null;
    };
  }, [remote]);

  useEffect(() => {
    if (
      !showPause ||
      !pauseRequest ||
      desktopPermission !== "granted" ||
      !document.hidden
    )
      return;
    let notice: Notification | undefined;
    try {
      notice = new Notification("Pause requested", {
        body: "Your USOO partner asked you to pause the shared video.",
        tag: "usoo-watch-pause",
      });
      notice.onclick = () => {
        window.focus();
        notice?.close();
      };
    } catch {
      /* The in-app alert remains available. */
    }
    return () => notice?.close();
  }, [showPause, pauseRequest, desktopPermission]);

  async function startWatching() {
    const player = playerRef.current;
    if (!player) return;
    setPlayError("");
    try {
      await player.play();
      setNeedsPlay(false);
    } catch {
      setNeedsPlay(true);
      setPlayError(
        "Playback is still blocked. Try the video player's Play control.",
      );
    }
  }

  const refresh = useCallback(async () => {
    await Promise.all([
      client.invalidateQueries({
        queryKey: ["core", "tab_shares", space, user],
      }),
      client.invalidateQueries({
        queryKey: ["core", "watch_rooms", space, user],
      }),
    ]);
  }, [client, space, user]);
  const stop = useCallback(
    async (message = "Tab sharing stopped.", notify = true) => {
      const session = active.current;
      if (!session) return;
      active.current = null;
      release(session);
      setRemote(null);
      setShowPreview(false);
      setLocalVideoUrl(null);
      setPauseMessage("");
      setPauseError("");
      setStatus(message);
      if (notify) {
        try {
          await changeTabShare(space, user, session.id, "end");
        } catch (error) {
          setError(coreError(error));
        }
      }
      await refresh();
    },
    [space, user, refresh],
  );

  useEffect(() => {
    attached.current = true;
    return () => {
      attached.current = false;
      const session = active.current;
      if (!session) return;
      active.current = null;
      release(session);
      void changeTabShare(space, user, session.id, "end").catch(() => {});
    };
  }, [space, user]);
  useEffect(() => {
    function closeOnLeave() {
      const session = active.current;
      if (session) {
        active.current = null;
        release(session);
        void changeTabShare(space, user, session.id, "end").catch(() => {});
      }
    }
    window.addEventListener("pagehide", closeOnLeave);
    return () => window.removeEventListener("pagehide", closeOnLeave);
  }, [space, user]);

  const expires = share?.expires_at;
  useEffect(() => {
    if (!expires) return;
    const delay = Date.parse(expires) - Date.now();
    if (delay < 0) return;
    const expiry = window.setTimeout(() => {
      render((count) => count + 1);
      if (active.current) void stop("This tab share expired.");
      else void refresh();
    }, delay + 20);
    return () => window.clearTimeout(expiry);
  }, [expires, stop, refresh]);

  const connect = useCallback(
    (session: Connection) => {
      const peer = new RTCPeerConnection({
        iceServers,
        iceCandidatePoolSize: 0,
      });
      session.peer = peer;
      window.clearTimeout(session.timer);
      session.timer = window.setTimeout(
        () =>
          void stop("Connection timed out. Try again on a different network."),
        28000,
      );
      peer.onconnectionstatechange = () => {
        if (active.current !== session) return;
        if (peer.connectionState === "connected") {
          window.clearTimeout(session.timer);
          window.clearTimeout(session.disconnectTimer);
          if (session.localVideo) {
            void session.localVideo.play().catch(() => {});
          }
          setStatus(
            session.role === "host"
              ? session.localVideo
                ? "Streaming local video"
                : "Sharing tab and audio"
              : "Shared tab connected",
          );
        } else if (peer.connectionState === "failed") {
          void stop(
            "Could not connect directly. A relay may be needed on this network.",
          );
        } else if (peer.connectionState === "disconnected") {
          window.clearTimeout(session.disconnectTimer);
          session.disconnectTimer = window.setTimeout(
            () =>
              void stop("Connection lost. Start a new tab share to reconnect."),
            10000,
          );
        }
      };
      if (session.role === "viewer") {
        const incoming = new MediaStream();
        peer.ontrack = (event) => {
          if (active.current !== session) return;
          if (!incoming.getTrackById(event.track.id))
            incoming.addTrack(event.track);
          setRemote(incoming);
        };
      } else if (session.capture) {
        for (const track of session.capture.getTracks())
          peer.addTrack(track, session.capture);
      }
      return peer;
    },
    [stop],
  );

  useEffect(() => {
    const session = active.current;
    if (!session || query.isPending || busyRef.current) return;
    if (!share || share.id !== session.id) {
      void stop("Tab sharing ended.", false);
      return;
    }
    if (share.status === "declined") {
      void stop(`${partner} declined the tab share.`, false);
      return;
    }
    if (share.status !== "accepted") return;
    async function negotiate() {
      if (!session || !share || session.abort.signal.aborted) return;
      if (session.role === "host" && !session.peer) {
        setStatus("Partner accepted. Connecting…");
        const peer = connect(session);
        const sdp = await localDescription(
          peer,
          await peer.createOffer(),
          session.abort.signal,
        );
        await changeTabShare(space, user, session.id, "offer", sdp);
        await refresh();
      } else if (session.role === "viewer" && share.offer && !session.peer) {
        const peer = connect(session);
        await peer.setRemoteDescription({ type: "offer", sdp: share.offer });
        const sdp = await localDescription(
          peer,
          await peer.createAnswer(),
          session.abort.signal,
        );
        await changeTabShare(space, user, session.id, "answer", sdp);
        await refresh();
      } else if (
        session.role === "host" &&
        session.peer &&
        share.answer &&
        !session.answering
      ) {
        session.answering = true;
        await session.peer.setRemoteDescription({
          type: "answer",
          sdp: share.answer,
        });
        await changeTabShare(space, user, session.id, "connected");
        await refresh();
      }
    }
    void negotiate().catch((error) => {
      if (active.current !== session) return;
      setError(coreError(error));
      void stop("Tab sharing could not connect.");
    });
  }, [
    share,
    query.isPending,
    busy,
    connect,
    partner,
    space,
    user,
    stop,
    refresh,
  ]);

  async function begin() {
    if (busyRef.current || active.current) return;
    busyRef.current = true;
    setBusy(true);
    setError("");
    setStatus("");
    let session: Connection | undefined;
    try {
      if (typeof RTCPeerConnection !== "function")
        throw Error("This browser does not support WebRTC.");
      const capture = await captureBrowserTab();
      if (!attached.current) {
        capture.getTracks().forEach((track) => track.stop());
        return;
      }
      session = {
        id: crypto.randomUUID(),
        role: "host",
        abort: new AbortController(),
        capture,
      };
      active.current = session;
      for (const track of capture.getTracks())
        track.addEventListener("ended", () => void stop(), { once: true });
      await changeTabShare(space, user, session.id, "invite");
      if (!attached.current || active.current !== session) {
        await changeTabShare(space, user, session.id, "end");
        return;
      }
      setStatus(`Waiting for ${partner} to accept…`);
      await refresh();
    } catch (error) {
      if (session && active.current === session) {
        active.current = null;
        release(session);
      }
      if (attached.current)
        setError(
          error instanceof DOMException && error.name === "NotAllowedError"
            ? "Tab sharing was canceled."
            : coreError(error),
        );
    } finally {
      busyRef.current = false;
      if (attached.current) setBusy(false);
    }
  }

  async function beginLocalVideo(file: File) {
    if (busyRef.current || active.current) return;
    busyRef.current = true;
    setBusy(true);
    setError("");
    setStatus("");
    let session: Connection | undefined;
    const localUrl = URL.createObjectURL(file);
    try {
      if (typeof RTCPeerConnection !== "function")
        throw Error("This browser does not support WebRTC.");
      const videoEl = document.createElement("video");
      videoEl.src = localUrl;
      videoEl.playsInline = true;
      videoEl.preload = "auto";
      await new Promise<void>((resolve, reject) => {
        videoEl.onloadedmetadata = () => resolve();
        videoEl.onerror = () =>
          reject(Error("This video format could not load in your browser."));
      });
      videoEl.pause();
      const captureFn =
        (
          videoEl as HTMLVideoElement & {
            captureStream?: () => MediaStream;
            mozCaptureStream?: () => MediaStream;
          }
        ).captureStream ??
        (
          videoEl as HTMLVideoElement & {
            mozCaptureStream?: () => MediaStream;
          }
        ).mozCaptureStream;
      if (!captureFn) throw Error("Local video streaming is unavailable here.");
      const capture = captureFn.call(videoEl);
      if (!attached.current) {
        capture.getTracks().forEach((track) => track.stop());
        URL.revokeObjectURL(localUrl);
        return;
      }
      session = {
        id: crypto.randomUUID(),
        role: "host",
        abort: new AbortController(),
        capture,
        localUrl,
        localVideo: videoEl,
      };
      active.current = session;
      setLocalVideoUrl(localUrl);
      await changeTabShare(space, user, session.id, "invite");
      if (!attached.current || active.current !== session) {
        await changeTabShare(space, user, session.id, "end");
        return;
      }
      setStatus(`Waiting for ${partner} to accept…`);
      await refresh();
    } catch (error) {
      if (session && active.current === session) {
        active.current = null;
        release(session);
      } else {
        URL.revokeObjectURL(localUrl);
      }
      setLocalVideoUrl(null);
      if (attached.current) setError(coreError(error));
    } finally {
      busyRef.current = false;
      if (localFileRef.current) localFileRef.current.value = "";
      if (attached.current) setBusy(false);
    }
  }

  async function respond(action: Extract<TabAction, "accept" | "decline">) {
    if (!share || busyRef.current || active.current) return;
    busyRef.current = true;
    setBusy(true);
    setError("");
    try {
      if (action === "accept" && typeof RTCPeerConnection !== "function")
        throw Error("This browser does not support WebRTC.");
      await changeTabShare(space, user, share.id, action);
      if (!attached.current) {
        if (action === "accept")
          await changeTabShare(space, user, share.id, "end");
        return;
      }
      if (action === "accept") {
        active.current = {
          id: share.id,
          role: "viewer",
          abort: new AbortController(),
        };
        active.current.timer = window.setTimeout(
          () => void stop("The sharer did not connect. Try a new invite."),
          28000,
        );
        setStatus("Waiting for the shared tab…");
        navigate("/watch");
      }
      await refresh();
    } catch (error) {
      setError(coreError(error));
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  async function pauseAction(requestTime: string | null) {
    const session = active.current;
    if (!session || pauseBusy) return;
    setPauseBusy(true);
    setPauseError("");
    setPauseMessage("");
    try {
      await sendTabPause(space, user, session.id, requestTime);
      if (!requestTime) setPauseMessage("Pause request sent.");
      await refresh();
    } catch (error) {
      setPauseError(coreError(error));
    } finally {
      setPauseBusy(false);
    }
  }

  const isAppleMobile =
    typeof navigator !== "undefined" &&
    /iPhone|iPad|iPod/i.test(navigator.userAgent);
  const isSafari =
    typeof navigator !== "undefined" &&
    /Safari/i.test(navigator.userAgent) &&
    !/Chrome|CriOS|FxiOS|Edg|OPR|Android/i.test(navigator.userAgent);
  const hasCaptureStream =
    typeof HTMLVideoElement !== "undefined" &&
    (typeof (HTMLVideoElement.prototype as { captureStream?: unknown })
      .captureStream === "function" ||
      typeof (HTMLVideoElement.prototype as { mozCaptureStream?: unknown })
        .mozCaptureStream === "function");
  const canHostTabShare =
    typeof navigator !== "undefined" &&
    typeof navigator.mediaDevices?.getDisplayMedia === "function" &&
    !/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
  const canStreamLocalVideo = !isAppleMobile && !isSafari && hasCaptureStream;
  const incoming =
    share?.status === "pending" &&
    share.host !== user &&
    Date.parse(share.expires_at) > Date.now();
  const isWatch = location.pathname === "/watch";
  if (
    !incoming &&
    !activeRole &&
    (!isWatch || (!canHostTabShare && !canStreamLocalVideo))
  )
    return null;
  return (
    <section className="watch-invite tab-share-panel" aria-label="Tab sharing">
      <MonitorPlay size={21} />
      <div>
        <strong>
          {incoming ? `${partner} wants to share a tab` : "Tab sharing"}
        </strong>
        {incoming ? (
          <div className="actions">
            <button
              className="dark"
              disabled={busy}
              onClick={() => void respond("accept")}
            >
              Accept tab share
            </button>
            <button
              className="secondary"
              disabled={busy}
              onClick={() => void respond("decline")}
            >
              Decline tab share
            </button>
          </div>
        ) : activeRole ? (
          <div className="actions">
            <button className="secondary" onClick={() => void stop()}>
              <Square size={15} />
              {activeRole === "host" ? "Stop sharing" : "Leave tab share"}
            </button>
            {activeRole === "viewer" && share?.connected && (
              <button
                className="secondary"
                disabled={pauseBusy || Boolean(pauseRequest)}
                onClick={() => void pauseAction(null)}
              >
                <Pause size={15} /> Request pause
              </button>
            )}
            {activeRole === "host" && (
              <button
                className="secondary"
                aria-expanded={showPreview}
                onClick={() => setShowPreview((value) => !value)}
              >
                {showPreview ? "Hide shared preview" : "Show shared preview"}
              </button>
            )}
            {activeRole === "host" && desktopPermission === "default" && (
              <button
                className="plain"
                onClick={() => {
                  void Notification.requestPermission()
                    .then(setDesktopPermission)
                    .catch(() => setDesktopPermission("denied"));
                }}
              >
                Enable desktop alerts
              </button>
            )}
          </div>
        ) : (
          isWatch && (
            <>
              <p>
                {canHostTabShare
                  ? "Share a browser tab with audio, or stream a local video directly from Chrome."
                  : "Stream a local video directly from this device to your partner."}
              </p>
              <div className="actions">
                {canHostTabShare && (
                  <button
                    className="dark"
                    disabled={
                      busy ||
                      query.isPending ||
                      Boolean(share && share.status !== "declined")
                    }
                    onClick={() => void begin()}
                  >
                    Share tab + audio
                  </button>
                )}
                {canStreamLocalVideo && (
                  <label className="watch-file-picker inline">
                    <span className="sr-only">Stream local video</span>
                    <input
                      id={localInputId}
                      ref={localFileRef}
                      type="file"
                      accept="video/*"
                      className="sr-only"
                      disabled={
                        busy ||
                        query.isPending ||
                        Boolean(share && share.status !== "declined")
                      }
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) void beginLocalVideo(file);
                      }}
                    />
                    <span className="secondary">
                      <Film size={15} /> Stream local video
                    </span>
                  </label>
                )}
              </div>
              {share?.status === "accepted" && (
                <p>A tab share is active in another app tab.</p>
              )}
            </>
          )
        )}
        {status && <p role="status">{status}</p>}
        {error && <p role="alert">{error}</p>}
        {pauseMessage && <p role="status">{pauseMessage}</p>}
        {pauseError && <p role="alert">{pauseError}</p>}
        {remote && activeRole === "viewer" && (
          <div className="tab-share-stage">
            <video
              ref={playerRef}
              className="tab-share-video"
              aria-label="Shared browser tab"
              playsInline
              controls
              onPlaying={() => setNeedsPlay(false)}
            />
            {needsPlay && (
              <div className="tab-share-play">
                <button className="dark" onClick={() => void startWatching()}>
                  <Play size={17} /> Start watching
                </button>
                {playError && <p role="alert">{playError}</p>}
              </div>
            )}
          </div>
        )}
        {activeRole === "host" && (showPreview || localVideoUrl) && (
          <video
            className="tab-share-video"
            aria-label={
              localVideoUrl
                ? "Streaming local video"
                : "Muted preview of the shared tab"
            }
            autoPlay={!localVideoUrl}
            muted={!localVideoUrl}
            controls={Boolean(localVideoUrl && share?.status === "accepted")}
            playsInline
            ref={(element) => {
              if (!element) return;
              if (localVideoUrl && active.current?.localVideo) {
                const srcEl = active.current.localVideo;
                if (element.srcObject !== active.current.capture) {
                  element.srcObject = active.current.capture ?? null;
                }
                element.onpause = () => srcEl.pause();
                element.onplay = () => {
                  if (share?.status !== "accepted") {
                    element.pause();
                    srcEl.pause();
                    return;
                  }
                  void srcEl.play();
                };
                return;
              }
              if (element.srcObject !== active.current?.capture)
                element.srcObject = active.current?.capture ?? null;
            }}
          />
        )}
        {showPause && pauseRequest && (
          <aside className="tab-pause-popup" aria-label="Pause request">
            <strong role="alert">{partner} asked you to pause</strong>
            <p>Pause the video in the tab you’re sharing when you’re ready.</p>
            <button
              className="dark"
              disabled={pauseBusy}
              onClick={() => void pauseAction(pauseRequest)}
            >
              Got it
            </button>
          </aside>
        )}
      </div>
    </section>
  );
}
