import { useTabShare } from "../lib/tabShare";
import { activeTabShare } from "../lib/playbackMode";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { Clapperboard } from "lucide-react";
import {
  coreError,
  getRoom,
  invitePending,
  updateWatchInvite,
  useCoreEvents,
  watchInviteExpiry,
  watchRoomKey,
  type WatchState,
} from "../lib/core";

interface Props {
  space: string;
  user: string;
  partner: string;
  variant: "banner" | "inbox";
  onAccept?: () => void;
}

export function useWatchInvitation(room: WatchState | undefined) {
  const [, tick] = useState(0);
  const updated = room?.updated_at;
  const status = room?.invite_status;
  useEffect(() => {
    if (status !== "pending" || !updated) return;
    const delay = Date.parse(updated) + watchInviteExpiry - Date.now();
    if (delay <= 0) return;
    const timer = window.setTimeout(() => tick((n) => n + 1), delay + 20);
    return () => clearTimeout(timer);
  }, [status, updated]);
  return room ? invitePending(room) : false;
}

export default function WatchInvite({
  space,
  user,
  partner,
  variant,
  onAccept,
}: Props) {
  const client = useQueryClient();
  const navigate = useNavigate();
  const key = watchRoomKey(space, user);
  const room = useQuery({ queryKey: key, queryFn: () => getRoom(space) });
  useCoreEvents(space, "watch_rooms");
  const sharing = activeTabShare(useTabShare(space, user).data);
  const pending = useWatchInvitation(room.data);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const current = room.data;
  if (
    sharing ||
    !current ||
    !pending ||
    current.invited_by === user ||
    current.media.startsWith("external:")
  )
    return null;

  async function reply(action: "accept" | "decline") {
    if (!current || busy) return;
    setBusy(true);
    setError("");
    try {
      const state = await updateWatchInvite(current, user, action);
      client.setQueryData(key, state);
      if (action === "accept") {
        onAccept?.();
        navigate("/watch");
      }
    } catch (error) {
      setError(coreError(error));
    } finally {
      setBusy(false);
      void client.invalidateQueries({ queryKey: key });
    }
  }

  return (
    <section
      className={`watch-invite watch-invite-${variant}`}
      aria-label="Watch invitation"
    >
      <Clapperboard size={20} />
      <div>
        <strong>Watch together?</strong>
        <p role="status">{partner} is ready to watch. Want to join?</p>
        <div className="actions">
          <button
            className="dark"
            disabled={busy}
            onClick={() => void reply("accept")}
          >
            Accept watch invite
          </button>
          <button
            className="secondary"
            disabled={busy}
            onClick={() => void reply("decline")}
          >
            Decline watch invite
          </button>
        </div>
        {error && <p role="alert">{error}</p>}
      </div>
    </section>
  );
}
