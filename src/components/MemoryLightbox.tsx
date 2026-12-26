import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import {
  ChevronLeft,
  ChevronRight,
  Heart,
  Lock,
  Pencil,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { type Entry } from "../lib/relationship";
import { formatMemoryDate } from "./CustomDatePicker";

export function memoryPhotos(entry: Entry): string[] {
  if (entry.photos?.length) return entry.photos;
  return entry.photo ? [entry.photo] : [];
}

export default function MemoryLightbox({
  entry,
  mine,
  partner,
  onClose,
  onEdit,
  onDelete,
  onToggleFavorite,
}: {
  entry: Entry;
  mine: boolean;
  partner?: string;
  onClose: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onToggleFavorite: () => void;
}) {
  const photos = memoryPhotos(entry);
  const [index, setIndex] = useState(0);
  const reduce = useReducedMotion();

  useEffect(() => {
    setIndex(0);
  }, [entry.id]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
      if (event.key === "ArrowLeft" && photos.length > 1) {
        setIndex((i) => (i - 1 + photos.length) % photos.length);
      }
      if (event.key === "ArrowRight" && photos.length > 1) {
        setIndex((i) => (i + 1) % photos.length);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose, photos.length]);

  return (
    <div
      className="tl-lightbox-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={entry.title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <motion.div
        className="tl-lightbox"
        initial={reduce ? false : { opacity: 0, scale: 0.97, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: reduce ? 0 : 0.2 }}
      >
        <button
          type="button"
          className="tl-lightbox-close"
          aria-label="Close memory details"
          onClick={onClose}
        >
          <X size={18} />
        </button>

        <div className="tl-lightbox-grid">
          {photos.length > 0 && (
            <div className="tl-lightbox-media">
              <div className="tl-polaroid tl-polaroid-lg">
                <span className="tl-tape" aria-hidden="true" />
                <img
                  src={photos[index] || photos[0]}
                  alt={`${entry.title} — photo ${index + 1}`}
                />
                {photos.length > 1 && (
                  <div className="tl-lightbox-nav">
                    <button
                      type="button"
                      aria-label="Previous photo"
                      onClick={() =>
                        setIndex((i) => (i - 1 + photos.length) % photos.length)
                      }
                    >
                      <ChevronLeft size={16} />
                    </button>
                    <span>
                      {index + 1} / {photos.length}
                    </span>
                    <button
                      type="button"
                      aria-label="Next photo"
                      onClick={() => setIndex((i) => (i + 1) % photos.length)}
                    >
                      <ChevronRight size={16} />
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          <div className="tl-lightbox-body">
            <div className="tl-lightbox-meta">
              {entry.day && (
                <span className="tl-hand-date">
                  {formatMemoryDate(entry.day)}
                </span>
              )}
              <span className="tl-visibility-tag">
                {entry.workspace_id ? (
                  <>
                    <Users size={12} /> Shared{partner ? ` with ${partner}` : ""}
                  </>
                ) : (
                  <>
                    <Lock size={12} /> Private
                  </>
                )}
              </span>
            </div>

            <h2>{entry.title}</h2>

            {(entry.category || entry.mood) && (
              <div className="tl-tags">
                {entry.category && (
                  <span className={`tl-tag tint-${entry.color}`}>
                    {entry.category}
                  </span>
                )}
                {entry.mood && <span className="tl-tag">Mood: {entry.mood}</span>}
              </div>
            )}

            {entry.body ? (
              <p className="tl-lightbox-caption">{entry.body}</p>
            ) : (
              <p className="tl-lightbox-caption muted">
                No caption added for this moment.
              </p>
            )}

            {mine && (
              <div className="tl-lightbox-actions">
                <button
                  type="button"
                  className="secondary"
                  onClick={onToggleFavorite}
                >
                  <Heart
                    size={15}
                    fill={entry.favorite ? "currentColor" : "none"}
                  />
                  {entry.favorite ? "Favorited" : "Favorite"}
                </button>
                <button type="button" className="secondary" onClick={onEdit}>
                  <Pencil size={15} />
                  Edit
                </button>
                <button
                  type="button"
                  className="plain danger"
                  onClick={onDelete}
                >
                  <Trash2 size={15} />
                  Delete
                </button>
              </div>
            )}
          </div>
        </div>
      </motion.div>
    </div>
  );
}
