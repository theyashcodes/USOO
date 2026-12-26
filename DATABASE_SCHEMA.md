# Foundation schema

| Table | Ownership and access |
|---|---|
| profiles | One row per auth user. Owners read and edit display name, private birthday and a small private avatar thumbnail. Creation records policy version and server time. |
| workspaces | Members read and edit a shared nickname and start date. |
| workspace_members | Unique user key enforces one workspace per person. Membership rows are inserted by the pairing routine. |
| partner_invitations | One current token per sender. The sender can read their own token. Replacement invalidates the preceding code. |
| user_preferences | Owner-only dashboard layout and widget visibility. |
| blocks | Directed user pair, checked in both directions during pairing. Direct client access is revoked. |
| reports | Restricted report text and creation time. The submission routine derives the current partner. |

The private partner projection returns the display name and identifier only. Creating or accepting an invitation acquires a membership-table write lock. This coarse lock keeps the two-person invariant simple at foundation scale. Revisit lock granularity with load measurements.

Deleting a workspace cascades membership deletion. Deleting a profile removes invitations, preferences and blocks. Retained moderation reports lose references to deleted profiles. Future feature tables must define their own retention and unpairing rules.

## Phase 2

| Table | Ownership and access |
|---|---|
| messages | Workspace members can read chat, room chat and nudges. A server routine derives the sender and rate limits writes. Members can delete their own chat messages. |
| watch_rooms | One current playback state per workspace. A server routine checks membership and the expected revision before writing a server timestamp. |
| watchlists | Workspace members share the saved video list and can remove entries. |

All three tables cascade when the workspace is deleted. Private Realtime topics carry only invalidation events for these tables.

## Phase 3

| Table | Ownership and access |
|---|---|
| relationship_entries | Owner-only by default. Workspace members can read explicitly shared rows after any unlock timestamp. Cycle rows must remain owner-only. |
| question_answers | One answer per user, workspace and UTC date. The reveal routine returns a partner answer only once the caller answered on the same date. |

Photos are small JPEG thumbnails in rows subject to the same visibility policy. Workspace-scoped entries and answers cascade on unpairing. Private entries remain with their author until deleted individually or with the account.

## Tab sharing

The tab_shares table has one active invitation or session per workspace. A workspace member requests sharing, the other member accepts or declines, and the handshake routines authorize each action by participant and role. Realtime notifies clients to refresh. Setup descriptions are cleared once exchanged. Stopping or unpairing deletes the session.

Migration 006 adds pause request and acknowledgement timestamps to the current tab-sharing session. Only the connected viewer can request a pause. The current host can acknowledge the matching request. The database enforces a ten-second cooldown.

Migration 007 pauses the Watch Together room on tab-share acceptance and prevents shared room playback from starting during an accepted tab share.

## Our Timeline

Migration 008 adds `photos`, `mood`, and `category` columns to `relationship_entries` with owner-only edit grants (`title`, `body`, `day`, `photo`, `photos`, `color`, `mood`, `category`) and a trigger validating up to six compressed JPEG thumbnails per memory.

## Chat upgrade

Migration 009 extends `messages` with `reply_to`, `edited_at`, `expires_at`, `disappear_seconds`, `read_at`, `reactions`, `attachment`, `pinned`, and `encrypted`, and adds `chat_themes`, `conversation_settings`, `user_chat_preferences`, and `conversation_keys` with workspace RLS and server RPCs (`send_rich_message`, `edit_core_message`, `toggle_message_reaction`, `pin_core_message`, `mark_messages_read`, `purge_expired_messages`).

Migration 010 adds `message_deletions` for per-user "Delete for me" hiding with owner-only RLS, alongside sender-only "Delete for both".

Migration 011 updates `set_watch_state` so an accepted Watch Together session stays accepted when switching to the next queued or loaded video.
