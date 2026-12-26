import { useTabShare } from "../lib/tabShare";
import { activeTabShare } from "../lib/playbackMode";
import { useWatchInvitation } from "../components/WatchInvite";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Clapperboard,
  ClipboardPaste,
  ExternalLink,
  Film,
  ListPlus,
  Maximize,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Timer,
  X,
} from "lucide-react";
import {
  changeRoom,
  coreError,
  getRoom,
  playbackTarget,
  removeWatchItem,
  saveWatchItem,
  serverOffset,
  useCoreEvents,
  watchlist,
  updateWatchInvite,
  watchRoomKey,
} from "../lib/core";
import YouTubePlayer, {
  type YouTubePlayback,
} from "../components/YouTubePlayer";
import { watchSource } from "../lib/watchSource";
import { Conversation, type CoupleProps } from "./CoreChat";

function getSource(input: string) {
  try {
    return watchSource(input.startsWith("external:") ? input.slice(9) : input);
  } catch {
    return null;
  }
}

function formatTimestamp(position: number) {
  const seconds = Math.floor(position);
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds / 60) % 60;
  return [
    hours || null,
    hours ? String(minutes).padStart(2, "0") : minutes,
    String(seconds % 60).padStart(2, "0"),
  ]
    .filter((part) => part !== null)
    .join(":");
}

function parseTimestamp(input: string) {
  const value = input.trim();
  if (!/^\d+(?::[0-5]\d){1,2}$/.test(value))
    throw Error("Enter a timestamp like 12:34 or 1:02:03.");
  const seconds = value
    .split(":")
    .reduce((total, part) => total * 60 + Number(part), 0);
  if (seconds > 864000) throw Error("Enter a timestamp within 240 hours.");
  return seconds;
}

