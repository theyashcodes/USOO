import WatchInvite from "../components/WatchInvite";
import { RelationshipFeature } from "./Relationship";
import { NudgeInbox, ThinkingOfYou } from "./CoreChat";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { QRCodeSVG } from "qrcode.react";
import {
  X,
  ArrowRight,
  Camera,
  ImagePlus,
  Link2,
  Heart,
  Clapperboard,
  Flower2,
  House,
  ChevronUp,
  CalendarHeart,
  Copy,
  Check,
  Sparkles,
} from "lucide-react";
import { motion, useReducedMotion } from "framer-motion";
import { usePanel, type Panel } from "../lib/ui";
import {
  db,
  acceptInvite,
  invitePartner,
  privacyAction,
  saveProfile,
  updateSpace,
  updateWidgets,
  widgets,
  type HomeData,
} from "../lib/data";
import { avatarThumbnail, untilAnnual } from "../lib/profile";
import { clearInvitation, invitationCode, localProfiles } from "../lib/data";
import { GardenArt } from "../components/Art";
const titles = {
  onboarding: "Welcome to USOO",
  profile: "Your profile",
  pair: "Invite your partner",
  settings: "Customize your space",
  privacy: "Privacy center",
  notifications: "Notifications",
  jar: "Love Jar",
  letter: "Open When letters",
  bucket: "Shared bucket list",
  cycle: "Private cycle tracker",
  mood: "Mood check-in",
  question: "Daily question",
  garden: "Our little garden",
  countdown: "Special dates",
  memories: "Our timeline",
  space: "Your shared space",
};
const slides = [
  ["Welcome to USOO", "Make a space just for the two of you.", Heart],
  [
    "Watch together, wherever you are",
    "A home for future movie nights and a shared watchlist.",
    Clapperboard,
  ],
  [
    "Celebrate little moments",
    "Keep meaningful dates and everyday memories close.",
    Flower2,
  ],
  [
    "Create your shared world",
    "Choose your name, then invite your partner. You both decide to join.",
    House,
  ],
] as const;
const names: Record<string, string> = {
  question: "Daily question",
  garden: "Little garden",
  countdown: "Special dates",
  memories: "Recent memories",
};
export default function Dialog({
  panel,
  data,
  id,
  setId,
  refresh,
}: {
  panel: Exclude<Panel, null>;
  data: HomeData;
  id: string | null;
  setId: (id: string | null) => void;
  refresh: () => Promise<void>;
}) {
  const open = usePanel((s) => s.open),
    ref = useRef<HTMLDialogElement>(null),
    reduce = useReducedMotion();
  const [step, stepTo] = useState(id ? 4 : 0),
    [name, setName] = useState(data.profile?.display_name || ""),
    [birthday, setBirthday] = useState(data.profile?.birthday || ""),
    [avatar, setAvatar] = useState<string | null>(data.profile?.avatar || null),
    [agreed, setAgreed] = useState(true),
    [photoDrag, setPhotoDrag] = useState(false),
    [code, setCode] = useState(invitationCode),
    [note, setNote] = useState(""),
    [err, setErr] = useState(""),
    [busy, setBusy] = useState(false),
    [confirm, setConfirm] = useState(""),
    [detail, setDetail] = useState(""),
    [nickname, setNick] = useState(data.space?.nickname || ""),
    [date, setDate] = useState(data.space?.start_date || ""),
    [layout, setLayout] = useState(data.widgets),
    [terms, setTerms] = useState(""),
    [copied, markCopied] = useState(false);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  async function run(fn: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setErr("");
    setNote("");
    try {
      await fn();
    } catch (e) {
      setErr(
        e instanceof Error
          ? e.message
          : typeof e === "object" && e && "message" in e
            ? String(e.message)
            : "Could not save. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  const submit = (fn: () => Promise<void>) => (e: FormEvent) => {
    e.preventDefault();
    void run(fn);
  };
  const account = (
    <button className="dark" onClick={() => open("onboarding")}>
      Create your profile <ArrowRight size={15} />
    </button>
  );
  const share = data.invite
    ? location.origin + "/#invite=" + data.invite.token
    : "";
  async function logout() {
    clearInvitation();
    if (db) {
      const r = await db.auth.signOut();
      if (r.error) throw r.error;
    } else sessionStorage.removeItem("usoo.local.user");
    setId(null);
    open(null);
  }
  const profileForm = (
    <form
      onSubmit={submit(async () => {
        const uid = await saveProfile(
          id,
          name,
          birthday,
          Boolean(data.profile),
          avatar,
        );
        setId(uid);
        await refresh();
        open(panel === "onboarding" ? "pair" : null);
      })}
    >
      <label>
        Display name
        <input
          autoComplete="nickname"
          required
          maxLength={50}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </label>
      <label>
        Birthday (private, optional)
        <input
          type="date"
          max={new Date().toLocaleDateString("en-CA")}
          value={birthday}
          onChange={(e) => setBirthday(e.target.value)}
        />
      </label>
      <div className="usoo-photo-field">
        <span className="usoo-field-title">
          Profile photo (private, optional)
        </span>
        <motion.label
          className={`usoo-photo-drop${photoDrag ? " dragging" : ""}${avatar ? " has-photo" : ""}`}
          whileHover={reduce ? undefined : { y: -2 }}
          whileTap={reduce ? undefined : { scale: 0.99 }}
          transition={{ duration: 0.16 }}
          onDragOver={(e) => {
            e.preventDefault();
            setPhotoDrag(true);
          }}
          onDragLeave={() => setPhotoDrag(false)}
          onDrop={(e) => {
            e.preventDefault();
            setPhotoDrag(false);
            const file = e.dataTransfer.files?.[0];
            if (file)
              void run(async () => setAvatar(await avatarThumbnail(file)));
          }}
        >
          <span className="sr-only">Profile photo (private, optional)</span>
          <input
            type="file"
            className="sr-only"
            accept="image/jpeg,image/png,image/webp"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file)
                void run(async () => setAvatar(await avatarThumbnail(file)));
            }}
          />
          <span className="usoo-avatar-ring">
            {avatar ? (
              <img src={avatar} alt="Your profile photo" />
            ) : (
              <Camera size={22} />
            )}
            <span className="usoo-avatar-badge" aria-hidden="true">
              <Sparkles size={11} />
            </span>
          </span>
          <span className="usoo-photo-copy">
            <strong>
              {avatar ? "Tap or drop to change photo" : "Add a profile photo"}
            </strong>
            <small>JPG, PNG or WebP · Stays private to you</small>
          </span>
          <span className="usoo-photo-pill">
            <ImagePlus size={14} />
            {avatar ? "Replace" : "Browse"}
          </span>
        </motion.label>
        {avatar && (
          <div className="usoo-photo-actions">
            <button
              type="button"
              className="plain"
              onClick={() => setAvatar(null)}
            >
              Remove photo
            </button>
          </div>
        )}
      </div>
      {!data.profile && (
        <>
          <label className="check">
            <input type="checkbox" required />I am at least 13 and have
            permission to use USOO where required.
          </label>
          <div className="legal">
            <button
              type="button"
              onClick={() =>
                setTerms(
                  "Use USOO with mutual consent. Respect privacy, own the content you share, and use blocking or reporting if needed.",
                )
              }
            >
              Terms of use
            </button>
            <button
              type="button"
              onClick={() =>
                setTerms(
                  "Your display name is visible after pairing. Your birthday stays private. Export or delete your Phase 1 data in Privacy center. Local development data is stored in this browser.",
                )
              }
            >
              Privacy notice
            </button>
          </div>
          {terms && <p>{terms}</p>}
          <label className="check">
            <input type="checkbox" required />I accept the terms and privacy
            notice.
          </label>
        </>
      )}
      <button className="dark" disabled={busy}>
        {data.profile ? "Save profile" : "Create profile"}
      </button>
    </form>
  );
  return (
    <dialog
      aria-label={titles[panel]}
      ref={ref}
      onCancel={() => open(null)}
      onClick={(e) => {
        if (e.target === ref.current) open(null);
      }}
    >
      <motion.div
        className="dialogcontent"
        initial={reduce ? false : { opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
      >
        <button
          className="close"
          aria-label="Close dialog"
          onClick={() => open(null)}
        >
          <X size={19} />
        </button>
        <h2>{titles[panel]}</h2>
        <fieldset disabled={busy}>
          {panel === "onboarding" && (
            <>
              {!db && !id && localProfiles().length > 0 && (
                <details>
                  <summary>Resume a local test profile</summary>
                  {localProfiles().map((p) => (
                    <button
                      key={p.id}
                      className="secondary"
                      onClick={() => {
                        sessionStorage.setItem("usoo.local.user", p.id);
                        setId(p.id);
                        open("pair");
                      }}
                    >
                      {p.display_name}
                    </button>
                  ))}
                </details>
              )}
              {!db && (
                <span className="localtag">
                  Local development · this browser only
                </span>
              )}
              {step < 4 ? (
                (() => {
                  const [title, body, Icon] = slides[step];
                  return (
                    <div className="slide">
                      {step === 0 ? (
                        <img
                          className="welcome-banner"
                          src="/brand/welcome.png"
                          width="600"
                          height="180"
                          alt="USOO. A little world for two."
                        />
                      ) : (
                        <span className="slideicon">
                          <Icon size={40} />
                        </span>
                      )}
                      {step > 0 && <h3>{title}</h3>}
                      {step > 0 && <p>{body}</p>}
                      <div className="dots">
                        {slides.map((_, i) => (
                          <i key={i} className={i === step ? "on" : ""} />
                        ))}
                      </div>
                      <button className="dark" onClick={() => stepTo(step + 1)}>
                        Continue <ArrowRight size={16} />
                      </button>
                      <button onClick={() => stepTo(4)} className="plain">
                        Skip introduction
                      </button>
                    </div>
                  );
                })()
              ) : db && !id ? (
                <div className="oauth-card">
                  <h3>Sign in to USOO</h3>
                  <p>
                    Continue with your Google account for instant,
                    password-free access.
                  </p>
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={agreed}
                      onChange={(e) => setAgreed(e.target.checked)}
                    />
                    I am at least 13 and have permission to register where
                    required.
                  </label>
                  <button
                    className="google-btn"
                    type="button"
                    disabled={busy || !agreed}
                    onClick={() =>
                      run(async () => {
                        const r = await db!.auth.signInWithOAuth({
                          provider: "google",
                          options: { redirectTo: location.origin },
                        });
                        if (r.error) throw r.error;
                      })
                    }
                  >
                    <svg
                      width="18"
                      height="18"
                      viewBox="0 0 24 24"
                      aria-hidden="true"
                    >
                      <path
                        fill="#4285F4"
                        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                      />
                    </svg>
                    Continue with Google
                  </button>
                </div>
              ) : (
                profileForm
              )}
            </>
          )}
          {panel === "profile" && (
            <>
              {profileForm}
              <div className="actions">
                <button
                  className="secondary"
                  onClick={() => open(data.partner ? "space" : "pair")}
                >
                  {data.partner ? "Manage pairing" : "Partner invitation"}
                </button>
                <button className="plain" onClick={() => run(logout)}>
                  Sign out
                </button>
              </div>
            </>
          )}
          {panel === "pair" &&
            (!data.profile || !id ? (
              <>
                <p>
                  Create a profile before accepting or sending an invitation.
                </p>
                {account}
              </>
            ) : data.partner ? (
              <>
                <p>Paired with {data.partner.display_name}.</p>
                <button className="secondary" onClick={() => open("space")}>
                  Manage space
                </button>
              </>
            ) : (
              <>
                <p>
                  Share an invitation with someone you know. Accepting pairs
                  your profiles and shares your display names.
                </p>
                {!db && (
                  <p className="notice">
                    Local invites work between profiles in separate tabs of this
                    browser only.
                  </p>
                )}
                <button
                  className="dark"
                  onClick={() =>
                    run(async () => {
                      await invitePartner(id);
                      await refresh();
                    })
                  }
                >
                  <Link2 size={16} />
                  {data.invite ? "Replace invitation" : "Create invitation"}
                </button>
                {data.invite && (
                  <div className="invite">
                    <QRCodeSVG value={share} size={105} />
                    <small>
                      Invitation code · expires{" "}
                      {new Date(data.invite.expires_at).toLocaleString()}
                    </small>
                    <code>{data.invite.token}</code>
                    <button
                      className="secondary"
                      onClick={() =>
                        run(async () => {
                          await navigator.clipboard.writeText(share);
                          markCopied(true);
                        })
                      }
                    >
                      {copied ? <Check size={15} /> : <Copy size={15} />}{" "}
                      {copied ? "Copied" : "Copy private link"}
                    </button>
                  </div>
                )}
                <form
                  onSubmit={submit(async () => {
                    await acceptInvite(id, code.trim());
                    clearInvitation();
                    await refresh();
                    open("space");
                  })}
                >
                  <label>
                    Have an invitation code?
                    <input
                      required
                      placeholder="Enter invitation code"
                      value={code}
                      onChange={(e) => setCode(e.target.value)}
                    />
                  </label>
                  <div className="actions">
                    <button className="secondary">Accept invitation</button>
                    {code && (
                      <button
                        type="button"
                        className="plain"
                        onClick={() => {
                          clearInvitation();
                          open(null);
                        }}
                      >
                        Decline
                      </button>
                    )}
                  </div>
                </form>
              </>
            ))}
          {panel === "settings" && (
            <>
              <p>
                Choose which moments appear on your dashboard and move your
                favorites up.
              </p>
              {[...layout, ...widgets.filter((w) => !layout.includes(w))].map(
                (w, i) => (
                  <div className="optrow" key={w}>
                    <label className="check">
                      <input
                        type="checkbox"
                        checked={layout.includes(w)}
                        onChange={() =>
                          setLayout(
                            layout.includes(w)
                              ? layout.filter((v) => v !== w)
                              : [...layout, w],
                          )
                        }
                      />
                      {names[w]}
                    </label>
                    {layout.includes(w) && i > 0 && (
                      <button
                        aria-label={"Move " + names[w] + " up"}
                        onClick={() => {
                          const a = [...layout];
                          [a[i - 1], a[i]] = [a[i], a[i - 1]];
                          setLayout(a);
                        }}
                      >
                        <ChevronUp size={16} />
                      </button>
                    )}
                  </div>
                ),
              )}
              {id ? (
                <button
                  className="dark"
                  onClick={() =>
                    run(async () => {
                      await updateWidgets(id, layout);
                      await refresh();
                      open(null);
                    })
                  }
                >
                  Save layout
                </button>
              ) : (
                <>
                  <p>Create a profile to save your layout.</p>
                  {account}
                </>
              )}
            </>
          )}
          {panel === "space" && data.space && (
            <form
              onSubmit={submit(async () => {
                await updateSpace(data.space!.id, nickname, date);
                await refresh();
                open(null);
              })}
            >
              <p>
                {data.profile?.display_name} &amp; {data.partner?.display_name}
              </p>
              <label>
                Space nickname
                <input
                  maxLength={60}
                  value={nickname}
                  onChange={(e) => setNick(e.target.value)}
                />
              </label>
              <label>
                Relationship start date
                <input
                  type="date"
                  max={new Date().toLocaleDateString("en-CA")}
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                />
              </label>
              <button className="dark">Save shared details</button>
              <button
                type="button"
                className="plain"
                onClick={() => open("privacy")}
              >
                Pairing and privacy controls
              </button>
            </form>
          )}
          {panel === "space" && data.space && id && (
            <ThinkingOfYou space={data.space.id} user={id} />
          )}
          {panel === "privacy" && (
            <>
              <p>
                Your birthday stays private. Pairing shares your display name
                and the dates you add to your shared space.
              </p>
              {!id ? (
                account
              ) : (
                <>
                  <button
                    className="secondary"
                    onClick={() => {
                      const blob = new Blob(
                          [
                            JSON.stringify(
                              {
                                profile: data.profile,
                                space: data.space,
                                widgets: data.widgets,
                              },
                              null,
                              2,
                            ),
                          ],
                          { type: "application/json" },
                        ),
                        u = URL.createObjectURL(blob),
                        a = document.createElement("a");
                      a.href = u;
                      a.download = "usoo-profile.json";
                      a.click();
                      setTimeout(() => URL.revokeObjectURL(u), 1000);
                    }}
                  >
                    Export profile and space
                  </button>
                  <div className="privacyactions">
                    {(data.partner
                      ? ["leave", "block", "report", "delete"]
                      : ["delete"]
                    ).map((action) => (
                      <button key={action} onClick={() => setConfirm(action)}>
                        {
                          {
                            leave: "Unpair",
                            block: "Block partner",
                            report: "Report partner",
                            delete: "Delete my account",
                          }[action]
                        }
                      </button>
                    ))}
                  </div>
                  {confirm && (
                    <form
                      onSubmit={submit(async () => {
                        await privacyAction(
                          id,
                          confirm as "leave" | "block" | "report" | "delete",
                          detail.trim(),
                        );
                        if (confirm === "delete") {
                          if (db) await db.auth.signOut({ scope: "local" });
                          setId(null);
                        }
                        await refresh();
                        setConfirm("");
                        setNote("Request completed.");
                      })}
                    >
                      {confirm === "report" ? (
                        <label>
                          Reason
                          <textarea
                            required
                            maxLength={500}
                            value={detail}
                            onChange={(e) => setDetail(e.target.value)}
                          />
                        </label>
                      ) : (
                        <p>
                          {confirm === "delete"
                            ? "Permanently delete your account and remove any shared space?"
                            : "Remove the shared space for both members?"}{" "}
                          {confirm === "block" &&
                            "Future invitations between you will also be blocked."}
                        </p>
                      )}
                      <button className="dark">Confirm {confirm}</button>
                      <button
                        type="button"
                        className="plain"
                        onClick={() => setConfirm("")}
                      >
                        Cancel
                      </button>
                    </form>
                  )}
                </>
              )}
            </>
          )}
          {panel === "notifications" &&
            (data.space && id && data.partner ? (
              <>
                <WatchInvite
                  variant="inbox"
                  space={data.space.id}
                  user={id}
                  partner={data.partner.display_name}
                  onAccept={() => open(null)}
                />
                <NudgeInbox
                  space={data.space.id}
                  user={id}
                  partner={data.partner.display_name}
                />
              </>
            ) : (
              <p>Pair with your partner to receive alerts here.</p>
            ))}
          {panel === "garden" && (
            <div className="empty">
              <GardenArt />
              <h3>A peek at your garden</h3>
              <p>Planting and garden customization arrive in Phase 4.</p>
            </div>
          )}
          {panel === "question" && (
            <RelationshipFeature kind="question" data={data} />
          )}
          {panel === "memories" && (
            <RelationshipFeature kind="memory" data={data} />
          )}
          {(panel === "jar" ||
            panel === "letter" ||
            panel === "bucket" ||
            panel === "cycle" ||
            panel === "mood") && (
            <RelationshipFeature kind={panel} data={data} />
          )}
          {panel === "countdown" && (
            <>
              <div className="empty">
                <CalendarHeart />
                <h3>Dates to remember</h3>
                <p>
                  {data.space?.start_date
                    ? "Anniversary · " + untilAnnual(data.space.start_date)
                    : "Add your relationship start date after pairing."}
                </p>
                {data.profile?.birthday && (
                  <p>Your birthday · {untilAnnual(data.profile.birthday)}</p>
                )}
                <button
                  className="secondary"
                  onClick={() =>
                    open(
                      data.space
                        ? "space"
                        : data.profile
                          ? "pair"
                          : "onboarding",
                    )
                  }
                >
                  {data.space ? "Edit date" : "Set up our space"}
                </button>
              </div>
              <RelationshipFeature kind="countdown" data={data} />
            </>
          )}
        </fieldset>
        {err && (
          <p className="error" role="alert">
            {err}
          </p>
        )}
        {note && (
          <p className="notice" role="status">
            {note}
          </p>
        )}
      </motion.div>
    </dialog>
  );
}
