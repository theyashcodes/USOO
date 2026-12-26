import {
  AlertTriangle,
  Bell,
  CheckCheck,
  Clock,
  EyeOff,
  Lock,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  X,
} from "lucide-react";
import {
  type ConversationSettings,
  type DisappearMode,
  type UserChatPreferences,
} from "../lib/core";
import { type E2EEState } from "../lib/e2ee";

const DISAPPEAR_OPTIONS: {
  id: string;
  label: string;
  mode: DisappearMode;
  seconds: number | null;
}[] = [
  { id: "off", label: "Off", mode: "off", seconds: null },
  {
    id: "on_leave",
    label: "After reading & leaving",
    mode: "on_leave",
    seconds: null,
  },
  { id: "10s", label: "10 seconds after reading", mode: "after_read", seconds: 10 },
  { id: "1m", label: "1 minute after reading", mode: "after_read", seconds: 60 },
  { id: "1h", label: "1 hour", mode: "after_read", seconds: 3600 },
  { id: "24h", label: "24 hours", mode: "after_read", seconds: 86400 },
  { id: "7d", label: "7 days", mode: "after_read", seconds: 604800 },
];

export default function ChatPrivacyDrawer({
  partner,
  e2ee,
  settings,
  prefs,
  onVerifyPartner,
  onChangeDisappear,
  onUpdatePrefs,
  onOpenSafety,
  onClose,
}: {
  partner: string;
  e2ee: E2EEState;
  settings: ConversationSettings;
  prefs: UserChatPreferences;
  onVerifyPartner: (verified: boolean) => void;
  onChangeDisappear: (mode: DisappearMode, seconds: number | null) => Promise<void>;
  onUpdatePrefs: (
    patch: Partial<
      Pick<
        UserChatPreferences,
        | "read_receipts"
        | "online_status"
        | "nudge_enabled"
        | "notification_preview"
        | "privacy_blur"
      >
    >,
  ) => Promise<void>;
  onOpenSafety: () => void;
  onClose: () => void;
}) {
  const activeDisappear =
    DISAPPEAR_OPTIONS.find(
      (opt) =>
        opt.mode === settings.disappear_mode &&
        opt.seconds === (settings.disappear_seconds ?? null),
    )?.id ?? "off";

  return (
    <div
      className="chat-drawer-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Conversation privacy center"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="chat-drawer">
        <div className="chat-drawer-head">
          <div>
            <h2>Privacy Center</h2>
            <p>Your personal & shared safeguards with {partner}.</p>
          </div>
          <button
            type="button"
            className="chat-icon-btn"
            aria-label="Close privacy center"
            onClick={onClose}
          >
            <X size={18} />
          </button>
        </div>

        <div className="chat-drawer-body chat-privacy-sections">
          <section className="chat-privacy-card">
            <div className="chat-privacy-title">
              <Lock size={16} />
              <h3>End-to-End Encryption</h3>
              <span
                className={`chat-status-pill${e2ee.ready ? " active" : ""}`}
              >
                {e2ee.ready ? "Active" : "Pending key"}
              </span>
            </div>
            <p className="chat-privacy-desc">
              {e2ee.ready
                ? "Messages and attachments are encrypted on your device with ECDH P-256 + HKDF-SHA-256 + AES-256-GCM before leaving your browser."
                : `Waiting for ${partner}'s device key. Once both devices open Chat, new messages are encrypted client-side.`}
            </p>
            <p className="chat-privacy-note">
              Web security note: Hosted web apps rely on browser script integrity
              and do not yet provide Signal Double Ratchet per-message forward secrecy.
            </p>
            {e2ee.keyChanged && (
              <div className="chat-key-warning" role="alert">
                <AlertTriangle size={15} />
                <span>
                  {partner}&rsquo;s device key changed. Re-verify your security code
                  below.
                </span>
              </div>
            )}
            {e2ee.safetyCode && (
              <div className="chat-safety-box">
                <div className="chat-safety-head">
                  <UserCheck size={15} />
                  <strong>Verify security identity</strong>
                </div>
                <code className="chat-safety-code">{e2ee.safetyCode}</code>
                <button
                  type="button"
                  className={e2ee.verified ? "secondary" : "dark"}
                  onClick={() => onVerifyPartner(!e2ee.verified)}
                >
                  <ShieldCheck size={15} />
                  {e2ee.verified
                    ? "Verified (tap to unverify)"
                    : "Mark security code verified"}
                </button>
              </div>
            )}
          </section>

          <section className="chat-privacy-card">
            <div className="chat-privacy-title">
              <Clock size={16} />
              <h3>Disappearing Messages</h3>
            </div>
            <p className="chat-privacy-desc">
              Changes apply to new messages and are visible to both you and{" "}
              {partner}. Recipients can still save or photograph content before it
              expires.
            </p>
            <div className="chat-disappear-grid">
              {DISAPPEAR_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  className={`chat-choice-chip${activeDisappear === opt.id ? " active" : ""}`}
                  onClick={() => void onChangeDisappear(opt.mode, opt.seconds)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </section>

          <section className="chat-privacy-card">
            <div className="chat-privacy-title">
              <EyeOff size={16} />
              <h3>Screen Capture &amp; Focus Masking</h3>
            </div>
            <p className="chat-privacy-desc">
              Web browsers cannot prevent operating-system screenshots or screen
              recordings. You can hide message content when this tab loses focus.
            </p>
            <button
              type="button"
              role="switch"
              aria-checked={prefs.privacy_blur}
              className={`chat-switch-row${prefs.privacy_blur ? " on" : ""}`}
              onClick={() =>
                void onUpdatePrefs({ privacy_blur: !prefs.privacy_blur })
              }
            >
              <span>Blur conversation when tab is hidden</span>
              <span className="tl-switch-track" aria-hidden="true">
                <span className="tl-switch-thumb" />
              </span>
            </button>
          </section>

          <section className="chat-privacy-card">
            <div className="chat-privacy-title">
              <CheckCheck size={16} />
              <h3>Your Personal Preferences</h3>
            </div>
            <p className="chat-privacy-desc">
              These controls apply only to your own account.
            </p>
            <div className="chat-switch-list">
              <button
                type="button"
                role="switch"
                aria-checked={prefs.read_receipts}
                className={`chat-switch-row${prefs.read_receipts ? " on" : ""}`}
                onClick={() =>
                  void onUpdatePrefs({ read_receipts: !prefs.read_receipts })
                }
              >
                <span>Send read receipts</span>
                <span className="tl-switch-track" aria-hidden="true">
                  <span className="tl-switch-thumb" />
                </span>
              </button>
              <button
                type="button"
                role="switch"
                aria-checked={prefs.online_status}
                className={`chat-switch-row${prefs.online_status ? " on" : ""}`}
                onClick={() =>
                  void onUpdatePrefs({ online_status: !prefs.online_status })
                }
              >
                <span>Show online presence</span>
                <span className="tl-switch-track" aria-hidden="true">
                  <span className="tl-switch-thumb" />
                </span>
              </button>
              <button
                type="button"
                role="switch"
                aria-checked={prefs.nudge_enabled}
                className={`chat-switch-row${prefs.nudge_enabled ? " on" : ""}`}
                onClick={() =>
                  void onUpdatePrefs({ nudge_enabled: !prefs.nudge_enabled })
                }
              >
                <span>
                  <Bell size={13} style={{ display: "inline", marginRight: 5 }} />
                  Thinking of You alerts
                </span>
                <span className="tl-switch-track" aria-hidden="true">
                  <span className="tl-switch-thumb" />
                </span>
              </button>
              <button
                type="button"
                role="switch"
                aria-checked={prefs.notification_preview}
                className={`chat-switch-row${prefs.notification_preview ? " on" : ""}`}
                onClick={() =>
                  void onUpdatePrefs({
                    notification_preview: !prefs.notification_preview,
                  })
                }
              >
                <span>Show message previews in alerts</span>
                <span className="tl-switch-track" aria-hidden="true">
                  <span className="tl-switch-thumb" />
                </span>
              </button>
            </div>
          </section>

          <section className="chat-privacy-card">
            <div className="chat-privacy-title">
              <ShieldAlert size={16} />
              <h3>Safety Controls</h3>
            </div>
            <p className="chat-privacy-desc">
              Need to step back? You can unpair, block, or report at any time.
            </p>
            <button
              type="button"
              className="secondary"
              onClick={() => {
                onClose();
                onOpenSafety();
              }}
            >
              Block or report in Space Settings
            </button>
          </section>
        </div>
      </div>
    </div>
  );
}
