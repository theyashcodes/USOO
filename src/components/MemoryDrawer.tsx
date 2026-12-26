import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { ImagePlus, Lock, Sparkles, Upload, Users, X } from "lucide-react";
import { memoryThumbnail } from "../lib/profile";
import {
  localDay,
  type Entry,
  type EntryInput,
  type MemoryCategory,
} from "../lib/relationship";
import CustomDatePicker, { formatMemoryDate } from "./CustomDatePicker";
import { memoryPhotos } from "./MemoryLightbox";

const CATEGORIES: { label: MemoryCategory; color: string }[] = [
  { label: "Adventures", color: "peach" },
  { label: "Celebrations", color: "pink" },
  { label: "Little Things", color: "mint" },
  { label: "Special Days", color: "lavender" },
];

const MOODS = ["Happy", "Cozy", "Grateful", "Playful", "Nostalgic", "Loved"];

export default function MemoryDrawer({
  editing,
  space,
  partner,
  busy,
  error,
  onClose,
  onSave,
}: {
  editing: Entry | null;
  space?: string;
  partner?: string;
  busy: boolean;
  error: string;
  onClose: () => void;
  onSave: (payload: {
    input: EntryInput;
    editing: Entry | null;
  }) => Promise<void>;
}) {
  const reduce = useReducedMotion();
  const fileInputId = useId();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [title, setTitle] = useState(editing?.title ?? "");
  const [day, setDay] = useState(editing?.day ?? localDay());
  const [body, setBody] = useState(editing?.body ?? "");
  const [category, setCategory] = useState<MemoryCategory | null>(
    editing?.category ?? null,
  );
  const [mood, setMood] = useState<string>(editing?.mood ?? "");
  const [photos, setPhotos] = useState<string[]>(
    editing ? memoryPhotos(editing) : [],
  );
  const [shared, setShared] = useState(
    editing ? Boolean(editing.workspace_id) : Boolean(space),
  );
  const [dragging, setDragging] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [localError, setLocalError] = useState("");

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const activeColor =
    CATEGORIES.find((c) => c.label === category)?.color ??
    editing?.color ??
    "blue";

  async function handleFiles(fileList: FileList | null) {
    if (!fileList?.length) return;
    setLocalError("");
    const remaining = 6 - photos.length;
    if (remaining <= 0) {
      setLocalError("You can attach up to 6 photos per memory.");
      return;
    }
    setPhotoBusy(true);
    try {
      const selected = Array.from(fileList).slice(0, remaining);
      const encoded = await Promise.all(selected.map(memoryThumbnail));
      setPhotos((prev) => [...prev, ...encoded]);
      if (fileList.length > remaining) {
        setLocalError("Added the first 6 photos for this memory.");
      }
    } catch (err) {
      setLocalError(
        err instanceof Error ? err.message : "Could not process that photo.",
      );
    } finally {
      setPhotoBusy(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (busy || photoBusy) return;
    if (!title.trim()) {
      setLocalError("Give this memory a title.");
      return;
    }
    setLocalError("");
    await onSave({
      editing,
      input: {
        kind: "memory",
        title: title.trim(),
        body: body.trim(),
        day: day || null,
        end_day: null,
        unlock_at: null,
        photo: photos[0] ?? null,
        photos,
        mood: mood || null,
        category,
        workspace_id: space && shared ? space : null,
        color: activeColor,
      },
    });
  }

  return (
    <div
      className="tl-drawer-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={editing ? "Edit memory" : "Save a little moment"}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <motion.div
        className="tl-drawer"
        initial={reduce ? false : { x: 36, opacity: 0 }}
        animate={{ x: 0, opacity: 1 }}
        transition={{ duration: reduce ? 0 : 0.22 }}
      >
        <div className="tl-drawer-header">
          <div>
            <span className="tl-drawer-eyebrow">
              <Sparkles size={13} /> OUR TIMELINE
            </span>
            <h2>{editing ? "Edit this moment." : "Save a little moment."}</h2>
          </div>
          <button
            type="button"
            className="tl-drawer-close"
            aria-label="Close memory drawer"
            onClick={onClose}
          >
            <X size={18} />
          </button>
        </div>

        <div className="tl-drawer-body">
          <form className="tl-drawer-form" onSubmit={handleSubmit}>
            <div className="tl-field">
              <label htmlFor="tl-memory-title">Memory title</label>
              <input
                id="tl-memory-title"
                className="tl-input"
                required
                maxLength={120}
                placeholder="Sunday coffee by the window…"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>

            <div className="tl-field">
              <span className="tl-field-label">Date</span>
              <CustomDatePicker value={day} onChange={setDay} />
            </div>

            <div className="tl-field">
              <span className="tl-field-label">
                Photographs ({photos.length}/6)
              </span>
              <div
                className={`tl-dropzone${dragging ? " dragging" : ""}`}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragging(false);
                  void handleFiles(e.dataTransfer.files);
                }}
              >
                <input
                  id={fileInputId}
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept="image/png,image/jpeg,image/webp"
                  className="sr-only"
                  onChange={(e) => void handleFiles(e.target.files)}
                />
                <label htmlFor={fileInputId} className="tl-dropzone-label">
                  <span className="tl-dropzone-icon">
                    {photoBusy ? <Upload size={18} /> : <ImagePlus size={18} />}
                  </span>
                  <strong>
                    {photoBusy
                      ? "Preparing photographs…"
                      : "Drag photos here or browse"}
                  </strong>
                  <small>JPG, PNG or WebP · Up to 6 snapshots</small>
                </label>
              </div>

              {photos.length > 0 && (
                <div className="tl-photo-previews">
                  {photos.map((src, i) => (
                    <div key={`${i}-${src.slice(-16)}`} className="tl-thumb">
                      <img src={src} alt={`Selected memory photo ${i + 1}`} />
                      {i === 0 && <span className="tl-thumb-cover">Cover</span>}
                      <button
                        type="button"
                        className="tl-thumb-remove"
                        aria-label={`Remove photo ${i + 1}`}
                        onClick={() =>
                          setPhotos((prev) =>
                            prev.filter((_, idx) => idx !== i),
                          )
                        }
                      >
                        <X size={12} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="tl-field">
              <label htmlFor="tl-memory-caption">Journal caption</label>
              <textarea
                id="tl-memory-caption"
                className="tl-journal-textarea"
                rows={4}
                maxLength={2000}
                placeholder="Write a few lines about how it felt…"
                value={body}
                onChange={(e) => setBody(e.target.value)}
              />
            </div>

            <div className="tl-field">
              <span className="tl-field-label">Category (optional)</span>
              <div className="tl-pill-group">
                {CATEGORIES.map((item) => {
                  const active = category === item.label;
                  return (
                    <button
                      key={item.label}
                      type="button"
                      className={`tl-choice-pill tint-${item.color}${active ? " active" : ""}`}
                      onClick={() => setCategory(active ? null : item.label)}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="tl-field">
              <span className="tl-field-label">Mood (optional)</span>
              <div className="tl-pill-group">
                {MOODS.map((m) => {
                  const active = mood === m;
                  return (
                    <button
                      key={m}
                      type="button"
                      className={`tl-choice-pill${active ? " active" : ""}`}
                      onClick={() => setMood(active ? "" : m)}
                    >
                      {m}
                    </button>
                  );
                })}
              </div>
            </div>

            {space && (
              <button
                type="button"
                className={`tl-share-toggle${shared ? " on" : ""}`}
                role="switch"
                aria-checked={shared}
                onClick={() => setShared((s) => !s)}
              >
                <span className="tl-share-copy">
                  {shared ? <Users size={15} /> : <Lock size={15} />}
                  <span>
                    {shared
                      ? `Shared with ${partner || "partner"}`
                      : "Private to you"}
                  </span>
                </span>
                <span className="tl-switch-track" aria-hidden="true">
                  <span className="tl-switch-thumb" />
                </span>
              </button>
            )}

            {(localError || error) && (
              <p role="alert" className="error">
                {localError || error}
              </p>
            )}

            <div className="tl-drawer-actions">
              <button type="button" className="secondary" onClick={onClose}>
                Cancel
              </button>
              <button
                type="submit"
                className="dark"
                disabled={busy || photoBusy}
              >
                {editing ? "Save changes" : "Save memory"}
              </button>
            </div>
          </form>

          <aside className="tl-live-preview" aria-label="Live memory preview">
            <span className="tl-preview-label">LIVE PREVIEW</span>
            <article className={`tl-card tint-${activeColor} preview-card`}>
              <span className="tl-tape" aria-hidden="true" />
              {photos.length > 0 && (
                <div className="tl-polaroid">
                  <img src={photos[0]} alt="Live preview" />
                  {photos.length > 1 && (
                    <span className="tl-photo-count">+{photos.length - 1}</span>
                  )}
                </div>
              )}
              <div className="tl-card-meta">
                <span className="tl-hand-date">
                  {day ? formatMemoryDate(day) : "Anytime"}
                </span>
                {category && (
                  <span className={`tl-tag tint-${activeColor}`}>
                    {category}
                  </span>
                )}
              </div>
              <h3>{title.trim() || "Your memory title"}</h3>
              <p className="tl-card-caption">
                {body.trim() || "Your journal note will appear right here…"}
              </p>
              {mood && <span className="tl-mood-note">Mood: {mood}</span>}
            </article>
          </aside>
        </div>
      </motion.div>
    </div>
  );
}
