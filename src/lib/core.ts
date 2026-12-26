import {
  followsVideoTimeline,
  localTabShareIsActive,
  localCoreKey,
} from "./playbackMode";
import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { db } from "./data";

export type MessageAttachment =
  | { type: "sticker"; stickerId: string }
  | { type: "image"; name: string; data: string; encrypted?: boolean }
  | {
      type: "file";
      name: string;
      mime: string;
      size: number;
      data: string;
      encrypted?: boolean;
    }
  | {
      type: "voice";
      duration: number;
      peaks: number[];
      data: string;
      encrypted?: boolean;
    };

export interface Message {
  id: string;
  workspace_id: string;
  sender: string;
  kind: "chat" | "room" | "nudge";
  body: string;
  created_at: string;
  reply_to?: string | null;
  edited_at?: string | null;
  expires_at?: string | null;
  disappear_seconds?: number | null;
  read_at?: string | null;
  reactions?: Record<string, string[]>;
  attachment?: MessageAttachment | null;
  pinned?: boolean;
  encrypted?: boolean;
}

export type DisappearMode = "off" | "on_leave" | "after_read";

export interface ConversationSettings {
  workspace_id: string;
  shared_theme_id: string;
  shared_theme_version: number;
  disappear_seconds: number | null;
  disappear_mode: DisappearMode;
  updated_by?: string | null;
  updated_at?: string;
}

export interface UserChatPreferences {
  user_id: string;
  workspace_id: string;
  personal_theme_id: string | null;
  use_shared_theme: boolean;
  read_receipts: boolean;
  online_status: boolean;
  nudge_enabled: boolean;
  notification_preview: boolean;
  privacy_blur: boolean;
}
export interface WatchState {
  workspace_id: string;
  media: string;
  position: number;
  playing: boolean;
  revision: number;
  updated_at: string;
  invited_by?: string | null;
  invite_status?: "pending" | "accepted" | "declined" | null;
}
export interface WatchItem {
  id: string;
  workspace_id: string;
  title: string;
  media: string;
  created_at: string;
}
interface CoreData {
  messages: Message[];
  room?: WatchState;
  list: WatchItem[];
}
const read = (space: string): CoreData =>
  JSON.parse(
    localStorage.getItem(localCoreKey(space)) || '{"messages":[],"list":[]}',
  );
const save = (space: string, value: CoreData) =>
  localStorage.setItem(localCoreKey(space), JSON.stringify(value));
export const emptyRoom = (space: string): WatchState => ({
  workspace_id: space,
  media: "",
  position: 0,
  playing: false,
  revision: 0,
  updated_at: new Date().toISOString(),
});

const listeners = new Map<
  string,
  { callbacks: Set<() => void>; close: () => void }
>();

export function useCoreEvents(
  space: string,
  table:
    | "messages"
    | "watch_rooms"
    | "tab_shares"
    | "watchlists"
    | "relationship_entries"
    | "question_answers"
    | "conversation_settings"
    | "conversation_keys",
) {
  const client = useQueryClient();
  useEffect(() => {
    if (!space) return;
    const refresh = () =>
      void client.invalidateQueries({ queryKey: ["core", table, space] });
    if (!db) {
      const listener = (e: StorageEvent) => {
        if (
          e.key === localCoreKey(space) ||
          (e.key === "usoo.tab-share." + space && table === "tab_shares") ||
          (e.key === "usoo.relationship" && table === "question_answers") ||
          (e.key === "usoo.chat.settings." + space &&
            table === "conversation_settings") ||
          (e.key === "usoo.e2ee.space." + space && table === "conversation_keys")
        )
          refresh();
      };
      window.addEventListener("storage", listener);
      return () => window.removeEventListener("storage", listener);
    }
    const connection = db;
    const topic = `core:${table}:${space}`;
    function onChange() {
      refresh();
      void client.invalidateQueries({ queryKey: ["home"] });
    }
    let subscription = listeners.get(topic);
    if (!subscription) {
      const callbacks = new Set<() => void>();
      const broadcast = () => callbacks.forEach((callback) => callback());
      const channel = connection
        .channel(topic, { config: { private: true } })
        .on("broadcast", { event: "changed" }, broadcast)
        .subscribe((status) => {
          if (status === "SUBSCRIBED") broadcast();
        });
      subscription = {
        callbacks,
        close: () => {
          void connection.removeChannel(channel);
        },
      };
      listeners.set(topic, subscription);
    }
    const active = subscription;
    active.callbacks.add(onChange);
    return () => {
      active.callbacks.delete(onChange);
      if (!active.callbacks.size) {
        active.close();
        listeners.delete(topic);
      }
    };
  }, [client, space, table]);
}
const hiddenKey = (space: string, user: string) =>
  `usoo.chat.hidden.${space}.${user}`;

