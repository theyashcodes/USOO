# USOO development plan

1. Foundation — design tokens, branding, responsive navigation, onboarding, authentication, consensual pairing, PostgreSQL authorization and home dashboard.
2. Core experience — private chat, watch rooms, drift correction, watchlist, thinking-of-you and notifications.
3. Relationship utilities — daily questions, memories, notes, letters, countdowns, bucket list, optional mood and private cycle tracking.
4. Activities — garden, quiz, roulette, photo puzzles, capsules, tickets and playlists.
5. Surprise Studio — configurable greetings, private reveal links, celebration templates and treasure hunts.
6. Monetization — approved gift feeds, contextual sponsorships, optional cosmetics, verified sandbox checkout, referrals and restricted administration.
7. Release — accessibility, performance, security and device testing, PWA, Capacitor and APK distribution.

Stop after each phase for validation. No deployment or payments without authorization.

## Phase 1 checklist

- [x] Initialize an empty workspace and establish the folder structure.
- [x] Apply the supplied colors and original provisional brand art.
- [x] Build desktop and mobile navigation, five onboarding steps and editable profiles.
- [x] Implement the local test mode, Supabase auth integration, expiring invitation codes, links and QR pairing.
- [x] Add RLS, private profile data, unpair/block/report, export and deletion.
- [x] Build the home dashboard, shared nickname, relationship days, special dates and reorderable widgets.
- [x] Validate production compilation, lint, local browser flows and database permissions.
- [ ] Verify hosted authentication and pairing with two real test accounts. Requires a Supabase development project, email delivery and optional Google credentials.
- [ ] Review mobile and desktop screens and supplied logo placement with the product owner.

The supplied image contains the six palette swatches. The supplied square logo now identifies the app and the horizontal artwork welcomes new users. The dashboard opens in guest mode to support exploring the space before registration. Future modules have availability screens. Phase 2 starts after review.

## Phase 2 core checkpoint

- [x] Workspace-scoped private text chat, message timestamps, older messages and own-message deletion.
- [x] Thinking of You with a send limit and an in-app notification inbox.
- [x] Private workspace watch room, direct HTTPS MP4, browser-native HLS, matching local videos, play/pause, seeking, drift correction, fullscreen, separate room chat and shared watchlist.
- [ ] Hosted Supabase Realtime and two-device watch testing. Requires staging credentials and independent authenticated sessions.
- [ ] YouTube embedding, portable HLS playback, participant readiness, reactions, scheduling and watch history.
- [ ] Chat replies, reactions, images, voice notes, typing/read receipts and notification preferences.

## Phase 3 relationship utilities

- [x] Curated daily prompts, separate answers, mutual reveal and answer history.
- [x] Private or shared photo memories, dates, captions, favorites and search.
- [x] Love Jar with colored notes, favorites and random selection.
- [x] Private or shared Open When letters and server-validated shared unlock time.
- [x] Shared countdowns and bucket list completion.
- [x] Private mood check-ins with per-entry sharing and revocation.
- [x] Owner-only period and symptom logging, calendar, simple estimated next date and history deletion.
- [ ] Hosted Supabase Realtime and two-device verification.
- [ ] Feature extensions include memory albums and export, scheduled jar notes, letter media, reminders, bucket-list reordering, question favorites, mood summaries and optional field-level health sharing. Health sharing stays disabled until consent and revocation are verified.

## Watch Together link modes

- [x] Normal YouTube links and shared playback controls through the official IFrame API.
- [x] Official external title links with a shared manual start countdown.
- [ ] Verify live YouTube embedding and hosted synchronization on independent devices.
- [ ] Automatic control of additional streaming players requires a provider-authorized playback integration.

## Tab sharing checkpoint

- [x] Browser-tab video and audio sharing with partner acceptance, stop controls and a direct WebRTC connection.
- [x] Local Chrome native tab capture and workspace authorization checks.
- [ ] Hosted Supabase, separate-device and separate-network trials. Relay fallback and mobile capture are pending.
