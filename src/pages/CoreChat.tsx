import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { motion, useReducedMotion } from "framer-motion";
import {
  Check,
  CheckCheck,
  Download,
  EyeOff,
  FileText,
  Heart,
  Lock,
  MessageCircle,
  MoreHorizontal,
  Palette,
  Pause,
  Pencil,
  Pin,
  Play,
  Reply,
  Search,
  Send,
  Shield,
  SmilePlus,
  Trash2,
  X,
} from "lucide-react";
import { ChatSticker } from "../components/Art";
import ChatComposer from "../components/ChatComposer";
import ChatPrivacyDrawer from "../components/ChatPrivacyDrawer";
import ChatThemeDrawer from "../components/ChatThemeDrawer";
import {
  BUILTIN_CHAT_THEMES,
  loadAvailableThemes,
  themeStyleVars,
  type ChatTheme,
} from "../lib/chatThemes";
import {
  coreError,
  deleteMessage,
  deleteMessageForMe,
  editMessage,
  getConversationSettings,
  getUserChatPreferences,
  markConversationRead,
  messages,
  pinMessage,
  purgeOnLeaveMessages,
  sendMessage,
  sendRichMessage,
  toggleReaction,
  updateConversationSettings,
  updateUserChatPreferences,
  useChatPresence,
  useCoreEvents,
  type Message,
  type MessageAttachment,
} from "../lib/core";
import {
  decryptFromPartner,
  encryptForPartner,
  publishAndReadKeys,
  setPartnerVerified,
  type E2EEState,
} from "../lib/e2ee";
import { usePanel } from "../lib/ui";

export interface CoupleProps {
  space: string;
  user: string;
  partner: string;
  partnerAvatar?: string | null;
}

const QUICK_REACTIONS = ["🩷", "🫶", "✨", "😊", "😂", "🥺"];

export function ThinkingOfYou({
  space,
  user,
}: Pick<CoupleProps, "space" | "user">) {
  const client = useQueryClient();
  const [status, setStatus] = useState("");
  const [sending, setSending] = useState(false);
  return (
    <div className="nudge-action">
      <button
        className="secondary"
        disabled={sending}
        onClick={async () => {
          setSending(true);
          setStatus("");
          try {
            await sendMessage(space, user, "nudge", "Thinking of you");
            await client.invalidateQueries({
              queryKey: ["core", "messages", space],
            });
            setStatus("Sent to your partner.");
          } catch (error) {
            setStatus(coreError(error));
          } finally {
            setSending(false);
          }
        }}
      >
        <Heart size={16} /> Thinking of You
      </button>
      <small aria-live="polite">{status}</small>
    </div>
  );
}

export function NudgeInbox({ space, user, partner }: CoupleProps) {
  useCoreEvents(space, "messages");
  const inbox = useQuery({
    queryKey: ["core", "messages", space, user, "nudge"],
    queryFn: () => messages(space, "nudge", 50),
  });
  const items = inbox.data?.filter((m) => m.sender !== user);
  if (inbox.isPending) return <p>Opening notifications…</p>;
  if (inbox.isError) return <p role="alert">Notifications could not load.</p>;
  return items?.length ? (
    <ul className="core-inbox">
      {items.map((m) => (
        <li key={m.id}>
          <Heart size={15} />
          <div>
            <strong>{partner}</strong>
            <p>{m.body}</p>
            <time dateTime={m.created_at}>
              {new Date(m.created_at).toLocaleString()}
            </time>
          </div>
        </li>
      ))}
    </ul>
  ) : (
    <p>No partner alerts yet.</p>
  );
}

function VoicePlayer({
  duration,
  peaks,
  src,
}: {
  duration: number;
  peaks: number[];
  src: string;
}) {
  const [playing, setPlaying] = useState(false);
  const audioRef = useRef<HTMLAudioElement>(null);

  return (
    <div className="chat-voice-player">
      <audio
        ref={audioRef}
        src={src}
        onEnded={() => setPlaying(false)}
        onPause={() => setPlaying(false)}
      />
      <button
        type="button"
        className="chat-voice-play"
        aria-label={playing ? "Pause voice message" : "Play voice message"}
        onClick={() => {
          const el = audioRef.current;
          if (!el) return;
          if (playing) el.pause();
          else void el.play().then(() => setPlaying(true));
        }}
      >
        {playing ? <Pause size={14} /> : <Play size={14} />}
      </button>
      <div className="chat-waveform static">
        {peaks.map((p, idx) => (
          <span key={idx} style={{ height: `${Math.max(18, p)}%` }} />
        ))}
      </div>
      <small>{duration}s</small>
    </div>
  );
}

