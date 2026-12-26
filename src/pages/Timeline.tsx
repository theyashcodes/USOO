import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { motion, useReducedMotion } from "framer-motion";
import {
  BookOpen,
  ChevronDown,
  Clock,
  Heart,
  Lock,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { EmptyAlbumArt, TimelineMascots } from "../components/Art";
import { formatMemoryDate } from "../components/CustomDatePicker";
import MemoryDrawer from "../components/MemoryDrawer";
import MemoryLightbox, { memoryPhotos } from "../components/MemoryLightbox";
import { coreError, useCoreEvents } from "../lib/core";
import { type HomeData } from "../lib/data";
import {
  addEntry,
  changeEntry,
  deleteEntry,
  entries,
  type Entry,
  type EntryInput,
} from "../lib/relationship";
import { usePanel } from "../lib/ui";

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const SCRAPBOOK_ROTATIONS = [-2.1, 1.4, -1.2, 2.0, -1.6, 1.1];

function FilterDropdown({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function onPointer(event: MouseEvent) {
      if (ref.current && !ref.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const currentLabel =
    options.find((o) => o.value === value)?.label ?? options[0]?.label ?? label;

  return (
    <div className="tl-filter-dropdown" ref={ref}>
      <button
        type="button"
        className={`tl-filter-btn${value !== "all" ? " active" : ""}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={label}
        onClick={() => setOpen((v) => !v)}
      >
        <span>{currentLabel}</span>
        <ChevronDown size={14} />
      </button>
      {open && (
        <ul className="tl-filter-menu" role="listbox" aria-label={label}>
          {options.map((opt) => (
            <li key={opt.value}>
              <button
                type="button"
                role="option"
                aria-selected={opt.value === value}
                className={opt.value === value ? "selected" : undefined}
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
              >
                {opt.label}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function groupKey(entry: Entry) {
  if (!entry.day) return "undated";
  return entry.day.slice(0, 7);
}

function groupHeading(key: string) {
  if (key === "undated") return "Timeless moments";
  const [y, m] = key.split("-").map(Number);
  if (!y || !m) return key;
  return `${MONTH_NAMES[m - 1]} ${y}`;
}

export default function Timeline({ data }: { data: HomeData }) {
  const openPanel = usePanel((s) => s.open);
  const client = useQueryClient();
  const reduce = useReducedMotion();

  const user = data.profile?.id ?? "";
  const space = data.space?.id;
  const partner = data.partner?.display_name;

  const queryKey = ["relationship", "memory", user, space ?? ""];
  const query = useQuery({
    queryKey,
    queryFn: () => entries("memory", user, space),
    enabled: Boolean(user),
  });
  useCoreEvents(space ?? "", "relationship_entries");

  const [view, setView] = useState<"timeline" | "scrapbook">("timeline");
  const [search, setSearch] = useState("");
  const [monthFilter, setMonthFilter] = useState("all");
  const [yearFilter, setYearFilter] = useState("all");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState<Entry | null>(null);
  const [lightbox, setLightbox] = useState<Entry | null>(null);
  const [menuId, setMenuId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!menuId) return;
    function closeMenu(event: MouseEvent) {
      const target = event.target as HTMLElement | null;
      if (!target?.closest(".tl-card-menu-wrap")) setMenuId(null);
    }
    document.addEventListener("mousedown", closeMenu);
    return () => document.removeEventListener("mousedown", closeMenu);
  }, [menuId]);

  const allMemories = useMemo(() => {
    const items = [...(query.data ?? [])];
    return items.sort((a, b) => {
      const da = a.day || a.created_at.slice(0, 10);
      const db = b.day || b.created_at.slice(0, 10);
      if (da !== db) return db.localeCompare(da);
      return b.created_at.localeCompare(a.created_at);
    });
  }, [query.data]);

  const availableYears = useMemo(() => {
    const years = new Set<string>();
    for (const item of allMemories) {
      if (item.day && /^\d{4}/.test(item.day)) years.add(item.day.slice(0, 4));
    }
    return [...years].sort((a, b) => b.localeCompare(a));
  }, [allMemories]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allMemories.filter((item) => {
      if (yearFilter !== "all") {
        if (!item.day || !item.day.startsWith(yearFilter)) return false;
      }
      if (monthFilter !== "all") {
        if (!item.day || item.day.slice(5, 7) !== monthFilter) return false;
      }
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.body.toLowerCase().includes(q) ||
        (item.category ?? "").toLowerCase().includes(q) ||
        (item.mood ?? "").toLowerCase().includes(q) ||
        (item.day ?? "").includes(q)
      );
    });
  }, [allMemories, yearFilter, monthFilter, search]);

  const grouped = useMemo(() => {
    const map = new Map<string, Entry[]>();
    for (const item of filtered) {
      const key = groupKey(item);
      const list = map.get(key);
      if (list) list.push(item);
      else map.set(key, [item]);
    }
    return Array.from(map.entries());
  }, [filtered]);

  async function refresh() {
    await client.invalidateQueries({ queryKey });
  }

  async function handleSave({
    input,
    editing: target,
  }: {
    input: EntryInput;
    editing: Entry | null;
  }) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      if (target) {
        await changeEntry(target, {
          title: input.title,
          body: input.body,
          day: input.day,
          photo: input.photo,
          photos: input.photos,
          color: input.color,
          mood: input.mood,
          category: input.category,
          workspace_id: input.workspace_id,
        });
      } else {
        await addEntry(user, input);
      }
      await refresh();
      setDrawerOpen(false);
      setEditing(null);
    } catch (err) {
      setError(coreError(err));
    } finally {
      setBusy(false);
    }
  }

  async function runAction(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await action();
      await refresh();
    } catch (err) {
      setError(coreError(err));
    } finally {
      setBusy(false);
    }
  }

  if (!data.profile) {
    return (
      <section className="tl-page">
        <div className="tl-empty-card">
          <EmptyAlbumArt />
          <h1>Our Timeline.</h1>
          <p>Create your profile to start saving moments together.</p>
          <button
            type="button"
            className="dark"
            onClick={() => openPanel("onboarding")}
          >
            Create your profile
          </button>
        </div>
      </section>
    );
  }

  const hasFilters =
    Boolean(search.trim()) || monthFilter !== "all" || yearFilter !== "all";
  const countLabel =
    allMemories.length === 0
      ? "0 memories"
      : hasFilters
        ? `${filtered.length} of ${allMemories.length} ${allMemories.length === 1 ? "memory" : "memories"}`
        : `${allMemories.length} ${allMemories.length === 1 ? "memory" : "memories"}`;

  let runningIndex = 0;

  return (
    <section className="tl-page">
      <header className="tl-header">
        <div className="tl-header-copy">
          <h1>
            Our Timeline<span className="heading-dot">.</span>
          </h1>
          <p>Little moments, big memories.</p>
        </div>
        <div className="tl-header-right">
          <TimelineMascots />
          <button
            type="button"
            className="dark tl-add-btn"
            onClick={() => {
              setEditing(null);
              setError("");
              setDrawerOpen(true);
            }}
          >
            <Plus size={17} />
            Add a memory
          </button>
        </div>
      </header>

      <div className="tl-toolbar">
        <div
          className="tl-view-switch"
          role="tablist"
          aria-label="Timeline view"
        >
          <button
            type="button"
            role="tab"
            aria-selected={view === "timeline"}
            className={view === "timeline" ? "active" : undefined}
            onClick={() => setView("timeline")}
          >
            <Clock size={15} />
            Timeline
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={view === "scrapbook"}
            className={view === "scrapbook" ? "active" : undefined}
            onClick={() => setView("scrapbook")}
          >
            <BookOpen size={15} />
            Scrapbook
          </button>
        </div>

        <div className="tl-filters">
          <FilterDropdown
            label="Filter by month"
            value={monthFilter}
            onChange={setMonthFilter}
            options={[
              { value: "all", label: "All months" },
              ...MONTH_NAMES.map((name, i) => ({
                value: String(i + 1).padStart(2, "0"),
                label: name,
              })),
            ]}
          />
          <FilterDropdown
            label="Filter by year"
            value={yearFilter}
            onChange={setYearFilter}
            options={[
              { value: "all", label: "All years" },
              ...availableYears.map((y) => ({ value: y, label: y })),
            ]}
          />
          <div className="tl-search-wrap">
            <Search size={15} aria-hidden="true" />
            <input
              type="search"
              aria-label="Search memories"
              placeholder="Search memories…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            {search && (
              <button
                type="button"
                className="tl-search-clear"
                aria-label="Clear search"
                onClick={() => setSearch("")}
              >
                <X size={13} />
              </button>
            )}
          </div>
          <span className="tl-counter" aria-live="polite">
            {countLabel}
          </span>
        </div>
      </div>

      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}

      {query.isPending ? (
        <div className="tl-status-card">Opening your memory book…</div>
      ) : query.isError ? (
        <div className="tl-status-card" role="alert">
          Memories could not load.{" "}
          <button
            type="button"
            className="plain"
            onClick={() => query.refetch()}
          >
            Try again
          </button>
        </div>
      ) : allMemories.length === 0 ? (
        <motion.div
          className="tl-empty-card"
          initial={reduce ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: reduce ? 0 : 0.25 }}
        >
          <EmptyAlbumArt />
          <h2>Every story starts somewhere.</h2>
          <p>Save your first little moment and watch your timeline grow.</p>
          <button
            type="button"
            className="dark"
            onClick={() => {
              setEditing(null);
              setError("");
              setDrawerOpen(true);
            }}
          >
            <Sparkles size={16} />
            Create your first memory.
          </button>
        </motion.div>
      ) : filtered.length === 0 ? (
        <div className="tl-empty-card compact">
          <h2>No memories match these filters.</h2>
          <p>Try clearing your search or choosing a different month.</p>
          <button
            type="button"
            className="secondary"
            onClick={() => {
              setSearch("");
              setMonthFilter("all");
              setYearFilter("all");
            }}
          >
            Clear filters
          </button>
        </div>
      ) : view === "timeline" ? (
        <div className="tl-stream">
          <div className="tl-spine" aria-hidden="true" />
          {grouped.map(([key, items]) => (
            <section key={key} className="tl-month-group">
              <div className="tl-month-pill">
                <span>{groupHeading(key)}</span>
              </div>
              <div className="tl-month-items">
                {items.map((entry) => {
                  const idx = runningIndex++;
                  const side = idx % 2 === 0 ? "left" : "right";
                  const photos = memoryPhotos(entry);
                  const mine = entry.owner === user;
                  const menuOpen = menuId === entry.id;
                  return (
                    <motion.div
                      key={entry.id}
                      className={`tl-row ${side}`}
                      initial={reduce ? false : { opacity: 0, y: 14 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{
                        duration: reduce ? 0 : 0.24,
                        delay: reduce ? 0 : Math.min(idx * 0.04, 0.2),
                      }}
                    >
                      <span
                        className={`tl-node tint-${entry.color}`}
                        aria-hidden="true"
                      />
                      <article className={`tl-card tint-${entry.color}`}>
                        <span className="tl-tape" aria-hidden="true" />
                        <div className="tl-card-head">
                          <div className="tl-card-meta">
                            <span className="tl-hand-date">
                              {entry.day
                                ? formatMemoryDate(entry.day)
                                : "Anytime"}
                            </span>
                            <span className="tl-vis-dot">
                              {entry.workspace_id ? (
                                <Users size={12} aria-label="Shared" />
                              ) : (
                                <Lock size={12} aria-label="Private" />
                              )}
                            </span>
                          </div>
                          {mine && (
                            <div className="tl-card-menu-wrap">
                              <button
                                type="button"
                                className="tl-menu-trigger"
                                aria-label={`Memory options for ${entry.title}`}
                                aria-expanded={menuOpen}
                                onClick={() =>
                                  setMenuId(menuOpen ? null : entry.id)
                                }
                              >
                                <MoreHorizontal size={16} />
                              </button>
                              {menuOpen && (
                                <div className="tl-card-menu" role="menu">
                                  <button
                                    type="button"
                                    role="menuitem"
                                    onClick={() => {
                                      setMenuId(null);
                                      setEditing(entry);
                                      setError("");
                                      setDrawerOpen(true);
                                    }}
                                  >
                                    <Pencil size={14} /> Edit
                                  </button>
                                  <button
                                    type="button"
                                    role="menuitem"
                                    onClick={() => {
                                      setMenuId(null);
                                      void runAction(() =>
                                        changeEntry(entry, {
                                          favorite: !entry.favorite,
                                        }),
                                      );
                                    }}
                                  >
                                    <Heart
                                      size={14}
                                      fill={
                                        entry.favorite ? "currentColor" : "none"
                                      }
                                    />
                                    {entry.favorite
                                      ? "Remove favorite"
                                      : "Favorite"}
                                  </button>
                                  {space && (
                                    <button
                                      type="button"
                                      role="menuitem"
                                      onClick={() => {
                                        setMenuId(null);
                                        void runAction(() =>
                                          changeEntry(entry, {
                                            workspace_id: entry.workspace_id
                                              ? null
                                              : space,
                                          }),
                                        );
                                      }}
                                    >
                                      {entry.workspace_id ? (
                                        <>
                                          <Lock size={14} /> Make private
                                        </>
                                      ) : (
                                        <>
                                          <Users size={14} /> Share with{" "}
                                          {partner || "partner"}
                                        </>
                                      )}
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    role="menuitem"
                                    className="danger"
                                    onClick={() => {
                                      setMenuId(null);
                                      void runAction(() => deleteEntry(entry));
                                    }}
                                  >
                                    <Trash2 size={14} /> Delete
                                  </button>
                                </div>
                              )}
                            </div>
                          )}
                        </div>

                        {photos.length > 0 && (
                          <button
                            type="button"
                            className="tl-polaroid-btn"
                            aria-label={`Open ${entry.title} photos`}
                            onClick={() => setLightbox(entry)}
                          >
                            <div className="tl-polaroid">
                              <img src={photos[0]} alt="Memory photo" />
                              {photos.length > 1 && (
                                <span className="tl-photo-count">
                                  +{photos.length - 1}
                                </span>
                              )}
                            </div>
                          </button>
                        )}

                        <h3>{entry.title}</h3>
                        {entry.body && (
                          <p className="tl-card-caption">{entry.body}</p>
                        )}

                        {(entry.category || entry.mood || entry.favorite) && (
                          <div className="tl-tags">
                            {entry.category && (
                              <span className={`tl-tag tint-${entry.color}`}>
                                {entry.category}
                              </span>
                            )}
                            {entry.mood && (
                              <span className="tl-tag">{entry.mood}</span>
                            )}
                            {entry.favorite && (
                              <span className="tl-tag fav">
                                <Heart size={11} fill="currentColor" /> Favorite
                              </span>
                            )}
                          </div>
                        )}
                      </article>
                    </motion.div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      ) : (
        <div className="tl-scrapbook-grid">
          {filtered.map((entry, idx) => {
            const photos = memoryPhotos(entry);
            const angle = SCRAPBOOK_ROTATIONS[idx % SCRAPBOOK_ROTATIONS.length];
            return (
              <motion.button
                key={entry.id}
                type="button"
                className={`tl-scrap-card tint-${entry.color}`}
                style={{
                  transform: reduce ? undefined : `rotate(${angle}deg)`,
                }}
                initial={reduce ? false : { opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{
                  duration: reduce ? 0 : 0.22,
                  delay: reduce ? 0 : Math.min(idx * 0.03, 0.18),
                }}
                onClick={() => setLightbox(entry)}
              >
                <span className="tl-tape" aria-hidden="true" />
                {photos.length > 0 ? (
                  <div className="tl-scrap-photo">
                    <img src={photos[0]} alt="Memory photo" />
                    {photos.length > 1 && (
                      <span className="tl-photo-count">
                        +{photos.length - 1}
                      </span>
                    )}
                  </div>
                ) : (
                  <div className={`tl-scrap-note tint-${entry.color}`}>
                    <Sparkles size={18} />
                    <p>{entry.body || entry.title}</p>
                  </div>
                )}
                <div className="tl-scrap-footer">
                  <span className="tl-hand-date">
                    {entry.day ? formatMemoryDate(entry.day) : "Anytime"}
                  </span>
                  <strong>{entry.title}</strong>
                </div>
              </motion.button>
            );
          })}
        </div>
      )}

      {drawerOpen && (
        <MemoryDrawer
          editing={editing}
          space={space}
          partner={partner}
          busy={busy}
          error={error}
          onClose={() => {
            setDrawerOpen(false);
            setEditing(null);
          }}
          onSave={handleSave}
        />
      )}

      {lightbox && (
        <MemoryLightbox
          entry={lightbox}
          mine={lightbox.owner === user}
          partner={partner}
          onClose={() => setLightbox(null)}
          onEdit={() => {
            const target = lightbox;
            setLightbox(null);
            setEditing(target);
            setError("");
            setDrawerOpen(true);
          }}
          onDelete={() => {
            const target = lightbox;
            setLightbox(null);
            void runAction(() => deleteEntry(target));
          }}
          onToggleFavorite={() => {
            const target = lightbox;
            void runAction(async () => {
              await changeEntry(target, { favorite: !target.favorite });
              setLightbox({ ...target, favorite: !target.favorite });
            });
          }}
        />
      )}
    </section>
  );
}
