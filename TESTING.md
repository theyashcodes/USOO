# Phase 1 verification

| Check | Result |
|---|---|
| npm run lint | Passed |
| npm run typecheck | Passed |
| npm run build | Passed |
| npm test | Both Chrome scenarios passed |
| tests/postgres.sql | Passed against a disposable local PostgreSQL cluster |

The browser suite creates two profiles in separate tabs, rejects a self-invitation, accepts a partner invitation, updates the shared nickname, verifies cross-tab refresh, persists a hidden widget, blocks a partner and deletes an account. The mobile case checks 375-pixel horizontal fit, bottom-tab navigation, all introduction steps and Escape dismissal.

The SQL suite uses a small fixture for auth.users and auth.uid(). It exercises the actual migration and authenticated database role. It checks expiration, valid pairing, private profile visibility, outsider isolation, reports, blocking, unpairing and account deletion. The fixture supplies identity directly and does not exercise Supabase Auth or its HTTP API.

## Repeat the checks

1. Run npm ci. Start the local app on 127.0.0.1:5173 with both Supabase values blank.
2. Run npm test in another terminal. The suite uses installed macOS Google Chrome when present. Else install the Playwright Chromium browser with npx playwright install chromium, or set CHROME_PATH. TEST_URL overrides the local server URL.
3. Run npm run lint, npm run typecheck and npm run build.
4. For database checks, use an empty disposable PostgreSQL database with permission to create roles. Never run the fixture against a real Supabase project. Run psql -d DATABASE_NAME -f tests/postgres.sql from this directory.

## Build and visual review

The production entry JavaScript measured 102.42 kB gzip. The on-demand dialogs measured 50.73 kB gzip, CSS 3.91 kB gzip and both local font files together 76.06 kB on disk. These figures are bundle measurements. Physical-device startup time and rendering performance remain unmeasured.

Review [desktop](docs/review/desktop.png) and [mobile](docs/review/mobile.png), then try the guest dashboard, onboarding, invitation creation and acceptance, the paired dashboard and privacy actions. Hosted email confirmation, OAuth redirects, live RLS via PostgREST, real devices and Safari still need staging checks. Later-phase tests belong with their implementations.

## Phase 2 core checks

The paired-tab Chrome scenario exchanges and deletes a chat message, delivers a Thinking of You alert to the second tab, adds and removes a shared watchlist item, selects the same synthetic video in both tabs, then verifies play, seek and pause synchronization. The small silent MP4 fixture was generated from a solid color.

Run `psql -d EMPTY_DISPOSABLE_DATABASE -f tests/core-postgres.sql` for the core SQL checks. It includes the foundation tests, checks message and room access as multiple users, checks the alert cooldown and stale playback revision rejection, and verifies that unpairing deletes core data. It stubs Supabase Realtime to check that database triggers send private invalidations without message content. Actual Supabase delivery, separate devices and browser-native HLS require staging verification.

## Phase 3 relationship checks

Run `npm test` for the paired-tab relationship suite. Use `psql -d EMPTY_DISPOSABLE_DATABASE -f tests/relationship-postgres.sql` to test the migrations with fixture identities, server-side letter unlock, mutual question reveal, mood revocation, cycle isolation, unpair retention and deletion. Hosted Realtime delivery remains a staging check.

## Watch Together link-mode checks

The paired-browser scenario uses a stub of the official YouTube IFrame API to verify timestamp handling and play, seek and pause across two tabs. It also checks that a Netflix title link appears on both tabs and that both see the shared countdown and its cancellation. An injected player error verifies that the YouTube Together card offers a retry and does not show manual countdown controls. Live YouTube playback, external services and cross-device hosting require separate verification.

## Watch consent and timestamp checks

The Chrome pair scenario verifies notification banner delivery, decline without playback, acceptance from the notification inbox, paused-player resync to a specific timestamp, and manual timestamp sharing and countdown in external player mode. Run `psql -d EMPTY_DISPOSABLE_DATABASE -f tests/watch-invite-postgres.sql` for database checks of recipient authorization, playback consent enforcement and reset on source changes. Hosted Realtime and operating-system notifications have separate delivery requirements.

## Browser tab sharing

The browser scenario substitutes a synthetic browser-picker stream with audio and video tracks. It uses real Chrome WebRTC to transmit and receive both tracks. It checks full-screen rejection, missing-audio rejection, decline, acceptance, remote video rendering, and track shutdown. A separate native Chrome run automatically selected an authorized synthetic browser tab using Chromium’s test switch. It verified real tab audio and video capture, partner acceptance, remote rendering and stop. Interactive picker behavior and device-specific permissions still need manual checks.

Run `psql -d EMPTY_DISPOSABLE_DATABASE -f tests/tab-share-postgres.sql` for workspace permission, pre-acceptance signaling rejection, and transient setup cleanup checks. Hosted Realtime, TURN and separate-network delivery remain outside this local test.

The paired Chrome tab-sharing test also simulates blocked autoplay and starts playback with **Start watching**, checks the sharer's muted preview, and verifies the viewer's pause request and the sharer's in-app acknowledgement. Run `psql -d EMPTY_DISPOSABLE_DATABASE -f tests/tab-pause-postgres.sql` for role and cooldown checks. Desktop notification delivery depends on browser and operating-system permission and remains a manual check.

The paired Chrome tab-sharing scenario starts simulated YouTube playback, accepts a tab share, verifies that both room players are removed while sharing, and checks that room playback stays paused after sharing stops until a partner presses Play. The equivalent hosted database checks are in `tests/one-watch-player-postgres.sql`.
