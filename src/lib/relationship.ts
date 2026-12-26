import { db } from "./data";

export type Kind =
  | "memory"
  | "jar"
  | "letter"
  | "countdown"
  | "bucket"
  | "mood"
  | "cycle";
export type MemoryCategory =
  | "Adventures"
  | "Celebrations"
  | "Little Things"
  | "Special Days";
export type EntryInput = {
  kind: Kind;
  title: string;
  body: string;
  day: string | null;
  end_day: string | null;
  unlock_at: string | null;
  photo: string | null;
  photos?: string[];
  mood?: string | null;
  category?: MemoryCategory | null;
  workspace_id: string | null;
  color: string;
};
export type Entry = EntryInput & {
  id: string;
  owner: string;
  favorite: boolean;
  completed: boolean;
  created_at: string;
};
export type Answer = {
  owner: string;
  day: string;
  body: string;
  workspace_id: string;
};
type Local = { entries: Entry[]; answers: Answer[] };
const key = "usoo.relationship";
const read = (): Local =>
  JSON.parse(localStorage.getItem(key) || '{"entries":[],"answers":[]}');
const write = (data: Local) => localStorage.setItem(key, JSON.stringify(data));
export const relationshipStorageKey = key;
export const today = () => new Date().toISOString().slice(0, 10);
export const localDay = () => new Date().toLocaleDateString("en-CA");
export const dayDifference = (from: string, to: string) =>
  Math.round((Date.parse(to) - Date.parse(from)) / 86400000);
const prompts = [
  ["Fun", "What little thing made you smile today?"],
  ["Memories", "What ordinary moment together would you like to remember?"],
  ["Food", "What would you put on a picnic menu for us?"],
  ["Hobbies", "What hobby would you like us to try together?"],
  ["Travel", "Where would you go for a quiet afternoon?"],
  ["Future goals", "What small thing are you looking forward to?"],
  ["Communication", "What helps you feel heard in a conversation?"],
  ["Preferences", "What would your ideal slow Sunday look like?"],
] as const;
export function dailyPrompt(day: string) {
  return prompts[
    ((dayDifference("2026-01-01", day) % prompts.length) + prompts.length) %
      prompts.length
  ];
}
export async function entries(kind: Kind, user: string, space?: string) {
  if (db) {
    const { data, error } = await db
      .from("relationship_entries")
      .select("*")
      .eq("kind", kind)
      .order("created_at", { ascending: false });
    if (error) throw error;
    return data as Entry[];
  }
  return read().entries.filter(
    (e) =>
      e.kind === kind &&
      (e.owner === user ||
        (!!space &&
          e.workspace_id === space &&
          (!e.unlock_at || Date.parse(e.unlock_at) <= Date.now()))),
  );
}
export async function addEntry(user: string, row: EntryInput) {
  if (db) {
    const { error } = await db.from("relationship_entries").insert(row);
    if (error) throw error;
  } else {
    const data = read();
    data.entries.unshift({
      ...row,
      id: crypto.randomUUID(),
      owner: user,
      favorite: false,
      completed: false,
      created_at: new Date().toISOString(),
    });
    write(data);
  }
}
export async function changeEntry(
  row: Entry,
  change:
    | { favorite: boolean }
    | { workspace_id: string | null }
    | { completed: boolean }
    | {
        title: string;
        body: string;
        day: string | null;
        photo: string | null;
        photos?: string[];
        color: string;
        mood?: string | null;
        category?: MemoryCategory | null;
        workspace_id: string | null;
      },
) {
  if (db) {
    const { error } =
      "completed" in change
        ? await db.rpc("complete_bucket", {
            entry: row.id,
            done: change.completed,
          })
        : await db.from("relationship_entries").update(change).eq("id", row.id);
    if (error) throw error;
  } else {
    const data = read();
    data.entries = data.entries.map((item) =>
      item.id === row.id ? { ...item, ...change } : item,
    );
    write(data);
  }
}
export async function deleteEntry(row: Entry) {
  if (db) {
    const { error } = await db
      .from("relationship_entries")
      .delete()
      .eq("id", row.id);
    if (error) throw error;
  } else {
    const data = read();
    data.entries = data.entries.filter((item) => item.id !== row.id);
    write(data);
  }
}
export async function clearCycles(user: string) {
  if (db) {
    const { error } = await db
      .from("relationship_entries")
      .delete()
      .eq("kind", "cycle")
      .eq("owner", user);
    if (error) throw error;
  } else {
    const data = read();
    data.entries = data.entries.filter(
      (row) => row.kind !== "cycle" || row.owner !== user,
    );
    write(data);
  }
}
export async function getAnswers(space: string, user: string) {
  if (db) {
    const { data, error } = await db.rpc("revealed_answers", { space });
    if (error) throw error;
    return data as Answer[];
  }
  const answers = read().answers.filter((a) => a.workspace_id === space);
  const submitted = new Set(
    answers.filter((a) => a.owner === user).map((a) => a.day),
  );
  return answers
    .filter((a) => submitted.has(a.day))
    .sort((a, b) => b.day.localeCompare(a.day));
}
export async function submitAnswer(space: string, user: string, body: string) {
  if (db) {
    const { error } = await db
      .from("question_answers")
      .insert({ workspace_id: space, body });
    if (error) throw error;
  } else {
    const data = read(),
      day = today();
    if (
      data.answers.some(
        (a) => a.workspace_id === space && a.owner === user && a.day === day,
      )
    )
      throw Error("You've already answered today.");
    data.answers.push({ workspace_id: space, owner: user, day, body });
    write(data);
  }
}
export function cycleEstimate(records: Entry[]) {
  const starts = [
    ...new Set(records.map((e) => e.day).filter((day): day is string => !!day)),
  ].sort();
  const intervals = starts
    .slice(1)
    .map((day, i) => dayDifference(starts[i], day))
    .slice(-6);
  if (intervals.length < 2) return null;
  const length = Math.round(
    intervals.reduce((sum, n) => sum + n, 0) / intervals.length,
  );
  const nextDay = new Date(Date.parse(starts.at(-1)!) + length * 86400000)
    .toISOString()
    .slice(0, 10);
  return { length, nextDay };
}

export function cleanupLocalRelationship(space?: string, user?: string) {
  if (!localStorage.getItem(key)) return;
  const data = read();
  data.entries = data.entries.filter(
    (row) =>
      (!space || row.workspace_id !== space) && (!user || row.owner !== user),
  );
  data.answers = data.answers.filter(
    (row) =>
      (!space || row.workspace_id !== space) && (!user || row.owner !== user),
  );
  write(data);
}