function readHiddenIds(space: string, user?: string): Set<string> {
  if (!user) return new Set();
  try {
    return new Set(
      JSON.parse(localStorage.getItem(hiddenKey(space, user)) || "[]") as string[],
    );
  } catch {
    return new Set();
  }
}

export async function messages(
  space: string,
  kind: Message["kind"],
  limit: number,
  viewer?: string,
) {
  if (!db) {
    const data = read(space);
    const now = Date.now();
    const active = data.messages.filter(
      (m) => !m.expires_at || Date.parse(m.expires_at) > now,
    );
    if (active.length !== data.messages.length) {
      data.messages = active;
      save(space, data);
    }
    const hidden = readHiddenIds(space, viewer);
    return active
      .filter((m) => m.kind === kind && !hidden.has(m.id))
      .slice(0, limit);
  }
  await db.rpc("purge_expired_messages", { space });
  const { data, error } = await db
    .from("messages")
    .select("*")
    .eq("workspace_id", space)
    .eq("kind", kind)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(limit);
  if (error) throw error;
  if (!viewer) return data as Message[];
  const { data: hiddenRows } = await db
    .from("message_deletions")
    .select("message_id")
    .eq("workspace_id", space)
    .eq("user_id", viewer);
  const hidden = new Set(
    (hiddenRows ?? []).map((r: { message_id: string }) => r.message_id),
  );
  return (data as Message[]).filter((m) => !hidden.has(m.id));
}
export async function sendMessage(
  space: string,
  sender: string,
  kind: Message["kind"],
  input: string,
) {
  return sendRichMessage(space, sender, kind, input);
}

export async function sendRichMessage(
  space: string,
  sender: string,
  kind: Message["kind"],
  input: string,
  options?: {
    replyTo?: string | null;
    attachment?: MessageAttachment | null;
    encrypted?: boolean;
    disappearSeconds?: number | null;
  },
) {
  const body = input.trim();
  const hasAttachment = Boolean(options?.attachment);
  if ((!body && !hasAttachment) || body.length > 8000)
    throw Error("Enter a message between 1 and 2,000 characters.");
  if (db) {
    const { error } = await db.rpc("send_rich_message", {
      space,
      category: kind,
      content: body || " ",
      reply_id: options?.replyTo ?? null,
      attachment_data: options?.attachment ?? null,
      is_encrypted: Boolean(options?.encrypted),
      ttl_seconds: options?.disappearSeconds ?? null,
    });
    if (error) throw error;
    return;
  }
  const data = read(space);
  const recent = data.messages.filter(
    (m) =>
      m.sender === sender &&
      m.kind === kind &&
      Date.now() - Date.parse(m.created_at) <
        (kind === "nudge" ? 60000 : 10000),
  );
  if (recent.length >= (kind === "nudge" ? 1 : 15))
    throw Error("Please wait before sending another message.");
  data.messages.unshift({
    id: crypto.randomUUID(),
    workspace_id: space,
    sender,
    kind,
    body,
    created_at: new Date().toISOString(),
    reply_to: options?.replyTo ?? null,
    attachment: options?.attachment ?? null,
    encrypted: Boolean(options?.encrypted),
    disappear_seconds: options?.disappearSeconds ?? null,
    reactions: {},
    pinned: false,
  });
  save(space, data);
}

