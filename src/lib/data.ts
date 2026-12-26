import { cleanupLocalRelationship } from "./relationship";
import { createClient } from "@supabase/supabase-js";
const url = import.meta.env.VITE_SUPABASE_URL,
  key = import.meta.env.VITE_SUPABASE_ANON_KEY;
if (Boolean(url) !== Boolean(key))
  throw Error("Both Supabase environment variables are required.");
export const db = url && key ? createClient(url, key) : null;
export const widgets = ["question", "garden", "countdown", "memories"];
export interface Profile {
  id: string;
  display_name: string;
  birthday: string | null;
  avatar?: string | null;
}
interface Space {
  id: string;
  nickname: string | null;
  start_date: string | null;
}
interface Invitation {
  token: string;
  sender: string;
  expires_at: string;
}
interface Local {
  profiles: Profile[];
  invites: Invitation[];
  spaces: (Space & { members: string[] })[];
  prefs: Record<string, string[]>;
  blocks: string[];
  reports: { owner: string; subject: string; reason: string }[];
}
const storeKey = "usoo.local.v1";
const read = (): Local =>
  JSON.parse(
    localStorage.getItem(storeKey) ||
      '{"profiles":[],"invites":[],"spaces":[],"prefs":{},"blocks":[],"reports":[]}',
  );
export const localProfiles = () =>
  read().profiles.map(({ id, display_name }) => ({ id, display_name }));
const write = (data: Local) =>
  localStorage.setItem(storeKey, JSON.stringify(data));
