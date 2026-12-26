import { useEffect, useId, useRef, useState } from "react";
import {
  FileText,
  Image as ImageIcon,
  Mic,
  Plus,
  Send,
  Smile,
  Sparkles,
  Square,
  Trash2,
  X,
} from "lucide-react";
import { type Message, type MessageAttachment } from "../lib/core";
import { memoryThumbnail } from "../lib/profile";
import { CHAT_STICKERS, ChatSticker } from "./Art";

const EMOJIS = [
  "🩷",
  "🥺",
  "✨",
  "🌷",
  "🫶",
  "😊",
  "🥰",
  "🤍",
  "☕",
  "🌙",
  "🍓",
  "🎀",
  "😂",
  "🫂",
  "💌",
  "🌟",
];

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(Error("Could not read file."));
    reader.readAsDataURL(file);
  });
}

export default function ChatComposer({
  partner,
  replyTo,
  editing,
  sending,
  onClearReply,
  onCancelEdit,
  onTyping,
  onSendText,
  onSendAttachment,
  onSaveEdit,
  onError,
}: {
  partner: string;
  replyTo: { message: Message; preview: string } | null;
  editing: { message: Message; text: string } | null;
  sending: boolean;
  onClearReply: () => void;
  onCancelEdit: () => void;
  onTyping: (typing: boolean) => void;
  onSendText: (text: string) => Promise<void>;
  onSendAttachment: (attachment: MessageAttachment, caption: string) => Promise<void>;
  onSaveEdit: (id: string, text: string) => Promise<void>;
  onError: (msg: string) => void;
}) {
  const [text, setText] = useState("");
  const [tray, setTray] = useState<"none" | "attach" | "emoji" | "stickers">(
    "none",
  );
  const [recording, setRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [peaks, setPeaks] = useState<number[]>([25, 45, 35, 60, 40, 55, 30]);
  const [voiceDraft, setVoiceDraft] = useState<{
    duration: number;
    peaks: number[];
    data: string;
  } | null>(null);

  const photoInputId = useId();
  const fileInputId = useId();
  const photoRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const typingTimer = useRef<number | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const recordInterval = useRef<number | null>(null);
  const peaksRef = useRef<number[]>([]);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (editing) setText(editing.text);
  }, [editing]);

  useEffect(() => {
    if (tray === "none") return;
    function close(e: MouseEvent) {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setTray("none");
      }
    }
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [tray]);

  useEffect(() => {
    return () => {
      if (typingTimer.current) window.clearTimeout(typingTimer.current);
      if (recordInterval.current) window.clearInterval(recordInterval.current);
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  function signalTyping(value: string) {
    if (editing) return;
    onTyping(Boolean(value.trim()));
    if (typingTimer.current) window.clearTimeout(typingTimer.current);
    if (value.trim()) {
      typingTimer.current = window.setTimeout(() => onTyping(false), 3000);
    }
  }

  async function submit() {
    if (sending) return;
    if (voiceDraft) {
      const draft = voiceDraft;
      setVoiceDraft(null);
      await onSendAttachment(
        {
          type: "voice",
          duration: draft.duration,
          peaks: draft.peaks,
          data: draft.data,
        },
        text.trim(),
      );
      setText("");
      return;
    }
    const clean = text.trim();
    if (!clean) return;
    if (editing) {
      await onSaveEdit(editing.message.id, clean);
      setText("");
      return;
    }
    onTyping(false);
    setText("");
    await onSendText(clean);
  }

  async function startRecording() {
    onError("");
    setTray("none");
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      onError("Voice recording is not supported in this browser.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const recorder = new MediaRecorder(stream);
      recorderRef.current = recorder;
      chunksRef.current = [];
      peaksRef.current = [];
      setRecordSeconds(0);
      setRecording(true);

      const audioCtx = new AudioContext();
      const source = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 32;
      source.connect(analyser);
      const dataArr = new Uint8Array(analyser.frequencyBinCount);

      recordInterval.current = window.setInterval(() => {
        setRecordSeconds((s) => s + 1);
        analyser.getByteFrequencyData(dataArr);
        const avg = Math.round(
          (dataArr.reduce((a, b) => a + b, 0) / dataArr.length / 255) * 100,
        );
        const level = Math.max(15, Math.min(100, avg));
        peaksRef.current = [...peaksRef.current.slice(-23), level];
        setPeaks([...peaksRef.current]);
      }, 250);

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        if (recordInterval.current) window.clearInterval(recordInterval.current);
        stream.getTracks().forEach((t) => t.stop());
        void audioCtx.close();
        const blob = new Blob(chunksRef.current, {
          type: recorder.mimeType || "audio/webm",
        });
        if (blob.size > 300000) {
          onError("Voice note is too long. Keep it under ~25 seconds.");
          setRecording(false);
          return;
        }
        const reader = new FileReader();
        reader.onload = () => {
          const finalPeaks = peaksRef.current.length
            ? peaksRef.current
            : [30, 55, 45, 70, 50, 35];
          setVoiceDraft({
            duration: Math.max(1, Math.round(recordSeconds / 4)),
            peaks: finalPeaks,
            data: String(reader.result),
          });
          setRecording(false);
        };
        reader.readAsDataURL(blob);
      };
      recorder.start();
    } catch {
      onError("Microphone permission is required to record a voice note.");
      setRecording(false);
    }
  }

  function stopRecording(discard = false) {
    if (recordInterval.current) window.clearInterval(recordInterval.current);
    if (discard) {
      if (recorderRef.current && recorderRef.current.state !== "inactive") {
        recorderRef.current.onstop = null;
        recorderRef.current.stop();
      }
      streamRef.current?.getTracks().forEach((t) => t.stop());
      setRecording(false);
      return;
    }
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.stop();
    }
  }

  async function handleImagePick(file: File | undefined) {
    if (!file) return;
    setTray("none");
    try {
      const dataUrl = await memoryThumbnail(file);
      await onSendAttachment(
        { type: "image", name: file.name, data: dataUrl },
        text.trim(),
      );
      setText("");
    } catch (err) {
      onError(err instanceof Error ? err.message : "Could not attach photo.");
    } finally {
      if (photoRef.current) photoRef.current.value = "";
    }
  }

  async function handleFilePick(file: File | undefined) {
    if (!file) return;
    setTray("none");
    if (file.size > 256 * 1024) {
      onError("Choose a file smaller than 256 KB.");
      if (fileRef.current) fileRef.current.value = "";
      return;
    }
    try {
      const dataUrl = await readFileAsDataUrl(file);
      await onSendAttachment(
        {
          type: "file",
          name: file.name,
          mime: file.type || "application/octet-stream",
          size: file.size,
          data: dataUrl,
        },
        text.trim(),
      );
      setText("");
    } catch (err) {
      onError(err instanceof Error ? err.message : "Could not attach file.");
    } finally {
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  return (
    <div className="chat-composer-shell" ref={wrapRef}>
      {(replyTo || editing) && (
        <div className="chat-reply-banner">
          <div>
            <strong>
              {editing
                ? "Editing message"
                : `Replying to ${replyTo?.message.sender === editing ? "yourself" : partner}`}
            </strong>
            <p>{editing ? editing.text : replyTo?.preview}</p>
          </div>
          <button
            type="button"
            className="chat-icon-btn"
            aria-label={editing ? "Cancel edit" : "Cancel reply"}
            onClick={editing ? onCancelEdit : onClearReply}
          >
            <X size={15} />
          </button>
        </div>
      )}

      {tray === "attach" && (
        <div className="chat-popover-tray" role="menu" aria-label="Attachments">
          <input
            id={photoInputId}
            ref={photoRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="sr-only"
            onChange={(e) => void handleImagePick(e.target.files?.[0])}
          />
          <label htmlFor={photoInputId} className="chat-tray-option">
            <ImageIcon size={17} />
            <span>Photo</span>
          </label>
          <input
            id={fileInputId}
            ref={fileRef}
            type="file"
            className="sr-only"
            onChange={(e) => void handleFilePick(e.target.files?.[0])}
          />
          <label htmlFor={fileInputId} className="chat-tray-option">
            <FileText size={17} />
            <span>File</span>
          </label>
          <button
            type="button"
            className="chat-tray-option"
            onClick={() => setTray("stickers")}
          >
            <Sparkles size={17} />
            <span>Stickers</span>
          </button>
        </div>
      )}

      {tray === "emoji" && (
        <div className="chat-emoji-tray" role="dialog" aria-label="Emoji picker">
          {EMOJIS.map((em) => (
            <button
              key={em}
              type="button"
              onClick={() => {
                const next = text + em;
                setText(next);
                signalTyping(next);
              }}
            >
              {em}
            </button>
          ))}
        </div>
      )}

      {tray === "stickers" && (
        <div
          className="chat-sticker-tray"
          role="dialog"
          aria-label="USOO stickers"
        >
          {CHAT_STICKERS.map((st) => (
            <button
              key={st.id}
              type="button"
              className="chat-sticker-pick"
              aria-label={`Send ${st.label} sticker`}
              onClick={async () => {
                setTray("none");
                await onSendAttachment(
                  { type: "sticker", stickerId: st.id },
                  "",
                );
              }}
            >
              <ChatSticker id={st.id} size={64} />
              <small>{st.label}</small>
            </button>
          ))}
        </div>
      )}

      {recording ? (
        <div className="chat-voice-bar">
          <span className="chat-rec-dot" />
          <div className="chat-waveform">
            {peaks.map((p, idx) => (
              <span key={idx} style={{ height: `${Math.max(18, p)}%` }} />
            ))}
          </div>
          <span className="chat-rec-time">
            {Math.floor(recordSeconds / 4)}s
          </span>
          <button
            type="button"
            className="chat-icon-btn"
            aria-label="Discard voice message"
            onClick={() => stopRecording(true)}
          >
            <Trash2 size={16} />
          </button>
          <button
            type="button"
            className="chat-send-btn"
            aria-label="Stop recording"
            onClick={() => stopRecording(false)}
          >
            <Square size={14} fill="currentColor" />
          </button>
        </div>
      ) : voiceDraft ? (
        <div className="chat-voice-bar">
          <Mic size={16} />
          <div className="chat-waveform">
            {voiceDraft.peaks.map((p, idx) => (
              <span key={idx} style={{ height: `${Math.max(18, p)}%` }} />
            ))}
          </div>
          <span className="chat-rec-time">{voiceDraft.duration}s</span>
          <button
            type="button"
            className="chat-icon-btn"
            aria-label="Remove voice draft"
            onClick={() => setVoiceDraft(null)}
          >
            <Trash2 size={16} />
          </button>
          <button
            type="button"
            className="chat-send-btn"
            aria-label="Send voice message"
            disabled={sending}
            onClick={() => void submit()}
          >
            <Send size={16} />
          </button>
        </div>
      ) : (
        <form
          className="chat-composer-bar"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <button
            type="button"
            className="chat-composer-icon"
            aria-label="Add attachment or sticker"
            aria-expanded={tray === "attach" || tray === "stickers"}
            onClick={() =>
              setTray((t) => (t === "attach" ? "none" : "attach"))
            }
          >
            <Plus size={19} />
          </button>
          <input
            aria-label="Message"
            className="chat-composer-input"
            placeholder="Say something…"
            value={text}
            maxLength={2000}
            onChange={(e) => {
              setText(e.target.value);
              signalTyping(e.target.value);
            }}
            readOnly={sending}
          />
          <button
            type="button"
            className="chat-composer-icon"
            aria-label="Choose emoji"
            aria-expanded={tray === "emoji"}
            onClick={() => setTray((t) => (t === "emoji" ? "none" : "emoji"))}
          >
            <Smile size={18} />
          </button>
          <button
            type="button"
            className="chat-composer-icon"
            aria-label="Record voice message"
            onClick={() => void startRecording()}
          >
            <Mic size={18} />
          </button>
          <button
            type="submit"
            className="chat-send-btn"
            aria-label={editing ? "Save edit" : "Send message"}
            disabled={sending || !text.trim()}
          >
            <Send size={16} />
          </button>
        </form>
      )}
    </div>
  );
}