export async function editMessage(
  space: string,
  sender: string,
  id: string,
  input: string,
  encrypted = false,
) {
  const body = input.trim();
  if (!body || body.length > 8000)
    throw Error("Enter a message between 1 and 2,000 characters.");
  if (db) {
    const { error } = await db.rpc("edit_core_message", {
      space,
      message_id: id,
      content: body,
    });
    if (error) throw error;
    return;
  }
  const data = read(space);
  data.messages = data.messages.map((m) =>
    m.id === id && m.sender === sender
      ? { ...m, body, encrypted, edited_at: new Date().toISOString() }
      : m,
  );
  save(space, data);
}

export async function toggleReaction(
  space: string,
  user: string,
  id: string,
  emoji: string,
) {
  if (db) {
    const { error } = await db.rpc("toggle_message_reaction", {
      space,
      message_id: id,
      emoji,
    });
    if (error) throw error;
    return;
  }
  const data = read(space);
  data.messages = data.messages.map((m) => {
    if (m.id !== id) return m;
    const reactions = { ...(m.reactions ?? {}) };
    const list = new Set(reactions[emoji] ?? []);
    if (list.has(user)) list.delete(user);
    else list.add(user);
    reactions[emoji] = [...list];
    return { ...m, reactions };
  });
  save(space, data);
}

export async function pinMessage(space: string, id: string, state: boolean) {
  if (db) {
    const { error } = await db.rpc("pin_core_message", {
      space,
      message_id: id,
      state,
    });
    if (error) throw error;
    return;
  }
  const data = read(space);
  data.messages = data.messages.map((m) =>
    m.id === id ? { ...m, pinned: state } : m,
  );
  save(space, data);
}

export async function markConversationRead(
  space: string,
  user: string,
  sendReceipt: boolean,
) {
  if (!sendReceipt) return;
  if (db) {
    await db.rpc("mark_messages_read", { space });
    return;
  }
  const data = read(space);
  const now = Date.now();
  let changed = false;
  data.messages = data.messages.map((m) => {
    if (m.sender !== user && m.kind === "chat" && !m.read_at) {
      changed = true;
      const expires_at =
        m.disappear_seconds && m.disappear_seconds > 0 && !m.expires_at
          ? new Date(now + m.disappear_seconds * 1000).toISOString()
          : m.expires_at;
      return { ...m, read_at: new Date(now).toISOString(), expires_at };
    }
    return m;
  });
  if (changed) save(space, data);
}

export async function purgeOnLeaveMessages(space: string, user: string) {
  if (db) {
    const { data: settings } = await db
      .from("conversation_settings")
      .select("disappear_mode")
      .eq("workspace_id", space)
      .maybeSingle();
    if (settings?.disappear_mode === "on_leave") {
      await db
        .from("messages")
        .delete()
        .eq("workspace_id", space)
        .eq("kind", "chat")
        .not("read_at", "is", null);
    }
    return;
  }
  const settings = await getConversationSettings(space);
  if (settings.disappear_mode !== "on_leave") return;
  const data = read(space);
  const kept = data.messages.filter(
    (m) => !(m.kind === "chat" && m.sender !== user && m.read_at),
  );
  if (kept.length !== data.messages.length) {
    data.messages = kept;
    save(space, data);
  }
}

export async function getConversationSettings(
  space: string,
): Promise<ConversationSettings> {
  const fallback: ConversationSettings = {
    workspace_id: space,
    shared_theme_id: "cotton-candy",
    shared_theme_version: 1,
    disappear_seconds: null,
    disappear_mode: "off",
  };
  if (!db) {
    const raw = localStorage.getItem("usoo.chat.settings." + space);
    return raw ? { ...fallback, ...JSON.parse(raw) } : fallback;
  }
  const { data } = await db
    .from("conversation_settings")
    .select("*")
    .eq("workspace_id", space)
    .maybeSingle();
  return (data as ConversationSettings | null) ?? fallback;
}

