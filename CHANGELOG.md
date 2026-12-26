# Changelog

## 0.1.0 — Phase 1 review

- Initialized the React/TypeScript application, offline-bundled typography, original artwork and pastel design tokens.
- Added responsive navigation, guest dashboard, optional widgets, onboarding and private profiles.
- Added local testing and Supabase adapters, email/password and optional Google authentication, invitation links, QR codes and pairing.
- Added shared dates, block/report/unpair controls, profile export and account deletion.
- Added SQL authorization and browser regression checks. Later-phase destinations describe their availability.

- Applied the supplied plush-heart logo to desktop and mobile navigation and the browser tab. Added the horizontal welcome artwork to onboarding.

## Phase 2 core implementation

- Added private chat, room chat, Thinking of You alerts, a workspace watch room, synchronized playback and a shared watchlist.
- Added workspace RLS, private Realtime invalidation and database and browser regression checks.

## Phase 3 relationship utilities

- Added Daily Question, photo memories, Love Jar, Open When letters, shared countdowns and a shared bucket list.
- Added Care with private-by-default moods, per-entry sharing control, and an owner-only cycle history, calendar and estimate.
- Added PostgreSQL access policies and regression checks for mutual reveal, scheduled letter access, sharing revocation and health history.

## Watch Together link modes

- Added normal YouTube links and timestamp handling through the official YouTube IFrame Player API.
- Added official title-link companion mode with a 10-second shared start countdown.
- Preserved direct media, local video, watchlist and room chat flows.

## Watch session consent and timestamp sync

- Added first-play invitations with accept and decline actions in the app and notification inbox.
- Added one-tap position sync for in-room video and manual shared timestamps for external players.

## Tab sharing

- Added desktop tab capture with audio, in-app invitations and direct WebRTC streaming.
- Added workspace-scoped setup, desktop and missing-audio rejection, and stop controls.

- Added the in-app shared-tab playback fallback, muted sharer preview, and viewer-to-sharer pause requests.

- Added a dedicated YouTube Together card with embedded playback and synchronized controls. Existing YouTube countdown entries reopen in the in-app player.

- Paused the room player when a tab share is accepted and kept it paused when the share ends.

## Our Timeline redesign

- Replaced the timeline modal with a dedicated `/timeline` digital scrapbook and chronological memory book.
- Added alternating desktop Timeline view, Polaroid Scrapbook view with lightbox, custom date picker, drag-and-drop multi-photo uploader, mood and category tags, edit/delete menu, and mascot empty state.
- Added `008_timeline_memories.sql` for multi-photo memory arrays, mood/category fields, and owner edit grants.

## Chat redesign & security upgrade

- Replaced the basic chat card with a full-height themed messaging workspace, dedicated conversation header, fixed bottom composer, grouped bubbles, date separators, typing indicators, and read receipts.
- Added emoji picker, custom USOO mascot stickers, photo/file attachments, voice messages with waveform preview, replies, reactions, message edits, contextual message menu, search, and pinned messages.
- Added a token-driven theme engine with 6 themes (Cotton Candy, Cloud Nine, Little Garden, Peach Picnic, Midnight Stars, Lavender Dreams), live preview drawer, personal/shared theme scope, and admin-managed `chat_themes` catalog.
- Added Web Crypto ECDH P-256 + HKDF-SHA-256 + AES-256-GCM client-side encryption, safety-code verification, disappearing messages, focus-loss privacy masking, and Privacy Center controls (`009_chat_upgrade.sql`).
- Added **Delete for me** (`010_delete_for_me.sql`) and **Delete for both** options in the contextual message menu.

## YouTube Together queue & two-way controls

- Kept accepted Watch Together sessions active across video switches (`011_youtube_together_queue.sql`).
- Added **Open YouTube**, **Paste & Play**, **Add to queue**, **Prev** / **Next** queue controls, auto-advance on video end, and two-way iframe Play/Pause sync.
