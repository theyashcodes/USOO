import { useState } from "react";
import { Check, Sparkles, Users, User, X } from "lucide-react";
import { type ChatTheme } from "../lib/chatThemes";

export default function ChatThemeDrawer({
  themes,
  activeTheme,
  useSharedTheme,
  sharedThemeId,
  personalThemeId,
  onSelectTheme,
  onToggleScope,
  onClose,
}: {
  themes: ChatTheme[];
  activeTheme: ChatTheme;
  useSharedTheme: boolean;
  sharedThemeId: string;
  personalThemeId: string | null;
  onSelectTheme: (theme: ChatTheme, scope: "shared" | "personal") => Promise<void>;
  onToggleScope: (useShared: boolean) => Promise<void>;
  onClose: () => void;
}) {
  const [scope, setScope] = useState<"shared" | "personal">(
    useSharedTheme ? "shared" : "personal",
  );
  const [previewId, setPreviewId] = useState<string>(
    scope === "shared" ? sharedThemeId : personalThemeId || activeTheme.id,
  );
  const [busy, setBusy] = useState(false);

  const previewTheme =
    themes.find((t) => t.id === previewId) ?? activeTheme;
  const appliedId =
    scope === "shared" ? sharedThemeId : personalThemeId || activeTheme.id;

  return (
    <div
      className="chat-drawer-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Conversation themes"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="chat-drawer">
        <div className="chat-drawer-head">
          <div>
            <h2>Chat Themes</h2>
            <p>Preview a look or share one with your person.</p>
          </div>
          <button
            type="button"
            className="chat-icon-btn"
            aria-label="Close theme drawer"
            onClick={onClose}
          >
            <X size={18} />
          </button>
        </div>

        <div className="chat-drawer-body">
          <div className="chat-theme-scope" role="tablist" aria-label="Theme mode">
            <button
              type="button"
              role="tab"
              aria-selected={scope === "shared"}
              className={scope === "shared" ? "active" : undefined}
              onClick={async () => {
                setScope("shared");
                setPreviewId(sharedThemeId);
                await onToggleScope(true);
              }}
            >
              <Users size={14} /> Shared theme
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={scope === "personal"}
              className={scope === "personal" ? "active" : undefined}
              onClick={async () => {
                setScope("personal");
                setPreviewId(personalThemeId || activeTheme.id);
                await onToggleScope(false);
              }}
            >
              <User size={14} /> Personal only
            </button>
          </div>

          <div className="chat-theme-grid">
            {themes.map((theme) => {
              const selected = theme.id === appliedId;
              const previewing = theme.id === previewId;
              return (
                <button
                  key={theme.id}
                  type="button"
                  className={`chat-theme-card${previewing ? " previewing" : ""}${selected ? " selected" : ""}`}
                  onClick={() => setPreviewId(theme.id)}
                >
                  <div
                    className="chat-theme-mini"
                    style={{
                      background: theme.tokens.bg,
                      borderColor: theme.tokens.border,
                    }}
                  >
                    <div className="chat-theme-mini-top">
                      <span>{theme.icon}</span>
                      {selected && (
                        <span
                          className="chat-theme-check"
                          style={{
                            background: theme.tokens.accent,
                            color: theme.tokens.accentText,
                          }}
                        >
                          <Check size={11} />
                        </span>
                      )}
                    </div>
                    <div
                      className="mini-bubble in"
                      style={{ background: theme.tokens.incomingBg }}
                    />
                    <div
                      className="mini-bubble out"
                      style={{ background: theme.tokens.outgoingBg }}
                    />
                    <div
                      className="mini-bubble in short"
                      style={{ background: theme.tokens.incomingBg }}
                    />
                  </div>
                  <strong>{theme.name}</strong>
                  {theme.seasonal && (
                    <span className="chat-theme-seasonal">
                      <Sparkles size={10} /> {theme.seasonal}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="chat-theme-preview-wrap">
            <span className="chat-section-label">Interactive theme preview</span>
            <div
              className="chat-theme-live"
              style={{
                background: previewTheme.tokens.bg,
                borderColor: previewTheme.tokens.border,
              }}
            >
              <div
                className="chat-theme-live-title"
                style={{ color: previewTheme.tokens.muted }}
              >
                {previewTheme.icon} {previewTheme.name}
              </div>
              <div
                className="chat-theme-live-bubble in"
                style={{
                  background: previewTheme.tokens.incomingBg,
                  color: previewTheme.tokens.incomingText,
                }}
              >
                Have a lovely day!
              </div>
              <div
                className="chat-theme-live-bubble out"
                style={{
                  background: previewTheme.tokens.outgoingBg,
                  color: previewTheme.tokens.outgoingText,
                }}
              >
                You too! ✨
              </div>
            </div>
          </div>

          <div className="chat-drawer-footer">
            <button
              type="button"
              className="dark"
              disabled={busy || previewTheme.id === appliedId}
              onClick={async () => {
                setBusy(true);
                try {
                  await onSelectTheme(previewTheme, scope);
                } finally {
                  setBusy(false);
                }
              }}
            >
              {previewTheme.id === appliedId
                ? "Applied"
                : scope === "shared"
                  ? `Apply ${previewTheme.name} for both`
                  : `Apply ${previewTheme.name} for me`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