export async function updateConversationSettings(
  space: string,
  user: string,
  patch: Partial<
    Pick<
      ConversationSettings,
      | "shared_theme_id"
      | "shared_theme_version"
      | "disappear_seconds"
      | "disappear_mode"
    >
  >,
) {
  const current = await getConversationSettings(space);
  const next: ConversationSettings = {
    ...current,
    ...patch,
    workspace_id: space,
    updated_by: user,
    updated_at: new Date().toISOString(),
  };
  if (!db) {
    localStorage.setItem("usoo.chat.settings." + space, JSON.stringify(next));
    return next;
  }
  const { error } = await db.from("conversation_settings").upsert(next);
  if (error) throw error;
  return next;
}

export async function getUserChatPreferences(
  space: string,
  user: string,
): Promise<UserChatPreferences> {
  const fallback: UserChatPreferences = {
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
  if (!db) {
    const raw = localStorage.getItem(`usoo.chat.prefs.${space}.${user}`);
    return raw ? { ...fallback, ...JSON.parse(raw) } : fallback;
  }
  const { data } = await db
    .from("user_chat_preferences")
    .select("*")
    .eq("workspace_id", space)
    .eq("user_id", user)
    .maybeSingle();
  return (data as UserChatPreferences | null) ?? fallback;
}

export async function updateUserChatPreferences(
  space: string,
  user: string,
  patch: Partial<
    Pick<
      UserChatPreferences,
      | "personal_theme_id"
      | "use_shared_theme"
      | "read_receipts"
      | "online_status"
      | "nudge_enabled"
      | "notification_preview"
      | "privacy_blur"
    >
  >,
) {
  const current = await getUserChatPreferences(space, user);
  const next: UserChatPreferences = {
    ...current,
    ...patch,
    user_id: user,
    workspace_id: space,
  };
  if (!db) {
    localStorage.setItem(
      `usoo.chat.prefs.${space}.${user}`,
      JSON.stringify(next),
    );
    return next;
  }
  const { error } = await db.from("user_chat_preferences").upsert({
    ...next,
    updated_at: new Date().toISOString(),
  });
  if (error) throw error;
  return next;
}

export function useChatPresence(
  space: string,
  user: string,
  shareOnline: boolean,
) {
  const [partnerOnline, setPartnerOnline] = useState(false);
  const [partnerTyping, setPartnerTyping] = useState(false);

  useEffect(() => {
    if (!space || !user) return;
    if (!db) {
      const key = `usoo.chat.presence.${space}`;
      const readMap = () =>
        JSON.parse(localStorage.getItem(key) || "{}") as Record<
          string,
          { online: boolean; typing: boolean; at: number }
        >;
      const sync = () => {
        const map = readMap();
        const now = Date.now();
        const other = Object.entries(map).find(
          ([uid, v]) => uid !== user && now - v.at < 25000,
        );
        setPartnerOnline(Boolean(other?.[1].online));
        setPartnerTyping(Boolean(other?.[1].typing && now - other[1].at < 4500));
      };
      const beat = () => {
        const map = readMap();
        map[user] = {
          online: shareOnline,
          typing: map[user]?.typing ?? false,
          at: Date.now(),
        };
        localStorage.setItem(key, JSON.stringify(map));
        sync();
      };
      beat();
      const timer = window.setInterval(beat, 5000);
      const onStorage = (e: StorageEvent) => {
        if (e.key === key) sync();
      };
      window.addEventListener("storage", onStorage);
      return () => {
        window.clearInterval(timer);
        window.removeEventListener("storage", onStorage);
      };
    }

    const channel = db.channel(`presence:chat:${space}`, {
      config: { presence: { key: user } },
    });
    channel
      .on("presence", { event: "sync" }, () => {
        const state = channel.presenceState<{
          online?: boolean;
          typing?: boolean;
        }>();
        const other = Object.entries(state).find(([k]) => k !== user)?.[1]?.[0];
        setPartnerOnline(Boolean(other?.online));
        setPartnerTyping(Boolean(other?.typing));
      })
      .subscribe((status) => {
        if (status === "SUBSCRIBED") {
          void channel.track({ online: shareOnline, typing: false });
        }
      });

    return () => {
      void db?.removeChannel(channel);
    };
  }, [space, user, shareOnline]);

  function notifyTyping(typing: boolean) {
    if (!space || !user) return;
    if (!db) {
      const key = `usoo.chat.presence.${space}`;
      const map = JSON.parse(localStorage.getItem(key) || "{}") as Record<
        string,
        { online: boolean; typing: boolean; at: number }
      >;
      map[user] = { online: shareOnline, typing, at: Date.now() };
      localStorage.setItem(key, JSON.stringify(map));
      return;
    }
    const channel = db.channel(`presence:chat:${space}`);
    void channel.track({ online: shareOnline, typing });
  }

  return { partnerOnline, partnerTyping, notifyTyping };
}
export async function deleteMessageForMe(
  space: string,
  user: string,
  id: string,
) {
  if (db) {
    const { error } = await db.from("message_deletions").upsert({
      user_id: user,
      message_id: id,
      workspace_id: space,
    });
    if (error) throw error;
    return;
  }
  const hidden = readHiddenIds(space, user);
  hidden.add(id);
  localStorage.setItem(hiddenKey(space, user), JSON.stringify([...hidden]));
}

export async function deleteMessage(space: string, id: string) {
  if (db) {
    const { error } = await db
      .from("messages")
      .delete()
      .eq("workspace_id", space)
      .eq("id", id);
    if (error) throw error;
  } else {
    const data = read(space);
    data.messages = data.messages.filter((m) => m.id !== id);
    save(space, data);
  }
}
export async function getRoom(space: string) {
  if (!db) return read(space).room ?? emptyRoom(space);
  const { data, error } = await db
    .from("watch_rooms")
    .select("*")
    .eq("workspace_id", space)
    .maybeSingle();
  if (error) throw error;
  return (data as WatchState | null) ?? emptyRoom(space);
}
export function pauseLocalWatchRoomForShare(space: string) {
  const data = read(space);
  const room = data.room;
  if (!room?.playing) return;
  const now = Date.now();
  data.room = {
    ...room,
    playing: false,
    revision: room.revision + 1,
    position: followsVideoTimeline(room.media)
      ? Math.min(864000, playbackTarget(room, now))
      : room.position,
    updated_at: new Date(now).toISOString(),
  };
  save(space, data);
}

export async function changeRoom(
  current: WatchState,
  media: string,
  position: number,
  playing: boolean,
) {
  const space = current.workspace_id;
  if (db) {
    const { data, error } = await db.rpc("set_watch_state", {
      space,
      expected: current.revision,
      source: media,
      seconds: position,
      active: playing,
    });
    if (error) throw error;
    return data as WatchState;
  }
  const data = read(space);
  if ((data.room?.revision ?? 0) !== current.revision)
    throw Error("Playback changed in another tab. Try again.");
  if (playing && localTabShareIsActive(space))
    throw Error("Stop tab sharing before starting room playback.");
  const same = current.media === media;
  const keepAccepted =
    media.startsWith("https://www.youtube.com/watch?") &&
    current.media.startsWith("https://www.youtube.com/watch?") &&
    current.invite_status === "accepted";
  if (
    playing &&
    !keepAccepted &&
    (!same || current.invite_status !== "accepted")
  )
    throw Error("Your partner needs to accept the watch invite first.");
  if (same && invitePending(current))
    throw Error("Waiting for your partner to respond.");
  const keepInvite =
    media !== "" &&
    (keepAccepted || (same && current.invite_status !== "pending"));
  data.room = {
    workspace_id: space,
    invited_by: keepInvite ? current.invited_by : null,
    invite_status: keepInvite ? current.invite_status : null,
    media,
    position,
    playing,
    revision: current.revision + 1,
    updated_at: new Date().toISOString(),
  };
  save(space, data);
  return data.room;
}
export const watchRoomKey = (space: string, user: string) => [
  "core",
  "watch_rooms",
  space,
  user,
];
export const watchInviteExpiry = 600000;
export function invitePending(room: WatchState) {
  return (
    room.invite_status === "pending" &&
    Date.now() - Date.parse(room.updated_at) < watchInviteExpiry
  );
}
export async function updateWatchInvite(
  current: WatchState,
  user: string,
  action: "request" | "accept" | "decline",
  position = 0,
) {
  const space = current.workspace_id;
  if (db) {
    const { data, error } = await db.rpc("watch_invite", {
      space,
      expected: current.revision,
      action,
      seconds: position,
    });
    if (error) throw error;
    return data as WatchState;
  }
  const data = read(space);
  if (!data.room || data.room.revision !== current.revision || !current.media)
    throw Error("The watch room changed. Try again.");
  if (
    action === "request"
      ? current.invite_status === "accepted" || invitePending(current)
      : !invitePending(current) || current.invited_by === user
  )
    throw Error("This watch invite is unavailable.");
  if (action === "accept" && localTabShareIsActive(space))
    throw Error("Stop tab sharing before starting room playback.");
  data.room = {
    ...current,
    invited_by: action === "request" ? user : current.invited_by,
    invite_status:
      action === "request"
        ? "pending"
        : action === "accept"
          ? "accepted"
          : "declined",
    position: action === "request" ? position : current.position,
    playing: action === "accept",
    updated_at: new Date().toISOString(),
    revision: current.revision + 1,
  };
  save(space, data);
  return data.room;
}
export async function serverOffset() {
  if (!db) return 0;
  const start = Date.now();
  const { data, error } = await db.rpc("core_clock");
  if (error) throw error;
  return Date.parse(String(data)) - (start + Date.now()) / 2;
}
export function playbackTarget(state: WatchState, now: number) {
  return (
    state.position +
    (state.playing ? Math.max(0, now - Date.parse(state.updated_at)) / 1000 : 0)
  );
}
export function allowedSource(input: string) {
  const url = new URL(input.trim());
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    input.length > 2048
  )
    throw Error("Use an HTTPS URL without embedded credentials.");
  return url.href;
}
export async function watchlist(space: string) {
  if (!db) return read(space).list;
  const { data, error } = await db
    .from("watchlists")
    .select("*")
    .eq("workspace_id", space)
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) throw error;
  return data as WatchItem[];
}
export async function saveWatchItem(
  space: string,
  title: string,
  media: string,
) {
  const name = title.trim();
  if (!name || name.length > 120)
    throw Error("Enter a title between 1 and 120 characters.");
  if (db) {
    const { error } = await db
      .from("watchlists")
      .insert({ workspace_id: space, title: name, media });
    if (error) throw error;
  } else {
    const data = read(space);
    data.list.unshift({
      id: crypto.randomUUID(),
      workspace_id: space,
      title: name,
      media,
      created_at: new Date().toISOString(),
    });
    save(space, data);
  }
}
export async function removeWatchItem(space: string, id: string) {
  if (db) {
    const { error } = await db
      .from("watchlists")
      .delete()
      .eq("workspace_id", space)
      .eq("id", id);
    if (error) throw error;
  } else {
    const data = read(space);
    data.list = data.list.filter((item) => item.id !== id);
    save(space, data);
  }
}
export function coreError(error: unknown) {
  return typeof error === "object" && error && "message" in error
    ? String(error.message)
    : "Something went wrong. Try again.";
}