export const localId = () => sessionStorage.getItem("usoo.local.user");
export async function getData(id: string | null) {
  if (!id)
    return { profile: null, partner: null, space: null, invite: null, widgets };
  if (!db) {
    const d = read(),
      space = d.spaces.find((s) => s.members.includes(id)) || null;
    return {
      profile: d.profiles.find((p) => p.id === id) || null,
      partner:
        d.profiles.find((p) => p.id !== id && space?.members.includes(p.id)) ||
        null,
      space,
      invite:
        d.invites.find(
          (i) => i.sender === id && Date.parse(i.expires_at) > Date.now(),
        ) || null,
      widgets: d.prefs[id] || widgets,
    };
  }
  const [profile, partner, space, invite, prefs] = await Promise.all([
    db
      .from("profiles")
      .select("id,display_name,birthday,avatar")
      .eq("id", id)
      .maybeSingle(),
    db.rpc("partner_profile").maybeSingle(),
    db.from("workspaces").select("*").maybeSingle(),
    db
      .from("partner_invitations")
      .select("*")
      .gt("expires_at", new Date().toISOString())
      .maybeSingle(),
    db.from("user_preferences").select("widgets").maybeSingle(),
  ]);
  for (const r of [profile, partner, space, invite, prefs])
    if (r.error) throw r.error;
  return {
    profile: profile.data as Profile | null,
    partner: partner.data as Pick<Profile, "id" | "display_name"> | null,
    space: space.data as Space | null,
    invite: invite.data as Invitation | null,
    widgets: (prefs.data?.widgets || widgets) as string[],
  };
}
export type HomeData = Awaited<ReturnType<typeof getData>>;
export async function saveProfile(
  id: string | null,
  name: string,
  birthday: string,
  existing: boolean,
  avatar: string | null,
) {
  const values = {
    display_name: name.trim(),
    birthday: birthday || null,
    avatar,
  };
  if (!values.display_name || values.display_name.length > 50)
    throw Error("Use a name between 1 and 50 characters.");
  if (db) {
    if (!id) throw Error("Sign in first.");
    const r = existing
      ? await db.from("profiles").update(values).eq("id", id)
      : await db
          .from("profiles")
          .insert({ ...values, id, terms_version: "foundation-1" });
    if (r.error) throw r.error;
    return id;
  }
  const d = read(),
    uid = id || crypto.randomUUID();
  d.profiles = d.profiles.filter((p) => p.id !== uid);
  d.profiles.push({ id: uid, ...values });
  write(d);
  sessionStorage.setItem("usoo.local.user", uid);
  return uid;
}
export async function invitePartner(id: string) {
  if (db) {
    const r = await db.rpc("new_invite");
    if (r.error) throw r.error;
    return;
  }
  const d = read();
  if (d.spaces.some((s) => s.members.includes(id)))
    throw Error("Already paired.");
  d.invites = d.invites.filter((i) => i.sender !== id);
  d.invites.push({
    sender: id,
    token: crypto.randomUUID(),
    expires_at: new Date(Date.now() + 86400000).toISOString(),
  });
  write(d);
}
export async function acceptInvite(id: string, code: string) {
  if (db) {
    const r = await db.rpc("accept_invite", { code });
    if (r.error) throw r.error;
    return;
  }
  const d = read(),
    i = d.invites.find(
      (v) => v.token === code && Date.parse(v.expires_at) > Date.now(),
    );
  if (
    !i ||
    i.sender === id ||
    d.spaces.some(
      (s) => s.members.includes(id) || s.members.includes(i.sender),
    ) ||
    d.blocks.includes(id + i.sender) ||
    d.blocks.includes(i.sender + id)
  )
    throw Error("Invitation unavailable. Check the code and its expiry.");
  d.spaces.push({
    id: crypto.randomUUID(),
    nickname: null,
    start_date: null,
    members: [id, i.sender],
  });
  d.invites = d.invites.filter((v) => v.sender !== id && v.sender !== i.sender);
  write(d);
}
export async function updateWidgets(id: string, list: string[]) {
  if (db) {
    const r = await db.from("user_preferences").upsert({ id, widgets: list });
    if (r.error) throw r.error;
  } else {
    const d = read();
    d.prefs[id] = list;
    write(d);
  }
}
export async function updateSpace(id: string, nickname: string, date: string) {
  const values = {
    nickname: nickname.trim() || null,
    start_date: date || null,
  };
  if (db) {
    const r = await db.from("workspaces").update(values).eq("id", id);
    if (r.error) throw r.error;
  } else {
    const d = read(),
      s = d.spaces.find(
        (s) => s.id === id && s.members.includes(localId() || ""),
      );
    if (!s) throw Error("Space unavailable");
    Object.assign(s, values);
    write(d);
  }
}
export async function privacyAction(
  id: string,
  action: "leave" | "block" | "report" | "delete",
  detail = "",
) {
  if (db) {
    const r =
      action === "delete"
        ? await db.rpc("delete_my_account")
        : action === "report"
          ? await db.rpc("report_partner", { detail })
          : await db.rpc("leave_workspace", {
              block_partner: action === "block",
            });
    if (r.error) throw r.error;
    return;
  }
  const d = read(),
    space = d.spaces.find((s) => s.members.includes(id)),
    partner = space?.members.find((p) => p !== id);
  if (action === "report") {
    if (partner)
      d.reports.push({ owner: id, subject: partner, reason: detail });
    write(d);
    return;
  }
  if (action === "block" && partner) d.blocks.push(id + partner);
  d.spaces = d.spaces.filter((s) => s !== space);
  cleanupLocalRelationship(space?.id, action === "delete" ? id : undefined);
  if (space) {
    localStorage.removeItem("usoo.core." + space.id);
    localStorage.removeItem("usoo.tab-share." + space.id);
  }
  if (action === "delete") {
    d.profiles = d.profiles.filter((p) => p.id !== id);
    d.invites = d.invites.filter((i) => i.sender !== id);
    delete d.prefs[id];
    d.blocks = d.blocks.filter((b) => !b.includes(id));
    d.reports = d.reports.filter((r) => r.owner !== id && r.subject !== id);
    sessionStorage.removeItem("usoo.local.user");
  }
  write(d);
}

export const invitationCode = () => {
  const incoming = new URLSearchParams(location.hash.slice(1)).get("invite");
  if (incoming && /^[a-f\d-]{36}$/i.test(incoming))
    sessionStorage.setItem("usoo.invite", incoming);
  return sessionStorage.getItem("usoo.invite") || "";
};
export function clearInvitation() {
  sessionStorage.removeItem("usoo.invite");
  history.replaceState(null, "", location.pathname);
}
