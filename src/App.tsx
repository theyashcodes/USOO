import WatchInvite from "./components/WatchInvite";
import { dailyPrompt, today } from "./lib/relationship";
import { lazy, Suspense, useEffect, useState } from "react";
import { NavLink, Route, Routes, useLocation, Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  House,
  Clapperboard,
  MessagesSquare,
  HeartPulse,
  Gift,
  Settings2,
  Bell,
  ArrowUpRight,
  Heart,
  ChevronDown,
  Sun,
  UserRoundPlus,
  Camera,
  Mail,
  Sprout,
  CalendarHeart,
  SlidersHorizontal,
  MessageCircleHeart,
  Sparkles,
  Plus,
  ChevronRight,
  ShieldCheck,
  BookHeart,
  Menu,
  X,
} from "lucide-react";
import { Meadow, GardenArt } from "./components/Art";
import InstallApp from "./components/InstallApp";
import {
  db,
  getData,
  invitationCode,
  localId,
  widgets,
  type HomeData,
} from "./lib/data";
import { features } from "./lib/features";
import { usePanel } from "./lib/ui";
const TabSharePanel = lazy(() => import("./components/TabShare"));
const Dialog = lazy(() => import("./pages/Dialog"));
const CoreChat = lazy(() => import("./pages/CoreChat"));
const WatchRoom = lazy(() => import("./pages/WatchRoom"));
const Timeline = lazy(() => import("./pages/Timeline"));
const nav = [
  { name: "Our Space", short: "Home", path: "/", Icon: House, enabled: true },
  {
    name: "Watch Together",
    short: "Watch",
    path: "/watch",
    Icon: Clapperboard,
    enabled: true,
  },
  {
    name: "Chat",
    short: "Chat",
    path: "/chat",
    Icon: MessagesSquare,
    enabled: true,
  },
  {
    name: "Care",
    short: "Care",
    path: "/care",
    Icon: HeartPulse,
    enabled: features.care,
  },
  {
    name: "Gifts",
    short: "Gifts",
    path: "/gifts",
    Icon: Gift,
    enabled: features.gifts,
  },
].filter((item) => item.enabled);
const previews: Record<string, [string, string, typeof House]> = {
  gifts: [
    "Gift finder",
    "Gift wishlists and curated merchant listings arrive in Phase 6.",
    Gift,
  ],
  studio: [
    "Surprise Studio",
    "Personalized cards, envelopes and celebration templates arrive in Phase 5.",
    Mail,
  ],
  activities: [
    "Shared activities",
    "Quizzes, date ideas and memory puzzles arrive in Phase 4.",
    Sparkles,
  ],
};
const quick = [
  {
    title: "Watch Together",
    icon: Clapperboard,
    color: "blue",
    path: "/watch",
    enabled: true,
  },
  {
    title: "Chat",
    icon: MessagesSquare,
    color: "pink",
    path: "/chat",
    enabled: !features.timeline && !features.studio && !features.activities,
  },
  {
    title: "Our Timeline",
    icon: Camera,
    color: "peach",
    path: "/timeline",
    enabled: features.timeline,
  },
  {
    title: "Surprise Studio",
    icon: Mail,
    color: "pink",
    path: "/studio",
    enabled: features.studio,
  },
  {
    title: "Shared Activities",
    icon: Sparkles,
    color: "mint",
    path: "/activities",
    enabled: features.activities,
  },
].filter((item) => item.enabled);
const empty: HomeData = {
  profile: null,
  partner: null,
  space: null,
  invite: null,
  widgets,
};
export default function App() {
  const [id, setId] = useState<string | null>(db ? null : localId),
    [menu, setMenu] = useState(false),
    [authReady, setReady] = useState(!db);
  const { panel, open } = usePanel(),
    loc = useLocation(),
    client = useQueryClient();
  const query = useQuery({
    queryKey: ["home", id],
    queryFn: () => getData(id),
    enabled: authReady,
  });
  const data = query.data || empty,
    refresh = async () => {
      await client.invalidateQueries({ queryKey: ["home"] });
    };
  useEffect(() => {
    if (!db) return;
    const { data: s } = db.auth.onAuthStateChange((_e, s) => {
      setId(s?.user.id || null);
      setReady(true);
      if (!s) client.removeQueries({ queryKey: ["home"], type: "inactive" });
    });
    return () => s.subscription.unsubscribe();
  }, [client]);
  useEffect(() => {
    if (!db) {
      const fn = () => {
        void client.invalidateQueries({ queryKey: ["home"] });
      };
      window.addEventListener("storage", fn);
      return () => window.removeEventListener("storage", fn);
    }
  }, [client]);
  useEffect(() => {
    if (invitationCode()) open("pair");
  }, [open]);
  useEffect(() => {
    if (id && query.isSuccess && !data.profile) open("onboarding");
  }, [id, query.isSuccess, data.profile, open]);
  useEffect(() => {
    setMenu(false);
    window.scrollTo(0, 0);
  }, [loc.pathname]);
  const selected =
    nav.find((n) => n.path === loc.pathname)?.name ||
    (loc.pathname === "/timeline" ? "Our Timeline" : undefined) ||
    previews[loc.pathname.slice(1)]?.[0] ||
    "Our Space";
  const account = () => open(data.profile ? "profile" : "onboarding");
  return (
    <div className="shell">
      {menu && (
        <button
          aria-label="Close navigation"
          className="scrim"
          onClick={() => setMenu(false)}
        />
      )}
      <aside className={menu ? "sidebar visible" : "sidebar"}>
        <Link to="/" className="brand">
          <img
            className="brand-logo"
            src="/brand/usoo.png"
            alt="USOO"
            width="100"
            height="100"
          />
          <small>Together feels better.</small>
        </Link>
        <div className="rail-label">WORKSPACE</div>
        <nav>
          {nav.map(({ path, name, Icon }) => (
            <NavLink key={path} to={path} end>
              <Icon size={19} />
              {name}
            </NavLink>
          ))}
        </nav>
        {(features.timeline || features.garden || features.studio) && (
          <>
            <div className="rail-label second">YOUR COLLECTION</div>
            <nav>
              {features.timeline && (
                <NavLink to="/timeline" onClick={() => setMenu(false)}>
                  <Camera size={18} />
                  Our Timeline
                </NavLink>
              )}
              {features.garden && (
                <button
                  onClick={() => {
                    setMenu(false);
                    open("garden");
                  }}
                >
                  <Sprout size={18} />
                  Little Garden
                </button>
              )}
              {features.studio && (
                <NavLink to="/studio">
                  <Mail size={18} />
                  Surprise Studio
                </NavLink>
              )}
            </nav>
          </>
        )}
        <div className="rail-bottom">
          <InstallApp />
          <button
            onClick={() => {
              setMenu(false);
              open("settings");
            }}
          >
            <Settings2 size={17} />
            Settings
          </button>
          <button
            onClick={() => {
              setMenu(false);
              open("privacy");
            }}
          >
            <ShieldCheck size={17} />
            Privacy center
          </button>
          <div className="mode">
            <b />
            {db ? "Connected workspace" : "Local development"}
          </div>
        </div>
      </aside>
      <div className={loc.pathname === "/chat" ? "maincol chat-active" : "maincol"}>
        <header>
          <div className="breadcrumb">
            <button
              className="mobile-menu"
              aria-label="Open menu"
              onClick={() => setMenu(!menu)}
            >
              {menu ? <X /> : <Menu />}
            </button>
            <Link to="/" className="mobile-brand" aria-label="USOO home">
              <img src="/brand/usoo.png" width="38" height="38" alt="" />
            </Link>
            <House size={16} />
            <span>/</span>
            {selected}
          </div>
          <div className="account">
            <button
              aria-label="Notifications"
              className="bell"
              onClick={() => open("notifications")}
            >
              <Bell size={18} />
            </button>
            <span className="divider" />
            <button className="account-btn" onClick={account}>
              <span className="avatar">
                {data.profile?.avatar ? (
                  <img src={data.profile.avatar} alt="" />
                ) : (
                  (data.profile?.display_name || "Y")[0].toUpperCase()
                )}
              </span>
              {data.profile?.display_name || "You"}
              <ChevronDown size={14} />
            </button>
          </div>
        </header>
        <main>
          {data.space && data.profile && data.partner && (
            <Suspense fallback={null}>
              <TabSharePanel
                key={data.space.id + data.profile.id}
                space={data.space.id}
                user={data.profile.id}
                partner={data.partner.display_name}
              />
            </Suspense>
          )}
          {data.space && data.profile && data.partner && (
            <WatchInvite
              key={data.space.id + data.profile.id}
              variant="banner"
              space={data.space.id}
              user={data.profile.id}
              partner={data.partner.display_name}
            />
          )}

          {query.isError ? (
            <div role="alert">
              Your space could not load.{" "}
              <button onClick={() => query.refetch()}>Try again</button>
            </div>
          ) : !authReady || query.isPending ? (
            <p>Opening your space…</p>
          ) : (
            <Routes>
              <Route path="/" element={<Dashboard data={data} />} />
              <Route
                path="/timeline"
                element={
                  <Suspense fallback={<p>Opening Our Timeline…</p>}>
                    <Timeline data={data} />
                  </Suspense>
                }
              />
              <Route
                path="/care"
                element={
                  <section className="core-page">
                    <div className="core-heading">
                      <div>
                        <h1>Care</h1>
                        <p>A quiet place to check in with yourself.</p>
                      </div>
                    </div>
                    <div className="widgetgrid">
                      <button
                        className="smallcard"
                        onClick={() => open("mood")}
                      >
                        <span className="tileicon peach">
                          <Sun size={20} />
                        </span>
                        <div>
                          <strong>Mood check-in</strong>
                          <small>Private by default</small>
                        </div>
                        <ChevronRight size={16} />
                      </button>
                      <button
                        className="smallcard"
                        onClick={() => open("cycle")}
                      >
                        <span className="tileicon lavender">
                          <HeartPulse size={20} />
                        </span>
                        <div>
                          <strong>Cycle tracker</strong>
                          <small>Private period and symptom history</small>
                        </div>
                        <ChevronRight size={16} />
                      </button>
                    </div>
                  </section>
                }
              />

              {[
                { path: "/chat", title: "Chat", Page: CoreChat },
                { path: "/watch", title: "Watch Together", Page: WatchRoom },
              ].map(({ path, title, Page }) => (
                <Route
                  key={path}
                  path={path}
                  element={
                    data.space && data.profile && data.partner ? (
                      <Suspense fallback={<p>Opening {title}…</p>}>
                        <Page
                          key={data.space.id}
                          space={data.space.id}
                          user={data.profile.id}
                          partner={data.partner.display_name}
                        />
                      </Suspense>
                    ) : (
                      <section className="preview">
                        <h1>{title}</h1>
                        <p>Pair with your partner to open this shared space.</p>
                        <button
                          className="dark"
                          onClick={() =>
                            open(data.profile ? "pair" : "onboarding")
                          }
                        >
                          Invite your partner
                        </button>
                      </section>
                    )
                  }
                />
              ))}

              {Object.entries(previews).map(([path, [title, body, Icon]]) => (
                <Route
                  key={path}
                  path={"/" + path}
                  element={
                    <section className="preview">
                      <span className="tileicon lavender">
                        <Icon />
                      </span>
                      <h1>{title}</h1>
                      <p>{body}</p>
                      <Link to="/" className="secondary">
                        Back to Our Space
                      </Link>
                    </section>
                  }
                />
              ))}
              <Route
                path="*"
                element={
                  <section>
                    <h1>Page not found</h1>
                    <Link to="/">Our Space</Link>
                  </section>
                }
              />
            </Routes>
          )}
        </main>
      </div>
      <nav className="bottomnav">
        {nav.map(({ path, short, Icon }) => (
          <NavLink key={path} end to={path}>
            <Icon size={19} />
            {short}
          </NavLink>
        ))}
      </nav>
      {panel && (
        <Suspense
          fallback={
            <div role="status" className="loading">
              Loading…
            </div>
          }
        >
          <Dialog
            key={panel}
            panel={panel}
            data={data}
            id={id}
            setId={setId}
            refresh={refresh}
          />
        </Suspense>
      )}
    </div>
  );
}
function Dashboard({ data }: { data: HomeData }) {
  const open = usePanel((s) => s.open),
    { profile, partner, space } = data;
  const days = space?.start_date
    ? Math.max(
        0,
        Math.floor(
          (Date.parse(new Date().toLocaleDateString("en-CA") + "T00:00:00Z") -
            Date.parse(space.start_date)) /
            86400000,
        ),
      )
    : null;
  const now = new Date(),
    date = now.toLocaleDateString("en-US", {
      weekday: "long",
      month: "long",
      day: "numeric",
    });
  return (
    <>
      <div className="heading">
        <div>
          <div className="date">
            <Sun size={15} />
            {date}
          </div>
          <h1>
            Our Space<span className="heading-dot">.</span>
          </h1>
          <p>Your little corner of the world, together.</p>
        </div>
        <button
          className="secondary customize"
          onClick={() => open("settings")}
        >
          <SlidersHorizontal size={15} />
          Customize
        </button>
      </div>
      <section className="hero">
        <div className="hero-copy">
          <div className="pill">
            <Heart size={12} fill="currentColor" /> YOUR SHARED SPACE
          </div>
          <h2>{space?.nickname || "Together feels better."}</h2>
          <p>
            {partner
              ? `${profile?.display_name} & ${partner.display_name}${days !== null ? " · " + days + " days together" : ""}`
              : "A cozy home for you and your favorite person."}
          </p>
          <button
            className="dark"
            onClick={() =>
              open(partner ? "space" : profile ? "pair" : "onboarding")
            }
          >
            {partner ? <House size={16} /> : <UserRoundPlus size={16} />}{" "}
            {partner ? "Manage our space" : "Invite your partner"}
          </button>
        </div>
        <Meadow />
      </section>
      <section className="quick-section">
        <h2>Quick access</h2>
        <div className="quickgrid">
          {quick.map(({ title, icon: Icon, color, path }) => (
            <Link key={title} to={path} className="quick">
              <span className={"tileicon " + color}>
                <Icon size={23} />
              </span>
              <strong>{title}</strong>
              <ArrowUpRight className="jump" size={14} />
            </Link>
          ))}
        </div>
      </section>
      {features.dailyMoments && (
        <>
          <div className="sectionhead">
            <h2>Daily moments</h2>
          </div>
          <div className="widgetgrid">
            {data.widgets.map((w) =>
              w === "question" ? (
                <article key={w} className="moment question">
                  <div className="eyebrow">
                    <MessageCircleHeart size={16} /> DAILY QUESTION
                  </div>
                  <h3>{dailyPrompt(today())[1]}</h3>
                  <button className="textbtn" onClick={() => open("question")}>
                    Open question <ChevronRight size={14} />
                  </button>
                  <span aria-hidden="true" className="bubbles">
                    <MessagesSquare />
                  </span>
                </article>
              ) : w === "garden" ? (
                <article key={w} className="moment garden">
                  <div className="eyebrow">
                    <Sprout size={17} /> LITTLE GARDEN
                  </div>
                  <h3>Our little garden</h3>
                  <p>A little green space to grow together.</p>
                  <button className="textbtn" onClick={() => open("garden")}>
                    Visit garden <ChevronRight size={14} />
                  </button>
                  <GardenArt />
                </article>
              ) : w === "countdown" ? (
                <button key={w} className="smallcard" onClick={() => open(w)}>
                  <span className="tileicon peach">
                    <CalendarHeart />
                  </span>
                  <div>
                    <strong>Special dates</strong>
                    <small>
                      {space?.start_date || "Your dates at a glance"}
                    </small>
                  </div>
                  <ChevronRight size={16} />
                </button>
              ) : w === "memories" ? (
                <Link key={w} to="/timeline" className="smallcard">
                  <span className="tileicon blue">
                    <BookHeart />
                  </span>
                  <div>
                    <strong>Recent memories</strong>
                    <small>Your shared scrapbook</small>
                  </div>
                  <ChevronRight size={16} />
                </Link>
              ) : null,
            )}
          </div>
        </>
      )}
      {features.relationshipShortcuts && (
        <section className="quick-section">
          <h2>For the two of you</h2>
          <div className="quickgrid relationship-shortcuts">
            {(
              [
                { panel: "jar", title: "Love Jar", Icon: Heart, color: "pink" },
                {
                  panel: "letter",
                  title: "Open When letters",
                  Icon: Mail,
                  color: "lavender",
                },
                {
                  panel: "bucket",
                  title: "Shared bucket list",
                  Icon: BookHeart,
                  color: "mint",
                },
              ] as const
            ).map(({ panel, title, Icon, color }) => (
              <button key={panel} className="quick" onClick={() => open(panel)}>
                <span className={"tileicon " + color}>
                  <Icon size={20} />
                </span>
                <strong>{title}</strong>
                <ArrowUpRight className="jump" size={14} />
              </button>
            ))}
          </div>
        </section>
      )}
      {features.dailyMoments && !data.widgets.length && (
        <button className="secondary" onClick={() => open("settings")}>
          <Plus size={15} />
          Add widgets
        </button>
      )}
    </>
  );
}