export default function WatchRoom({ space, user, partner }: CoupleProps) {
  const client = useQueryClient();
  const shareActive = activeTabShare(useTabShare(space, user).data);
  const [youtubeUrl, setYoutubeUrl] = useState("");
  const [retryYoutube, setRetryYoutube] = useState(0);
  const [url, setUrl] = useState(""),
    [title, setTitle] = useState(""),
    [local, setLocal] = useState(""),
    [localName, setLocalName] = useState("");
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [status, setStatus] = useState(""),
    [needsGesture, setNeedsGesture] = useState(false);
  const [youtubeError, setYoutubeError] = useState(false);
  const [youtubeReady, setYoutubeReady] = useState(false);
  const [now, setNow] = useState(Date.now);
  const youtube = useRef<YouTubePlayback | null>(null);
  const suppressPlayUntil = useRef(0);
  const syncingPause = useRef(false);
  const video = useRef<HTMLVideoElement>(null),
    player = useRef<HTMLDivElement>(null);
  const roomKey = watchRoomKey(space, user);
  const listKey = ["core", "watchlists", space, user];
  useCoreEvents(space, "watch_rooms");
  useCoreEvents(space, "watchlists");
  const room = useQuery({ queryKey: roomKey, queryFn: () => getRoom(space) });
  const list = useQuery({ queryKey: listKey, queryFn: () => watchlist(space) });
  const clock = useQuery({
    queryKey: ["core-clock", user],
    queryFn: serverOffset,
    staleTime: 60000,
  });
  const legacyYouTube =
    room.data?.media.startsWith("external:") &&
    getSource(room.data.media)?.kind === "youtube";
  const state = useMemo(
    () =>
      legacyYouTube && room.data
        ? {
            ...room.data,
            playing: false,
            invite_status: null,
            invited_by: null,
          }
        : room.data,
    [legacyYouTube, room.data],
  );
  const pending = useWatchInvitation(state);
  const accepted = state?.invite_status === "accepted";
  const [manualTime, setManualTime] = useState("");
  const [syncNote, setSyncNote] = useState("");

  const localMode = state?.media.startsWith("local:");
  const mode = state?.media && !localMode ? getSource(state.media) : null;
  const youtubeId = mode?.kind === "youtube" ? mode.id : "";
  const platform = mode?.kind === "platform" ? mode : null;
  const source =
    localMode && state?.media === `local:${localName}`
      ? local
      : mode?.kind === "direct"
        ? mode.url
        : "";
  const offset = clock.data ?? 0;
  const remaining =
    state?.playing && platform
      ? Math.min(
          10,
          Math.max(
            0,
            Math.ceil(
              (Date.parse(state.updated_at) + 10000 - now - offset) / 1000,
            ),
          ),
        )
      : null;
  useEffect(() => {
    if (!platform || !state?.playing) return;
    setNow(Date.now());
    const interval = window.setInterval(() => setNow(Date.now()), 125);
    const timeout = window.setTimeout(
      () => window.clearInterval(interval),
      11000,
    );
    return () => {
      window.clearInterval(interval);
      window.clearTimeout(timeout);
    };
  }, [platform?.url, state?.playing, state?.updated_at]);
  useEffect(() => {
    setStatus("");
    setManualTime("");
    setSyncNote("");
    setYoutubeError(false);
    setNeedsGesture(false);
  }, [state?.media]);
  const sync = useCallback(
    (allowPlayback = true, exact = false) => {
      if (shareActive) return;
      if (state && youtubeId && youtube.current) {
        const yt = youtube.current;
        const target = Math.min(
          yt.getDuration() || Infinity,
          playbackTarget(state, Date.now() + offset),
        );
        const code = yt.getPlayerState();
        const drift = Math.abs(yt.getCurrentTime() - target);
        if (!state.playing) {
          suppressPlayUntil.current = Date.now() + 900;
        }
        if (drift > (exact ? 0.1 : state.playing ? 1.5 : 0.25)) {
          yt.seekTo(target, true);
          if (!state.playing) {
            syncingPause.current = true;
            yt.pauseVideo();
          }
        }
        if (!state.playing && [1, 3].includes(code)) {
          syncingPause.current = true;
          yt.pauseVideo();
        }
        if (allowPlayback && state.playing && [-1, 2, 5].includes(code))
          yt.playVideo();
        return;
      }
      const el = video.current;
      if (!state || !source || !el || el.readyState < 1) return;
      const target = Math.min(
        el.duration || Infinity,
        playbackTarget(state, Date.now() + offset),
      );
      if (
        Math.abs(el.currentTime - target) >
        (exact ? 0.05 : state.playing ? 0.85 : 0.05)
      )
        el.currentTime = target;
      if (!state.playing) el.pause();
      else if (el.paused && !el.ended)
        void el.play().then(
          () => setNeedsGesture(false),
          () => setNeedsGesture(true),
        );
    },
    [state, source, offset, youtubeId, shareActive],
  );
  useEffect(() => {
    sync(!needsGesture, true);
    if (shareActive || !state?.playing || (!source && !youtubeId)) return;
    const timer = window.setInterval(() => sync(!needsGesture), 2500);
    return () => clearInterval(timer);
  }, [state?.playing, source, youtubeId, needsGesture, sync, shareActive]);
  useEffect(
    () => () => {
      if (local) URL.revokeObjectURL(local);
    },
    [local],
  );

  async function run(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (e) {
      setError(coreError(e));
    } finally {
      setBusy(false);
    }
  }
  async function publish(media: string, position: number, playing: boolean) {
    if (!state) return;
    try {
      const target =
        legacyYouTube && media === state.media && mode?.kind === "youtube"
          ? mode.url
          : media;
      const next = await changeRoom(state, target, position, playing);
      client.setQueryData(roomKey, next);
    } finally {
      await client.invalidateQueries({ queryKey: roomKey });
    }
  }
  async function start(position: number) {
    if (!state) return;
    if (!accepted) {
      try {
        const current =
          legacyYouTube && mode?.kind === "youtube"
            ? await changeRoom(state, mode.url, position, false)
            : state;
        const next = await updateWatchInvite(
          current,
          user,
          "request",
          position,
        );
        client.setQueryData(roomKey, next);
      } finally {
        await client.invalidateQueries({ queryKey: roomKey });
      }
      return;
    }
    if (!platform) {
      if (youtubeId) youtube.current?.playVideo();
      else await video.current?.play().catch(() => setNeedsGesture(true));
    }
    try {
      await publish(state.media, position, true);
    } catch (error) {
      sync();
      throw error;
    }
  }
  function openLink(input: string, autoPlayIfAccepted = false) {
    const media = watchSource(input);
    return publish(
      media.url,
      media.kind === "youtube" ? media.start : 0,
      Boolean(
        autoPlayIfAccepted &&
          accepted &&
          youtubeId &&
          media.kind === "youtube" &&
          !shareActive,
      ),
    );
  }
  const youtubeQueue = useMemo(
    () =>
      (list.data ?? []).filter(
        (item) => getSource(item.media)?.kind === "youtube",
      ),
    [list.data],
  );
  const currentQueueIndex = useMemo(() => {
    if (!mode || mode.kind !== "youtube") return -1;
    return youtubeQueue.findIndex(
      (item) => getSource(item.media)?.url === mode.url,
    );
  }, [youtubeQueue, mode]);
  async function stepQueue(delta: -1 | 1) {
    if (!youtubeQueue.length) return;
    const nextIdx =
      currentQueueIndex >= 0
        ? (currentQueueIndex + delta + youtubeQueue.length) %
          youtubeQueue.length
        : 0;
    const target = youtubeQueue[nextIdx];
    if (target) await openLink(target.media, true);
  }
  function currentTime() {
    return youtubeId
      ? (youtube.current?.getCurrentTime() ?? state?.position ?? 0)
      : (video.current?.currentTime ?? state?.position ?? 0);
  }
  const playbackControls = (
    <>
      {state && (
        <div className="watch-controls">
          <button
            className="dark"
            disabled={busy || pending}
            onClick={() =>
              void run(async () => {
                const el = video.current;
                if (!youtubeId && (!el || el.readyState < 1))
                  throw Error("Wait until your video is ready.");
                const position =
                  el?.ended || youtube.current?.getPlayerState() === 0
                    ? 0
                    : currentTime();
                if (state.playing) await publish(state.media, position, false);
                else await start(position);
              })
            }
          >
            {state.playing ? <Pause size={16} /> : <Play size={16} />}
            {state.playing
              ? "Pause together"
              : accepted
                ? "Play together"
                : "Invite partner to watch"}
          </button>
          {youtubeId && youtubeQueue.length > 0 && (
            <>
              <button
                className="secondary"
                disabled={busy || pending}
                aria-label="Previous video"
                onClick={() => void run(() => stepQueue(-1))}
              >
                <SkipBack size={15} /> Prev
              </button>
              <button
                className="secondary"
                disabled={busy || pending}
                aria-label="Next video"
                onClick={() => void run(() => stepQueue(1))}
              >
                Next <SkipForward size={15} />
              </button>
            </>
          )}
          <button
            className="secondary"
            disabled={busy || pending}
            onClick={() =>
              void run(async () => {
                const timestamp = currentTime();
                await publish(state.media, timestamp, state.playing);
                setSyncNote("Synced to " + formatTimestamp(timestamp) + ".");
              })
            }
          >
            Sync to my time
          </button>
          <button
            className="secondary"
            disabled={busy || pending}
            onClick={() =>
              void run(() =>
                publish(
                  state.media,
                  Math.max(0, currentTime() - 10),
                  state.playing,
                ),
              )
            }
          >
            −10 s
          </button>
          <button
            className="secondary"
            disabled={busy || pending}
            onClick={() =>
              void run(() =>
                publish(
                  state.media,
                  Math.min(
                    (youtubeId
                      ? youtube.current?.getDuration()
                      : video.current?.duration) || 864000,
                    currentTime() + 10,
                  ),
                  state.playing,
                ),
              )
            }
          >
            +10 s
          </button>
          <button
            className="secondary"
            aria-label="Fullscreen"
            onClick={() =>
              void run(async () => {
                if (player.current?.requestFullscreen)
                  await player.current.requestFullscreen();
                else {
                  const el = video.current as HTMLVideoElement & {
                    webkitEnterFullscreen?: () => void;
                  };
                  if (el?.webkitEnterFullscreen) el.webkitEnterFullscreen();
                  else throw Error("Fullscreen is unavailable on this device.");
                }
              })
            }
          >
            <Maximize size={15} />
          </button>
          {needsGesture && state.playing && (
            <button className="secondary" onClick={() => sync()}>
              Enable playback here
            </button>
          )}
          <button
            className="secondary"
            disabled={busy}
            onClick={() =>
              void run(async () => {
                youtube.current?.pauseVideo();
                setYoutubeUrl("");
                await publish("", 0, false);
              })
            }
          >
            <X size={15} /> Close video
          </button>
        </div>
      )}
    </>
  );
  const playbackFeedback = (
    <>
      {pending && state?.invited_by === user && (
        <p className="watch-feedback" role="status">
          Invite sent. Waiting for {partner} to respond.
        </p>
      )}
      {!pending &&
        state?.invite_status === "declined" &&
        state.invited_by === user && (
          <p className="watch-feedback" role="status">
            {partner} declined this watch invite.
          </p>
        )}
      {syncNote && (
        <p className="watch-feedback" role="status">
          {syncNote}
        </p>
      )}
    </>
  );
  return (
    <section className="core-page">
      <div className="core-heading">
        <div>
          <h1>Watch Together</h1>
          <p>Private watch room with {partner}.</p>
        </div>
      </div>
      {shareActive ? (
        <div className="core-card" role="status">
          Room playback is paused while tab sharing is active.
        </div>
      ) : (
        <>
          <section
            className="core-card youtube-room"
            aria-label="YouTube Together"
          >
            <div className="youtube-room-head">
              <h2>YouTube Together</h2>
              <div className="actions">
                <a
                  className="secondary"
                  href="https://www.youtube.com"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Open YouTube <ExternalLink size={14} />
                </a>
                <button
                  type="button"
                  className="secondary"
                  disabled={busy || !state}
                  onClick={() =>
                    void run(async () => {
                      if (!navigator.clipboard?.readText)
                        throw Error(
                          "Paste the YouTube link into the box below.",
                        );
                      const clip = (await navigator.clipboard.readText()).trim();
                      const media = watchSource(clip);
                      if (media.kind !== "youtube")
                        throw Error("Copy a YouTube video link first.");
                      setYoutubeUrl(media.url);
                      await openLink(media.url, true);
                    })
                  }
                >
                  <ClipboardPaste size={14} /> Paste &amp; Play
                </button>
              </div>
            </div>
            <form
              className="watch-form"
              onSubmit={(e) => {
                e.preventDefault();
                void run(async () => {
                  const media = watchSource(youtubeUrl);
                  if (media.kind !== "youtube")
                    throw Error("Paste a YouTube video link.");
                  await openLink(media.url, true);
                });
              }}
            >
              <label>
                YouTube video link
                <input
                  type="url"
                  required
                  value={youtubeUrl}
                  onChange={(e) => setYoutubeUrl(e.target.value)}
                  placeholder="https://youtu.be/…"
                />
              </label>
              <button className="dark" disabled={busy || !state}>
                Load YouTube video
              </button>
              <button
                type="button"
                className="secondary"
                disabled={busy || !state || !youtubeUrl.trim()}
                onClick={() =>
                  void run(async () => {
                    const media = watchSource(youtubeUrl);
                    if (media.kind !== "youtube")
                      throw Error("Paste a YouTube video link.");
                    await saveWatchItem(
                      space,
                      title.trim() || `YouTube · ${media.id}`,
                      media.url,
                    );
                    setYoutubeUrl("");
                    await client.invalidateQueries({ queryKey: listKey });
                  })
                }
              >
                <ListPlus size={15} /> Add to queue
              </button>
            </form>
            {mode?.kind === "youtube" ? (
              <>
                <div className="watch-player youtube-room-player" ref={player}>
                  <YouTubePlayer
                    key={mode.id + ":" + mode.start + ":" + retryYoutube}
                    id={mode.id}
                    start={mode.start}
                    onReady={(instance) => {
                      youtube.current = instance;
                      setYoutubeReady(Boolean(instance));
                      if (instance) sync();
                    }}
                    onBlocked={() => setNeedsGesture(true)}
                    onError={() => setYoutubeError(true)}
                    onState={(code) => {
                      if (code === 0 && accepted && youtubeQueue.length > 1) {
                        void run(() => stepQueue(1));
                        return;
                      }
                      if (code === 2) {
                        if (syncingPause.current) {
                          syncingPause.current = false;
                          return;
                        }
                        if (state?.playing && accepted && !busy) {
                          void run(() =>
                            publish(state.media, currentTime(), false),
                          );
                        }
                        return;
                      }
                      if (code !== 1) return;
                      setNeedsGesture(false);
                      if (
                        state &&
                        !state.playing &&
                        Date.now() < suppressPlayUntil.current
                      ) {
                        syncingPause.current = true;
                        youtube.current?.pauseVideo();
                        return;
                      }
                      if (state && accepted && !state.playing && !busy) {
                        void run(() =>
                          publish(state.media, currentTime(), true),
                        );
                        return;
                      }
                      if (state && !accepted) {
                        const timestamp = currentTime();
                        syncingPause.current = true;
                        youtube.current?.pauseVideo();
                        if (!pending) void run(() => start(timestamp));
                      }
                    }}
                  />
                </div>
                {youtubeReady && !youtubeError && playbackControls}
                {playbackFeedback}
                {youtubeError ? (
                  <p role="alert" className="core-hint">
                    YouTube could not play this video inside USOO. Try another
                    video that allows embedding.{" "}
                    <button
                      className="plain"
                      onClick={() => {
                        setYoutubeError(false);
                        setYoutubeReady(false);
                        setRetryYoutube((n) => n + 1);
                      }}
                    >
                      Retry player
                    </button>
                  </p>
                ) : (
                  <p className="core-hint">
                    Use the room controls to play, pause or sync on both
                    devices.
                  </p>
                )}
              </>
            ) : (
              <p className="core-hint">
                Play an embeddable YouTube video together with shared play,
                pause and sync controls.
              </p>
            )}
          </section>
          <div className="core-card">
            <form
              className="watch-form watch-source-form"
              onSubmit={(e) => {
                e.preventDefault();
                void run(() => openLink(url));
              }}
            >
              <label>
                Video URL
                <input
                  type="url"
                  required
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder="Paste a direct video or streaming title link"
                />
              </label>
              <button className="dark" disabled={busy || !state}>
                Open in room
              </button>
            </form>
            <p className="core-hint">
              Direct video links play here. Official streaming title links open
              in their own player with a shared countdown.
            </p>
            {!youtubeId && (
              <div className="watch-player" ref={player}>
                {platform && state ? (
                  <div className="core-empty platform-room">
                    <ExternalLink />
                    <h2>{platform.label}</h2>
                    <p>
                      Open this title on both devices. Use your own access,
                      pause at the same point, and keep this room visible for
                      the countdown. Press play on each device when it ends.
                    </p>
                    <a
                      className="secondary"
                      href={platform.url}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Open title <ExternalLink size={15} />
                    </a>
                    <form
                      className="watch-timestamp-form"
                      onSubmit={(e) => {
                        e.preventDefault();
                        void run(async () => {
                          await publish(
                            state.media,
                            parseTimestamp(manualTime),
                            false,
                          );
                          setManualTime("");
                        });
                      }}
                    >
                      <label>
                        Timestamp in your player
                        <input
                          placeholder="12:34"
                          value={manualTime}
                          onChange={(e) => setManualTime(e.target.value)}
                          required
                        />
                      </label>
                      <button className="secondary" disabled={busy || pending}>
                        Share timestamp
                      </button>
                    </form>
                    <p>
                      Shared timestamp{" "}
                      <strong>{formatTimestamp(state.position)}</strong>. Set
                      this time in your own player.
                    </p>
                    <button
                      className="dark"
                      disabled={busy || pending}
                      onClick={() =>
                        void run(() =>
                          remaining && remaining > 0
                            ? publish(state.media, state.position, false)
                            : start(state.position),
                        )
                      }
                    >
                      <Timer size={16} />{" "}
                      {remaining && remaining > 0
                        ? "Cancel countdown"
                        : accepted
                          ? "Start 10-second countdown"
                          : "Invite partner to watch"}
                    </button>
                    {remaining !== null && (
                      <div
                        className="watch-countdown"
                        role="timer"
                        aria-label="Shared playback countdown"
                      >
                        {remaining > 0 ? remaining : "Press play"}
                      </div>
                    )}
                  </div>
                ) : source ? (
                  <video
                    key={source}
                    ref={video}
                    src={source}
                    playsInline
                    preload="metadata"
                    onLoadedMetadata={() => sync()}
                    onWaiting={() => setStatus("Buffering on this device…")}
                    onCanPlay={() => {
                      setStatus("Ready on this device");
                      if (state?.playing) sync();
                    }}
                    onError={() =>
                      setStatus(
                        "This video could not load. Check the link or try a compatible MP4.",
                      )
                    }
                  />
                ) : (
                  <div className="core-empty">
                    <Clapperboard />
                    <p>
                      {localMode
                        ? "Select the same local video file on this device."
                        : "Choose a video to start your watch room."}
                    </p>
                  </div>
                )}
              </div>
            )}
            {room.isPending && <p>Opening watch room…</p>}
            {room.isError && (
              <p role="alert">
                Watch room could not load.{" "}
                <button className="plain" onClick={() => room.refetch()}>
                  Try again
                </button>
              </p>
            )}
            {!youtubeId && source && playbackControls}
            {!youtubeId && playbackFeedback}
            {source && status && <small role="status">{status}</small>}
            <div className="watch-local-wrap">
              <span className="watch-local-heading">Matching local video</span>
              <label className="watch-file-picker">
                <span className="sr-only">Matching local video</span>
                <input
                  type="file"
                  accept="video/*"
                  className="sr-only"
                  disabled={busy || !state}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file || !state) return;
                    void run(async () => {
                      setLocal(URL.createObjectURL(file));
                      setLocalName(file.name);
                      if (state.media !== `local:${file.name}`)
                        await publish(`local:${file.name}`, 0, false);
                    });
                  }}
                />
                <span className="watch-file-btn">
                  <Film size={16} />
                  <span>
                    {localName
                      ? localName
                      : "Select a matching video file from this device"}
                  </span>
                </span>
              </label>
            </div>
            {error && (
              <p role="alert" className="error">
                {error}
              </p>
            )}
          </div>
        </>
      )}
      <div className="core-card">
        <h2>Shared watchlist</h2>
        {list.isError && <p role="alert">Watchlist could not load.</p>}
        {list.data?.length === 0 && (
          <p className="core-hint">Save a video for your next movie night.</p>
        )}
        <form
          className="watch-form"
          onSubmit={(e) => {
            e.preventDefault();
            void run(async () => {
              await saveWatchItem(
                space,
                title,
                watchSource(mode?.kind === "youtube" ? mode.url : url).url,
              );
              setTitle("");
              await client.invalidateQueries({ queryKey: listKey });
            });
          }}
        >
          <label>
            Watchlist title
            <input
              required
              maxLength={120}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </label>
          <button className="secondary" disabled={busy || (!url && !youtubeId)}>
            Save to watchlist
          </button>
        </form>
        <ul className="watch-list">
          {list.data?.map((item) => (
            <li key={item.id}>
              <strong>{item.title}</strong>
              <button
                className="secondary"
                disabled={busy || !state || shareActive}
                onClick={() => void run(() => openLink(item.media, true))}
              >
                {accepted ? "Play now" : "Open"}
              </button>
              <button
                className="plain"
                disabled={busy}
                onClick={() =>
                  void run(async () => {
                    await removeWatchItem(space, item.id);
                    await client.invalidateQueries({ queryKey: listKey });
                  })
                }
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      </div>
      <h2 className="room-chat-title">Room chat</h2>
      <Conversation space={space} user={user} partner={partner} kind="room" />
    </section>
  );
}
