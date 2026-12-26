import { useEffect, useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ImagePlus } from "lucide-react";
import { coreError, useCoreEvents } from "../lib/core";
import { avatarThumbnail } from "../lib/profile";
import { db, type HomeData } from "../lib/data";
import { usePanel } from "../lib/ui";
import {
  addEntry,
  changeEntry,
  clearCycles,
  cycleEstimate,
  dailyPrompt,
  dayDifference,
  deleteEntry,
  entries,
  getAnswers,
  localDay,
  relationshipStorageKey,
  submitAnswer,
  today,
  type Kind,
  type Entry,
} from "../lib/relationship";

const labels: Record<Kind, string> = {
  memory: "Memory",
  jar: "Note",
  letter: "Letter",
  countdown: "Countdown",
  bucket: "Goal",
  mood: "Mood",
  cycle: "Cycle entry",
};
const moods = [
  "Happy",
  "Calm",
  "Excited",
  "Tired",
  "Stressed",
  "Sad",
  "Need some space",
];
const colors = ["pink", "mint", "blue", "peach", "lavender"];
interface Member {
  user: string;
  space?: string;
  partner?: string;
}
export function RelationshipFeature({
  kind,
  data,
}: {
  kind: Kind | "question";
  data: HomeData;
}) {
  const open = usePanel((s) => s.open);
  if (!data.profile)
    return (
      <>
        <p>Create your profile to save entries.</p>
        <button className="dark" onClick={() => open("onboarding")}>
          Create your profile
        </button>
      </>
    );
  const member = {
    user: data.profile.id,
    space: data.space?.id,
    partner: data.partner?.display_name,
  };
  if (
    (kind === "question" || kind === "countdown" || kind === "bucket") &&
    !member.space
  )
    return (
      <>
        <p>Pair with your partner to use this shared feature.</p>
        <button className="dark" onClick={() => open("pair")}>
          Invite your partner
        </button>
      </>
    );
  return kind === "question" && member.space ? (
    <DailyQuestion
      user={member.user}
      space={member.space}
      partner={member.partner}
    />
  ) : kind !== "question" ? (
    <EntryEditor kind={kind} {...member} />
  ) : null;
}
function DailyQuestion({ user, space, partner }: Member & { space: string }) {
  const client = useQueryClient(),
    day = today(),
    [category, prompt] = dailyPrompt(day);
  const key = ["core", "question_answers", space, user];
  const query = useQuery({
    queryKey: key,
    queryFn: () => getAnswers(space, user),
  });
  useCoreEvents(space, "question_answers");
  const [answer, setAnswer] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [skip, setSkip] = useState(false);
  const current = query.data?.filter((a) => a.day === day) || [];
  const submitted = current.some((a) => a.owner === user);
  const history = [
    ...new Set(query.data?.map((a) => a.day).filter((d) => d !== day)),
  ];
  return (
    <div className="relationship-panel">
      <small>
        {category} · {day}
      </small>
      <h3>{prompt}</h3>
      <p>
        Answers are revealed to your partner after you both submit. The prompt
        changes at midnight UTC.
      </p>
      {query.isPending ? (
        <p>Loading answers…</p>
      ) : query.isError ? (
        <p role="alert">
          Answers could not load.{" "}
          <button className="plain" onClick={() => query.refetch()}>
            Try again
          </button>
        </p>
      ) : submitted ? (
        <div className="relationship-items">
          {current.map((a) => (
            <article key={a.owner}>
              <strong>{a.owner === user ? "You" : partner}</strong>
              <p>{a.body}</p>
            </article>
          ))}
          {current.length === 1 && <p>Waiting for your partner’s answer.</p>}
        </div>
      ) : skip ? (
        <button className="secondary" onClick={() => setSkip(false)}>
          Return to today’s question
        </button>
      ) : (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!answer.trim() || busy) return;
            setBusy(true);
            setError("");
            try {
              await submitAnswer(space, user, answer.trim());
              await client.invalidateQueries({ queryKey: key });
              setAnswer("");
            } catch (e) {
              setError(coreError(e));
            } finally {
              setBusy(false);
            }
          }}
        >
          <label>
            Your answer
            <textarea
              required
              maxLength={1000}
              value={answer}
              onChange={(e) => setAnswer(e.target.value)}
            />
          </label>
          <div className="actions">
            <button className="dark" disabled={busy || !answer.trim()}>
              Submit answer
            </button>
            <button
              type="button"
              className="plain"
              onClick={() => setSkip(true)}
            >
              Skip today
            </button>
          </div>
        </form>
      )}
      {error && <p role="alert">{error}</p>}
      {!!history.length && (
        <details>
          <summary>Answer history</summary>
          {history.map((d) => (
            <article key={d}>
              <h4>{dailyPrompt(d)[1]}</h4>
              <small>{d}</small>
              {query.data
                ?.filter((a) => a.day === d)
                .map((a) => (
                  <p key={a.owner}>
                    <strong>{a.owner === user ? "You" : partner}</strong> ·{" "}
                    {a.body}
                  </p>
                ))}
            </article>
          ))}
        </details>
      )}
    </div>
  );
}
function CycleCalendar({ records }: { records: Entry[] }) {
  const [month, setMonth] = useState(() => localDay().slice(0, 7));
  const [year, number] = month.split("-").map(Number);
  const first = new Date(Date.UTC(year, number - 1, 1));
  const length = new Date(Date.UTC(year, number, 0)).getUTCDate();
  const move = (step: number) =>
    setMonth(
      new Date(Date.UTC(year, number - 1 + step, 1)).toISOString().slice(0, 7),
    );
  return (
    <details className="cycle-calendar">
      <summary>Cycle calendar</summary>
      <div className="actions">
        <button
          className="plain"
          aria-label="Previous month"
          onClick={() => move(-1)}
        >
          ←
        </button>
        <strong>
          {first.toLocaleDateString(undefined, {
            month: "long",
            year: "numeric",
            timeZone: "UTC",
          })}
        </strong>
        <button
          className="plain"
          aria-label="Next month"
          onClick={() => move(1)}
        >
          →
        </button>
      </div>
      <div className="cycle-grid">
        {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => (
          <small key={day}>{day}</small>
        ))}
        {Array.from({ length: first.getUTCDay() }, (_, i) => (
          <span key={`blank-${i}`} />
        ))}
        {Array.from({ length }, (_, i) => {
          const day = `${month}-${String(i + 1).padStart(2, "0")}`;
          const logged = records.some(
            (row) =>
              row.day && row.end_day && row.day <= day && day <= row.end_day,
          );
          return (
            <span
              key={day}
              className={logged ? "logged" : undefined}
              aria-label={logged ? `${day}, logged period` : day}
            >
              {i + 1}
            </span>
          );
        })}
      </div>
    </details>
  );
}