function formatDayHeading(iso: string) {
  const d = new Date(iso);
  const today = new Date();
  const sameDay =
    d.getFullYear() === today.getFullYear() &&
    d.getMonth() === today.getMonth() &&
    d.getDate() === today.getDate();
  if (sameDay) {
    return `Today, ${d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}`;
  }
  return d.toLocaleDateString([], {
    month: "short",
    day: "numeric",
    year: d.getFullYear() !== today.getFullYear() ? "numeric" : undefined,
  });
}

export default function CoreChat({
  space,
  user,
  partner,
  partnerAvatar,
}: CoupleProps) {
  const client = useQueryClient();
  const openPanel = usePanel((s) => s.open);
  const reduce = useReducedMotion();

  useCoreEvents(space, "messages");
  useCoreEvents(space, "conversation_settings");
  useCoreEvents(space, "conversation_keys");

  const [limit, setLimit] = useState(40);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [nudgeNote, setNudgeNote] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [showPinned, setShowPinned] = useState(false);
  const [drawer, setDrawer] = useState<"none" | "theme" | "privacy">("none");
  const [menuId, setMenuId] = useState<string | null>(null);
  const [reactId, setReactId] = useState<string | null>(null);
  const [replyTo, setReplyTo] = useState<{
    message: Message;
    preview: string;
  } | null>(null);
  const [editing, setEditing] = useState<{
    message: Message;
    text: string;
  } | null>(null);
  const [decrypted, setDecrypted] = useState<Record<string, string>>({});
  const [decryptedAttData, setDecryptedAttData] = useState<
    Record<string, string>
  >({});
  const [windowBlurred, setWindowBlurred] = useState(false);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);

  const feedRef = useRef<HTMLDivElement>(null);

  const feed = useQuery({
    queryKey: ["core", "messages", space, user, "chat", limit],
    queryFn: () => messages(space, "chat", limit + 1, user),
  });
  const settingsQuery = useQuery({
    queryKey: ["core", "conversation_settings", space],
    queryFn: () => getConversationSettings(space),
  });
  const prefsQuery = useQuery({
    queryKey: ["core", "user_chat_prefs", space, user],
    queryFn: () => getUserChatPreferences(space, user),
  });
  const themesQuery = useQuery({
    queryKey: ["chat-themes"],
    queryFn: loadAvailableThemes,
    staleTime: 60000,
  });
  const e2eeQuery = useQuery({
    queryKey: ["core", "conversation_keys", space, user],
    queryFn: () => publishAndReadKeys(space, user),
  });

  const settings = settingsQuery.data ?? {
    workspace_id: space,
    shared_theme_id: "cotton-candy",
    shared_theme_version: 1,
    disappear_seconds: null,
    disappear_mode: "off" as const,
  };
  const prefs = prefsQuery.data ?? {
    user_id: user,
    workspace_id: space,
    personal_theme_id: null,
    use_shared_theme: true,
    read_receipts: true,
    online_status: true,
    nudge_enabled: true,
    notification_preview: true,
    privacy_blur: false,
  };
  const themes = themesQuery.data ?? BUILTIN_CHAT_THEMES;
  const e2ee: E2EEState = e2eeQuery.data ?? {
    supported: true,
    ready: false,
    myFingerprint: "",
    partnerFingerprint: null,
    safetyCode: null,
    verified: false,
    keyChanged: false,
    partnerPublicJwk: null,
  };

  const activeThemeId = prefs.use_shared_theme
    ? settings.shared_theme_id
    : prefs.personal_theme_id || settings.shared_theme_id;
  const activeTheme: ChatTheme =
    themes.find((t) => t.id === activeThemeId) ?? themes[0];

  const { partnerOnline, partnerTyping, notifyTyping } = useChatPresence(
    space,
    user,
    prefs.online_status,
  );

  // Decrypt encrypted messages & attachments client-side
  useEffect(() => {
    const items = feed.data ?? [];
    if (!items.length) return;
    let cancelled = false;
    async function run() {
      const textMap: Record<string, string> = {};
      const attMap: Record<string, string> = {};
      for (const msg of items) {
        if (msg.encrypted && msg.body.trim()) {
          const res = await decryptFromPartner(
            space,
            user,
            e2ee.partnerPublicJwk,
            msg.body,
          );
          textMap[msg.id] = res.text;
        }
        if (
          msg.attachment &&
          "encrypted" in msg.attachment &&
          msg.attachment.encrypted &&
          "data" in msg.attachment
        ) {
          const res = await decryptFromPartner(
            space,
            user,
            e2ee.partnerPublicJwk,
            msg.attachment.data,
          );
          if (res.decrypted) attMap[msg.id] = res.text;
        }
      }
      if (!cancelled) {
        setDecrypted(textMap);
        setDecryptedAttData(attMap);
      }
    }
    void run();
    return () => {
      cancelled = true;
    };
  }, [feed.data, e2ee.partnerPublicJwk, space, user]);

  // Mark incoming messages read & handle disappearing-on-leave cleanup
  useEffect(() => {
    const hasUnread = (feed.data ?? []).some(
      (m) => m.sender !== user && !m.read_at,
    );
    if (hasUnread) {
      void markConversationRead(space, user, prefs.read_receipts).then(() =>
        client.invalidateQueries({ queryKey: ["core", "messages", space] }),
      );
    }
  }, [feed.data, space, user, prefs.read_receipts, client]);

  useEffect(() => {
    const cleanup = () => void purgeOnLeaveMessages(space, user);
    window.addEventListener("pagehide", cleanup);
    return () => {
      window.removeEventListener("pagehide", cleanup);
      cleanup();
    };
  }, [space, user]);

  // Optional privacy blur when tab loses focus
  useEffect(() => {
    if (!prefs.privacy_blur) {
      setWindowBlurred(false);
      return;
    }
    const onVis = () => setWindowBlurred(document.hidden);
    const onBlur = () => setWindowBlurred(true);
    const onFocus = () => setWindowBlurred(false);
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("blur", onBlur);
    window.addEventListener("focus", onFocus);
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("focus", onFocus);
    };
  }, [prefs.privacy_blur]);

  // Close contextual menus on outside click
  useEffect(() => {
    if (!menuId && !reactId) return;
    function close(e: MouseEvent) {
      const target = e.target as HTMLElement | null;
      if (!target?.closest(".chat-bubble-actions")) {
        setMenuId(null);
        setReactId(null);
      }
    }
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [menuId, reactId]);

  const ordered = useMemo(() => {
    const list = [...(feed.data ?? [])].slice(0, limit).reverse();
    if (!searchQuery.trim()) return list;
    const q = searchQuery.trim().toLowerCase();
    return list.filter((m) => {
      const body = (m.encrypted ? decrypted[m.id] ?? "" : m.body).toLowerCase();
      return body.includes(q);
    });
  }, [feed.data, limit, searchQuery, decrypted]);

  const pinnedMessages = useMemo(
    () => (feed.data ?? []).filter((m) => m.pinned),
    [feed.data],
  );

  // Scroll to bottom when new messages arrive
  useEffect(() => {
    const el = feedRef.current;
    if (el && !searchQuery) {
      el.scrollTop = el.scrollHeight;
    }
  }, [ordered.length, partnerTyping, searchQuery]);

  const refreshMessages = () =>
    client.invalidateQueries({ queryKey: ["core", "messages", space] });

  function bodyOf(m: Message) {
    if (m.encrypted) return decrypted[m.id] ?? "Decrypting…";
    return m.body;
  }

  async function handleSendText(plain: string) {
    setSending(true);
    setError("");
    try {
      const canEncrypt = e2ee.ready && Boolean(e2ee.partnerPublicJwk);
      const payload =
        canEncrypt && e2ee.partnerPublicJwk
          ? await encryptForPartner(space, user, e2ee.partnerPublicJwk, plain)
          : plain;
      await sendRichMessage(space, user, "chat", payload, {
        replyTo: replyTo?.message.id ?? null,
        encrypted: canEncrypt,
        disappearSeconds:
          settings.disappear_mode === "after_read"
            ? settings.disappear_seconds
            : null,
      });
      setReplyTo(null);
      await refreshMessages();
    } catch (err) {
      setError(coreError(err));
    } finally {
      setSending(false);
    }
  }

  async function handleSendAttachment(
    attachment: MessageAttachment,
    caption: string,
  ) {
    setSending(true);
    setError("");
    try {
      const canEncrypt = e2ee.ready && Boolean(e2ee.partnerPublicJwk);
      let finalAttachment: MessageAttachment = attachment;
      if (
        canEncrypt &&
        e2ee.partnerPublicJwk &&
        "data" in attachment &&
        attachment.data
      ) {
        const encryptedData = await encryptForPartner(
          space,
          user,
          e2ee.partnerPublicJwk,
          attachment.data,
        );
        finalAttachment = {
          ...attachment,
          data: encryptedData,
          encrypted: true,
        };
      }
      const payload =
        caption && canEncrypt && e2ee.partnerPublicJwk
          ? await encryptForPartner(space, user, e2ee.partnerPublicJwk, caption)
          : caption;
      await sendRichMessage(space, user, "chat", payload, {
        replyTo: replyTo?.message.id ?? null,
        attachment: finalAttachment,
        encrypted: Boolean(payload) && canEncrypt,
        disappearSeconds:
          settings.disappear_mode === "after_read"
            ? settings.disappear_seconds
            : null,
      });
      setReplyTo(null);
      await refreshMessages();
    } catch (err) {
      setError(coreError(err));
    } finally {
      setSending(false);
    }
  }

  async function handleSaveEdit(id: string, plain: string) {
    setSending(true);
    setError("");
    try {
      const canEncrypt = e2ee.ready && Boolean(e2ee.partnerPublicJwk);
      const payload =
        canEncrypt && e2ee.partnerPublicJwk
          ? await encryptForPartner(space, user, e2ee.partnerPublicJwk, plain)
          : plain;
      await editMessage(space, user, id, payload, canEncrypt);
      setEditing(null);
      await refreshMessages();
    } catch (err) {
      setError(coreError(err));
    } finally {
      setSending(false);
    }
  }

  return (
    <section
      className={`chat-workspace pattern-${activeTheme.tokens.pattern}${activeTheme.tokens.isDark ? " is-dark" : ""}`}
      style={themeStyleVars(activeTheme)}
      aria-label={`Conversation with ${partner}`}
    >
      <header className="chat-conv-header">
        <div className="chat-conv-peer">
          <span className="chat-peer-avatar">
            {partnerAvatar ? (
              <img src={partnerAvatar} alt={partner} />
            ) : (
              partner[0]?.toUpperCase() || "P"
            )}
          </span>
          <div>
            <div className="chat-peer-row">
              <strong>{partner}</strong>
              {e2ee.ready && (
                <span
                  className="chat-e2ee-badge"
                  title="End-to-end encrypted with ECDH P-256 & AES-256-GCM"
                >
                  <Lock size={11} />
                  {e2ee.verified ? "Verified" : "Encrypted"}
                </span>
              )}
            </div>
            <div className="chat-peer-sub">
              {partnerTyping ? (
                <span className="chat-presence-typing">Typing…</span>
              ) : partnerOnline ? (
                <span className="chat-presence-online">
                  <b /> Online
                </span>
              ) : (
                <span>Private conversation</span>
              )}
              {settings.disappear_mode !== "off" && (
                <span className="chat-disappear-pill">· Disappearing on</span>
              )}
            </div>
          </div>
        </div>

        <div className="chat-conv-actions">
          {prefs.nudge_enabled && (
            <button
              type="button"
              className="chat-header-pill"
              title="Send a Thinking of You alert"
              onClick={async () => {
                setNudgeNote("");
                try {
                  await sendMessage(space, user, "nudge", "Thinking of you");
                  await refreshMessages();
                  setNudgeNote("Sent ♥");
                  window.setTimeout(() => setNudgeNote(""), 2500);
                } catch (err) {
                  setNudgeNote(coreError(err));
                }
              }}
            >
              <Heart size={15} />
              <span className="hide-sm">
                {nudgeNote || "Thinking of You"}
              </span>
            </button>
          )}
          <button
            type="button"
            className="chat-icon-btn"
            aria-label="Search messages"
            aria-pressed={searchOpen}
            onClick={() => {
              setSearchOpen((s) => !s);
              if (searchOpen) setSearchQuery("");
            }}
          >
            <Search size={17} />
          </button>
          <button
            type="button"
            className="chat-icon-btn"
            aria-label="Chat themes"
            onClick={() => setDrawer("theme")}
          >
            <Palette size={17} />
          </button>
          <button
            type="button"
            className="chat-icon-btn"
            aria-label="Privacy center"
            onClick={() => setDrawer("privacy")}
          >
            <Shield size={17} />
          </button>
        </div>
      </header>

      {searchOpen && (
        <div className="chat-search-bar">
          <Search size={15} />
          <input
            type="search"
            aria-label="Search conversation"
            placeholder="Search messages…"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            autoFocus
          />
          {searchQuery && (
            <button
              type="button"
              className="chat-icon-btn"
              aria-label="Clear search"
              onClick={() => setSearchQuery("")}
            >
              <X size={14} />
            </button>
          )}
        </div>
      )}

      {pinnedMessages.length > 0 && (
        <div className="chat-pinned-bar">
          <button
            type="button"
            className="chat-pinned-toggle"
            onClick={() => setShowPinned((p) => !p)}
          >
            <Pin size={13} />
            <span>
              {pinnedMessages.length} pinned{" "}
              {pinnedMessages.length === 1 ? "message" : "messages"}
            </span>
          </button>
          {showPinned && (
            <div className="chat-pinned-list">
              {pinnedMessages.map((pm) => (
                <div key={pm.id} className="chat-pinned-item">
                  <span>{bodyOf(pm) || "Attachment"}</span>
                  <button
                    type="button"
                    aria-label="Unpin message"
                    onClick={() =>
                      void pinMessage(space, pm.id, false).then(refreshMessages)
                    }
                  >
                    <X size={13} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="chat-feed-wrap">
        <div
          ref={feedRef}
          className={`chat-scroll-feed${windowBlurred ? " blurred" : ""}`}
          aria-label="Conversation"
          aria-live="polite"
        >
          <div className="chat-e2ee-banner">
            <Lock size={12} />
            <span>
              {e2ee.ready
                ? "Private conversation · End-to-end encrypted"
                : "Private conversation"}
            </span>
          </div>

          {feed.isPending && (
            <p className="chat-state-note">Opening conversation…</p>
          )}
          {feed.isError && (
            <p className="chat-state-note" role="alert">
              Conversation could not load.{" "}
              <button
                type="button"
                className="plain"
                onClick={() => feed.refetch()}
              >
                Try again
              </button>
            </p>
          )}
          {!feed.isPending && ordered.length === 0 && (
            <div className="chat-empty-state">
              <MessageCircle size={26} />
              <p>
                {searchQuery
                  ? "No messages match your search."
                  : "Start with a little hello."}
              </p>
            </div>
          )}
          {(feed.data?.length ?? 0) > limit && (
            <button
              type="button"
              className="chat-load-more"
              onClick={() => setLimit((l) => l + 30)}
            >
              Load older messages
            </button>
          )}

          {ordered.map((message, index) => {
            const own = message.sender === user;
            const prev = ordered[index - 1];
            const next = ordered[index + 1];
            const showDate =
              !prev ||
              new Date(prev.created_at).toDateString() !==
                new Date(message.created_at).toDateString();
            const groupedPrev =
              prev &&
              prev.sender === message.sender &&
              !showDate &&
              Date.parse(message.created_at) - Date.parse(prev.created_at) <
                180000;
            const groupedNext =
              next &&
              next.sender === message.sender &&
              Date.parse(next.created_at) - Date.parse(message.created_at) <
                180000;

            const replyMsg = message.reply_to
              ? feed.data?.find((m) => m.id === message.reply_to)
              : null;
            const textBody = bodyOf(message);
            const att = message.attachment;
            const attSrc =
              att && "encrypted" in att && att.encrypted
                ? decryptedAttData[message.id] ?? ""
                : att && "data" in att
                  ? att.data
                  : "";
            const reactionEntries = Object.entries(
              message.reactions ?? {},
            ).filter(([, users]) => users.length > 0);

            return (
              <div key={message.id}>
                {showDate && (
                  <div className="chat-date-sep">
                    <span>{formatDayHeading(message.created_at)}</span>
                  </div>
                )}

                <motion.div
                  className={`chat-msg-row${own ? " own" : ""}${groupedPrev ? " grouped-prev" : ""}${groupedNext ? " grouped-next" : ""}`}
                  initial={reduce ? false : { opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: reduce ? 0 : 0.16 }}
                >
                  {!own && !groupedNext && (
                    <span className="chat-row-avatar" aria-hidden="true">
                      {partnerAvatar ? (
                        <img src={partnerAvatar} alt="" />
                      ) : (
                        partner[0]?.toUpperCase() || "P"
                      )}
                    </span>
                  )}
                  {!own && groupedNext && <span className="chat-row-spacer" />}

                  <div className="chat-bubble-cluster">
                    <div
                      className={`chat-bubble-v2${own ? " own" : " peer"}${att?.type === "sticker" ? " sticker-only" : ""}`}
                    >
                      {replyMsg && (
                        <div className="chat-reply-quote">
                          <strong>
                            {replyMsg.sender === user ? "You" : partner}
                          </strong>
                          <span>{bodyOf(replyMsg) || "Attachment"}</span>
                        </div>
                      )}

                      {att?.type === "sticker" && (
                        <ChatSticker id={att.stickerId} size={96} />
                      )}

                      {att?.type === "image" && attSrc && (
                        <button
                          type="button"
                          className="chat-att-image-btn"
                          onClick={() => setPhotoPreview(attSrc)}
                        >
                          <img
                            src={attSrc}
                            alt={att.name || "Shared photo"}
                            className="chat-att-image"
                          />
                        </button>
                      )}

                      {att?.type === "file" && attSrc && (
                        <a
                          href={attSrc}
                          download={att.name}
                          className="chat-att-file"
                        >
                          <FileText size={16} />
                          <div>
                            <strong>{att.name}</strong>
                            <small>{Math.ceil(att.size / 1024)} KB</small>
                          </div>
                          <Download size={14} />
                        </a>
                      )}

                      {att?.type === "voice" && attSrc && (
                        <VoicePlayer
                          duration={att.duration}
                          peaks={att.peaks}
                          src={attSrc}
                        />
                      )}

                      {textBody.trim() && (
                        <p className="chat-bubble-text">{textBody}</p>
                      )}

                      {!groupedNext && (
                        <div className="chat-bubble-meta">
                          {message.pinned && <Pin size={10} />}
                          {message.edited_at && <span>edited</span>}
                          <time dateTime={message.created_at}>
                            {new Date(message.created_at).toLocaleTimeString(
                              [],
                              { hour: "numeric", minute: "2-digit" },
                            )}
                          </time>
                          {own &&
                            (message.read_at && prefs.read_receipts ? (
                              <CheckCheck size={12} aria-label="Read" />
                            ) : (
                              <Check size={12} aria-label="Sent" />
                            ))}
                        </div>
                      )}

                      {reactionEntries.length > 0 && (
                        <div className="chat-reactions-bar">
                          {reactionEntries.map(([emoji, users]) => (
                            <button
                              key={emoji}
                              type="button"
                              className={`chat-reaction-pill${users.includes(user) ? " mine" : ""}`}
                              onClick={() =>
                                void toggleReaction(
                                  space,
                                  user,
                                  message.id,
                                  emoji,
                                ).then(refreshMessages)
                              }
                            >
                              {emoji} {users.length}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="chat-bubble-actions">
                      <button
                        type="button"
                        className="chat-msg-action-btn"
                        aria-label="React to message"
                        onClick={() =>
                          setReactId((r) =>
                            r === message.id ? null : message.id,
                          )
                        }
                      >
                        <SmilePlus size={14} />
                      </button>
                      <button
                        type="button"
                        className="chat-msg-action-btn"
                        aria-label="Message options"
                        aria-expanded={menuId === message.id}
                        onClick={() =>
                          setMenuId((m) =>
                            m === message.id ? null : message.id,
                          )
                        }
                      >
                        <MoreHorizontal size={14} />
                      </button>

                      {reactId === message.id && (
                        <div className="chat-quick-react" role="menu">
                          {QUICK_REACTIONS.map((em) => (
                            <button
                              key={em}
                              type="button"
                              onClick={() => {
                                setReactId(null);
                                void toggleReaction(
                                  space,
                                  user,
                                  message.id,
                                  em,
                                ).then(refreshMessages);
                              }}
                            >
                              {em}
                            </button>
                          ))}
                        </div>
                      )}

                      {menuId === message.id && (
                        <div className="chat-msg-menu" role="menu">
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setMenuId(null);
                              setEditing(null);
                              setReplyTo({
                                message,
                                preview: textBody || "Attachment",
                              });
                            }}
                          >
                            <Reply size={13} /> Reply
                          </button>
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setMenuId(null);
                              void pinMessage(
                                space,
                                message.id,
                                !message.pinned,
                              ).then(refreshMessages);
                            }}
                          >
                            <Pin size={13} />{" "}
                            {message.pinned ? "Unpin" : "Pin message"}
                          </button>
                          {own && textBody.trim() && (
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setMenuId(null);
                                setReplyTo(null);
                                setEditing({ message, text: textBody });
                              }}
                            >
                              <Pencil size={13} /> Edit
                            </button>
                          )}
                          <button
                            type="button"
                            role="menuitem"
                            className="danger"
                            aria-label="Delete for me"
                            onClick={async () => {
                              setMenuId(null);
                              try {
                                await deleteMessageForMe(
                                  space,
                                  user,
                                  message.id,
                                );
                                await refreshMessages();
                              } catch (e) {
                                setError(coreError(e));
                              }
                            }}
                          >
                            <Trash2 size={13} /> Delete for me
                          </button>
                          {own && (
                            <button
                              type="button"
                              role="menuitem"
                              className="danger"
                              aria-label="Delete for both"
                              onClick={async () => {
                                setMenuId(null);
                                try {
                                  await deleteMessage(space, message.id);
                                  await refreshMessages();
                                } catch (e) {
                                  setError(coreError(e));
                                }
                              }}
                            >
                              <Trash2 size={13} /> Delete for both
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </motion.div>
              </div>
            );
          })}

          {partnerTyping && (
            <div className="chat-typing-row" aria-live="polite">
              <div className="chat-typing-dots">
                <span />
                <span />
                <span />
              </div>
              <small>Typing…</small>
            </div>
          )}
        </div>

        {windowBlurred && (
          <div className="chat-privacy-overlay">
            <EyeOff size={24} />
            <strong>Conversation hidden</strong>
            <p>Focus this window to view messages.</p>
          </div>
        )}
      </div>

      {error && (
        <p role="alert" className="chat-error-bar">
          {error}
        </p>
      )}

      <ChatComposer
        partner={partner}
        replyTo={replyTo}
        editing={editing}
        sending={sending}
        onClearReply={() => setReplyTo(null)}
        onCancelEdit={() => setEditing(null)}
        onTyping={notifyTyping}
        onSendText={handleSendText}
        onSendAttachment={handleSendAttachment}
        onSaveEdit={handleSaveEdit}
        onError={setError}
      />

      {drawer === "theme" && (
        <ChatThemeDrawer
          themes={themes}
          activeTheme={activeTheme}
          useSharedTheme={prefs.use_shared_theme}
          sharedThemeId={settings.shared_theme_id}
          personalThemeId={prefs.personal_theme_id}
          onToggleScope={async (useShared) => {
            await updateUserChatPreferences(space, user, {
              use_shared_theme: useShared,
            });
            await client.invalidateQueries({
              queryKey: ["core", "user_chat_prefs", space, user],
            });
          }}
          onSelectTheme={async (theme, scope) => {
            if (scope === "shared") {
              await updateConversationSettings(space, user, {
                shared_theme_id: theme.id,
                shared_theme_version: theme.version,
              });
              await updateUserChatPreferences(space, user, {
                use_shared_theme: true,
              });
            } else {
              await updateUserChatPreferences(space, user, {
                personal_theme_id: theme.id,
                use_shared_theme: false,
              });
            }
            await Promise.all([
              client.invalidateQueries({
                queryKey: ["core", "conversation_settings", space],
              }),
              client.invalidateQueries({
                queryKey: ["core", "user_chat_prefs", space, user],
              }),
            ]);
          }}
          onClose={() => setDrawer("none")}
        />
      )}

      {drawer === "privacy" && (
        <ChatPrivacyDrawer
          partner={partner}
          e2ee={e2ee}
          settings={settings}
          prefs={prefs}
          onVerifyPartner={(verified) => {
            if (e2ee.partnerFingerprint) {
              setPartnerVerified(
                space,
                user,
                e2ee.partnerFingerprint,
                verified,
              );
              void client.invalidateQueries({
                queryKey: ["core", "conversation_keys", space, user],
              });
            }
          }}
          onChangeDisappear={async (mode, seconds) => {
            await updateConversationSettings(space, user, {
              disappear_mode: mode,
              disappear_seconds: seconds,
            });
            await client.invalidateQueries({
              queryKey: ["core", "conversation_settings", space],
            });
          }}
          onUpdatePrefs={async (patch) => {
            await updateUserChatPreferences(space, user, patch);
            await client.invalidateQueries({
              queryKey: ["core", "user_chat_prefs", space, user],
            });
          }}
          onOpenSafety={() => openPanel("space")}
          onClose={() => setDrawer("none")}
        />
      )}

      {photoPreview && (
        <div
          className="tl-lightbox-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Photo preview"
          onClick={() => setPhotoPreview(null)}
        >
          <div className="chat-photo-modal">
            <button
              type="button"
              className="tl-lightbox-close"
              aria-label="Close photo"
              onClick={() => setPhotoPreview(null)}
            >
              <X size={18} />
            </button>
            <img src={photoPreview} alt="Shared attachment" />
          </div>
        </div>
      )}
    </section>
  );
}

export function Conversation({
  space,
  user,
  partner,
  kind = "chat",
}: CoupleProps & { kind?: "chat" | "room" }) {
  const [input, setInput] = useState("");
  const [limit, setLimit] = useState(30);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const client = useQueryClient();
  useCoreEvents(space, "messages");
  const feed = useQuery({
    queryKey: ["core", "messages", space, user, kind, limit],
    queryFn: () => messages(space, kind, limit + 1),
  });
  const refresh = () =>
    client.invalidateQueries({ queryKey: ["core", "messages", space] });
  return (
    <div className="core-card">
      <div className="chat-feed" aria-label="Conversation" aria-live="polite">
        {feed.isPending && <p>Opening conversation…</p>}
        {feed.isError && (
          <p role="alert">
            Conversation could not load.{" "}
            <button className="plain" onClick={() => feed.refetch()}>
              Try again
            </button>
          </p>
        )}
        {feed.data?.length === 0 && (
          <div className="core-empty">
            <MessageCircle />
            <p>Start with a little hello.</p>
          </div>
        )}
        {(feed.data?.length ?? 0) > limit && (
          <button className="plain" onClick={() => setLimit(limit + 30)}>
            Load older messages
          </button>
        )}
        {feed.data
          ?.slice(0, limit)
          .reverse()
          .map((message) => (
            <div
              key={message.id}
              className={message.sender === user ? "chat-row own" : "chat-row"}
            >
              <div className="chat-bubble">
                <strong>{message.sender === user ? "You" : partner}</strong>
                <p>{message.body}</p>
                <time dateTime={message.created_at}>
                  {new Date(message.created_at).toLocaleString([], {
                    month: "short",
                    day: "numeric",
                    hour: "numeric",
                    minute: "2-digit",
                  })}
                </time>
              </div>
              {message.sender === user && (
                <button
                  aria-label="Delete message"
                  onClick={async () => {
                    try {
                      await deleteMessage(space, message.id);
                      await refresh();
                    } catch (e) {
                      setError(coreError(e));
                    }
                  }}
                >
                  <Trash2 size={16} />
                </button>
              )}
            </div>
          ))}
      </div>
      <form
        className="chat-form"
        onSubmit={async (e) => {
          e.preventDefault();
          if (sending || !input.trim()) return;
          setSending(true);
          setError("");
          try {
            await sendMessage(space, user, kind, input);
            setInput("");
            await refresh();
          } catch (e) {
            setError(coreError(e));
          } finally {
            setSending(false);
          }
        }}
      >
        <input
          aria-label="Message"
          placeholder="Write a message…"
          value={input}
          maxLength={2000}
          onChange={(e) => setInput(e.target.value)}
          readOnly={sending}
        />
        <button className="dark" disabled={sending || !input.trim()}>
          <Send size={16} /> Send
        </button>
      </form>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
    </div>
  );
}