function EntryEditor({ kind, user, space, partner }: Member & { kind: Kind }) {
  const client = useQueryClient();
  const queryKey = ["core", "relationship_entries", space ?? "", user, kind];
  const query = useQuery({
    queryKey,
    queryFn: () => entries(kind, user, space),
  });
  useCoreEvents(kind === "cycle" ? "" : (space ?? ""), "relationship_entries");
  useEffect(() => {
    if (db) return;
    const listener = (event: StorageEvent) => {
      if (event.key === relationshipStorageKey)
        void client.invalidateQueries({
          queryKey: ["core", "relationship_entries"],
        });
    };
    window.addEventListener("storage", listener);
    return () => window.removeEventListener("storage", listener);
  }, [client]);
  const [title, setTitle] = useState(""),
    [body, setBody] = useState(""),
    [symptoms, setSymptoms] = useState(""),
    [day, setDay] = useState(""),
    [end, setEnd] = useState(""),
    [unlock, setUnlock] = useState(""),
    [color, setColor] = useState("pink"),
    [shared, setShared] = useState(false),
    [filter, setFilter] = useState(""),
    [opened, setOpened] = useState<string | null>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [confirm, setConfirm] = useState(false);
  const alwaysShared = kind === "countdown" || kind === "bucket";
  const cycle = kind === "cycle",
    dated = cycle || kind === "memory" || alwaysShared;
  const estimate = cycle ? cycleEstimate(query.data ?? []) : null;
  const results =
    query.data?.filter((e) =>
      `${e.title} ${e.body}`.toLowerCase().includes(filter.toLowerCase()),
    ) ?? [];
  const candidates = results.filter((e) => e.id !== opened);
  async function run(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await action();
      await client.invalidateQueries({ queryKey });
    } catch (e) {
      setError(coreError(e));
    } finally {
      setBusy(false);
    }
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const file = new FormData(form).get("photo");
    void run(async () => {
      if (cycle && (!day || !end || end < day || end > localDay()))
        throw Error("Choose valid start and end dates through today.");
      if (!cycle && !title.trim()) throw Error("Enter a title.");
      const unlockAt = unlock ? new Date(unlock).toISOString() : null;
      const photo =
        file instanceof File && file.size ? await avatarThumbnail(file) : null;
      const text = cycle
        ? [symptoms.trim() && `Symptoms: ${symptoms.trim()}`, body.trim()]
            .filter(Boolean)
            .join("\n")
        : body.trim();
      await addEntry(user, {
        kind,
        title: cycle ? "Period" : title.trim(),
        body: text,
        day: day || null,
        end_day: cycle ? end : null,
        unlock_at: unlockAt,
        photo,
        workspace_id: space && (alwaysShared || shared) ? space : null,
        color,
      });
      setTitle("");
      setBody("");
      setSymptoms("");
      setDay("");
      setEnd("");
      setUnlock("");
      setShared(false);
      form.reset();
    });
  }
  return (
    <div className="relationship-panel">
      {cycle && (
        <>
          <p>
            Your cycle entries are private.{" "}
            {db ? "" : "Use fictional entries while testing local mode."}
          </p>
          <p>
            {estimate
              ? `Estimated next start: ${estimate.nextDay} · Average: ${estimate.length} days`
              : "Record three different starts to see an estimate."}{" "}
            Cycle estimates are unsuitable for contraception.{" "}
            <a
              className="plain"
              href="https://www.nhs.uk/contraception/methods-of-contraception/natural-family-planning/"
              target="_blank"
              rel="noreferrer"
            >
              NHS guidance
            </a>
          </p>
          <CycleCalendar records={query.data ?? []} />
        </>
      )}
      {kind === "mood" && (
        <p>
          Check in for yourself. Choose whether each mood and its note are
          visible to your partner.
        </p>
      )}
      {kind === "letter" && (
        <p>
          Write an envelope for later. A scheduled shared letter becomes
          available to your partner at its unlock time.
        </p>
      )}
      <form onSubmit={submit}>
        {!cycle &&
          (kind === "mood" ? (
            <label>
              Mood
              <select
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              >
                <option value="">Choose a mood</option>
                {moods.map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </select>
            </label>
          ) : (
            <label>
              {labels[kind]} title
              <input
                required
                maxLength={120}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </label>
          ))}
        {dated && (
          <label>
            {cycle
              ? "Start date"
              : kind === "countdown"
                ? "Target date"
                : "Date (optional)"}
            <input
              type="date"
              value={day}
              required={cycle || kind === "countdown"}
              max={cycle ? localDay() : undefined}
              onChange={(e) => setDay(e.target.value)}
            />
          </label>
        )}
        {cycle && (
          <>
            <label>
              End date
              <input
                type="date"
                value={end}
                min={day || undefined}
                max={localDay()}
                required
                onChange={(e) => setEnd(e.target.value)}
              />
            </label>
            <label>
              Symptoms (optional)
              <input
                maxLength={200}
                value={symptoms}
                onChange={(e) => setSymptoms(e.target.value)}
              />
            </label>
          </>
        )}
        <label>
          {kind === "memory"
            ? "Caption"
            : kind === "letter" || kind === "jar"
              ? "Message"
              : "Notes (optional)"}
          <textarea
            required={kind === "letter" || kind === "jar"}
            maxLength={cycle ? 1700 : 2000}
            value={body}
            onChange={(e) => setBody(e.target.value)}
          />
        </label>
        {kind === "memory" && (
          <label className="usoo-photo-drop compact">
            <span className="sr-only">Photo (optional)</span>
            <input
              name="photo"
              type="file"
              className="sr-only"
              accept="image/png,image/jpeg,image/webp"
            />
            <span className="usoo-photo-pill">
              <ImagePlus size={15} /> Choose a memory photo
            </span>
          </label>
        )}
        {(kind === "jar" || kind === "letter") && (
          <label>
            Color
            <select value={color} onChange={(e) => setColor(e.target.value)}>
              {colors.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
        )}
        {kind === "letter" && shared && (
          <label>
            Unlock date and time (optional)
            <input
              type="datetime-local"
              value={unlock}
              onChange={(e) => setUnlock(e.target.value)}
            />
          </label>
        )}
        {space && !cycle && !alwaysShared && (
          <label className="check">
            <input
              type="checkbox"
              checked={shared}
              onChange={(e) => {
                setShared(e.target.checked);
                if (!e.target.checked) setUnlock("");
              }}
            />
            Share this {labels[kind].toLowerCase()} with{" "}
            {partner || "my partner"}
          </label>
        )}
        <button className="dark" disabled={busy}>
          Save {labels[kind].toLowerCase()}
        </button>
      </form>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {query.isPending && <p>Loading entries…</p>}
      {query.isError && (
        <p role="alert">
          Entries could not load.{" "}
          <button className="plain" onClick={() => query.refetch()}>
            Try again
          </button>
        </p>
      )}
      {query.data?.length === 0 && <p>No entries yet.</p>}
      {kind === "memory" && !!query.data?.length && (
        <label>
          Search memories
          <input value={filter} onChange={(e) => setFilter(e.target.value)} />
        </label>
      )}
      {kind === "jar" && results.length > 0 && (
        <button
          className="secondary"
          onClick={() =>
            setOpened(
              (candidates.length ? candidates : results)[
                Math.floor(
                  Math.random() * (candidates.length || results.length),
                )
              ].id,
            )
          }
        >
          Open a random note
        </button>
      )}
      {kind === "letter" && !!space && (
        <button className="plain" onClick={() => query.refetch()}>
          Check for unlocked letters
        </button>
      )}
      <div className="relationship-items">
        {results.map((e) => {
          const mine = e.owner === user,
            remaining = e.day ? dayDifference(localDay(), e.day) : null;
          const expandable = kind === "jar" || kind === "letter";
          return (
            <article key={e.id} className={expandable ? e.color : undefined}>
              {e.photo && (
                <img
                  className="memory-photo"
                  src={e.photo}
                  alt="Memory photo"
                  width="128"
                  height="128"
                />
              )}
              <h4>{e.title}</h4>
              {!cycle && (
                <small>
                  {e.workspace_id ? "Shared" : "Private"}
                  {e.favorite ? " · Favorite" : ""}
                </small>
              )}
              {e.day && (
                <p>
                  {kind === "countdown" && remaining !== null
                    ? remaining === 0
                      ? "Today"
                      : remaining > 0
                        ? `In ${remaining} days`
                        : `${Math.abs(remaining)} days ago`
                    : e.day}
                  {e.end_day && ` to ${e.end_day}`}
                </p>
              )}
              {e.unlock_at && (
                <p>Partner unlock · {new Date(e.unlock_at).toLocaleString()}</p>
              )}
              {expandable && (
                <button
                  className="plain"
                  onClick={() => setOpened(opened === e.id ? null : e.id)}
                >
                  {opened === e.id ? "Close" : "Open"}{" "}
                  {labels[kind].toLowerCase()}
                </button>
              )}
              {(!expandable || opened === e.id) && e.body && (
                <p className="entry-body">{e.body}</p>
              )}
              <div className="actions">
                {kind === "bucket" && (
                  <button
                    className="secondary"
                    disabled={busy}
                    onClick={() =>
                      void run(() =>
                        changeEntry(e, { completed: !e.completed }),
                      )
                    }
                  >
                    {e.completed ? "Mark incomplete" : "Mark complete"}
                  </button>
                )}
                {mine && (kind === "jar" || kind === "memory") && (
                  <button
                    className="plain"
                    disabled={busy}
                    onClick={() =>
                      void run(() => changeEntry(e, { favorite: !e.favorite }))
                    }
                  >
                    {e.favorite ? "Remove favorite" : "Favorite"}
                  </button>
                )}
                {mine &&
                  ["mood", "memory", "jar", "letter"].includes(kind) &&
                  e.workspace_id && (
                    <button
                      className="plain"
                      disabled={busy}
                      onClick={() =>
                        void run(() => changeEntry(e, { workspace_id: null }))
                      }
                    >
                      Stop sharing
                    </button>
                  )}
                {mine && (
                  <button
                    className="plain"
                    disabled={busy}
                    aria-label={`Delete ${e.title}`}
                    onClick={() => void run(() => deleteEntry(e))}
                  >
                    Delete
                  </button>
                )}
              </div>
            </article>
          );
        })}
      </div>
      {cycle &&
        !!query.data?.length &&
        (confirm ? (
          <div className="actions">
            <button
              className="dark"
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  await clearCycles(user);
                  setConfirm(false);
                })
              }
            >
              Confirm clear history
            </button>
            <button className="plain" onClick={() => setConfirm(false)}>
              Cancel
            </button>
          </div>
        ) : (
          <button className="plain" onClick={() => setConfirm(true)}>
            Clear cycle history
          </button>
        ))}
    </div>
  );
}
