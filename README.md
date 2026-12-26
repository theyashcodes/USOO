# USOO

Together feels better. Phase 1 creates a private space for two people with onboarding, profiles, invitation-based pairing, shared dates and a customizable dashboard.

## Run locally

Use Node 22.12+ and npm. From this directory run:

```sh
npm ci
npm run dev -- --host 127.0.0.1 --port 5173
```

Open http://127.0.0.1:5173. With both Supabase settings blank, USOO runs in local development mode. Select **Invite your partner** to begin. Create an invitation, open a separate tab in the same browser, create another local profile and accept the code. Local test profiles can be resumed from onboarding. Use fictional information on shared devices.

## Connect a development Supabase project

1. Create a development project and run `supabase/migrations/001_foundation.sql` once in its SQL editor. The migration assumes Supabase's existing auth schema and roles.
2. Enable email/password authentication, configure email delivery and allow the app origin as the site and redirect URL. Set up the Google provider and its callback if desired.
3. Copy `.env.example` to `.env.local`. Set `VITE_SUPABASE_URL` to the project URL and `VITE_SUPABASE_ANON_KEY` to the project's **publishable** key. Optionally set `VITE_GOOGLE_AUTH=true`. Vite embeds these values in the browser bundle. Keep all secret and service-role keys outside this application.
4. Restart Vite. Create two email accounts in independent browser profiles, follow the confirmation links, complete onboarding, then test invitation acceptance, privacy controls and sign-out. Local development records stay in the local browser store.
5. Before release, verify provider redirects, email delivery, privacy copy, consent requirements and account deletion in staging.

See [Supabase password authentication](https://supabase.com/docs/guides/auth/passwords) and [Supabase API keys](https://supabase.com/docs/guides/getting-started/api-keys).

## Repository

- `src/App.tsx` contains the shell, dashboard and routes.
- `src/components/Art.tsx` contains the original mascot meadow and garden art.
- `src/pages/Dialog.tsx` contains onboarding, profile, pairing, customization and privacy screens.
- `src/lib/` contains session adapters, storage operations, date and thumbnail utilities, and UI state.
- `src/style.css` contains design tokens and responsive styles.
- `supabase/migrations/` contains server permissions and transactional pairing routines.
- `tests/` contains browser and PostgreSQL checks.

Run `npm run lint`, `npm run typecheck`, and `npm run build`. Run `npm test` with the local development server active. See [TESTING.md](TESTING.md) for prerequisites and the staging checklist.

## Try the Phase 2 core

Pair two test profiles and open **Chat** or **Watch Together**. Chat supports private text and a **Thinking of You** alert that appears in the other profile's notification bell. Watch Together supports direct authorized HTTPS video URLs and independently selected matching local files. Playback state is shared while each device loads its own video. HLS depends on native browser support. The current room keeps its latest source and playback state.

For hosted testing, apply `002_core.sql` after the foundation migration. The migration uses private Supabase Realtime broadcast invalidations. Content is fetched through workspace-scoped SQL policies. Test with separate authenticated browser sessions before using hosted mode with real data.

## Try the Phase 3 relationship utilities

Open Daily Question, Our Timeline, Special dates, Love Jar, Open When letters or Shared bucket list from Our Space. The Care tab contains Mood check-in and the private Cycle tracker. Test shared features with two paired local profiles. Use fictional information in local mode.

For hosted testing, apply `003_relationship.sql` after migrations 001 and 002. The database protects owner-only entries and validates shared-letter unlock times. Daily Question rolls over at midnight UTC. Period estimates use recent recorded start-to-start intervals and are informational.

## Watch Together link modes

Use the **YouTube Together** card in Watch Together for embeddable YouTube links. The official IFrame Player API runs the in-app player with shared play, pause and sync controls. Standard watch links, short URLs, Shorts links and timestamp parameters are supported. If embedding fails, retry the player or load another video that allows embedding.

Netflix, Prime Video and other official title pages open in their own players. Both partners need authorized access. Open the title on each device, pause at the same point and keep the USOO room visible for the shared 10-second countdown. Press play in each provider's player at zero. This companion mode requires manual playback. Direct HTTPS file URLs with a supported video extension and matching local files still use synced playback in the room.

See the [YouTube IFrame Player API reference](https://developers.google.com/youtube/iframe_api_reference).

### Starting a watch session

The first play request for the selected title sends the partner an in-app invitation. They can accept or decline from the banner or Notifications. Shared playback waits for acceptance. An unanswered invitation expires after ten minutes. Loading a different source requires a new acceptance. Browser autoplay may require a tap on **Enable playback here**.

**Sync to my time** sends the current in-room player's position to both devices and preserves whether the room is playing or paused. In external player mode, **Share timestamp** shows a manually entered time on both devices. Set that time in each provider player. Accepting the invite starts the shared countdown.

Apply `004_watch_invites.sql` after migration 003 when using Supabase.

## Share a browser tab with audio

Open **Watch Together** on desktop Chrome, choose **Share tab + audio**, and select a browser tab and its audio in the browser picker. The other paired profile receives an in-app invitation and can accept or decline. **Stop sharing** ends capture. Use tabs whose content you have permission to share. USOO captures the selected tab surface, including whatever is visible in it. Video-only cropping is outside this release.

Local mode supports same-browser tab testing. To test separate devices, apply `005_tab_sharing.sql` to the Supabase development project and serve USOO over HTTPS. Set the optional `VITE_TAB_SHARE_STUN_URL` to a STUN endpoint you are authorized to use for candidate discovery. The current build uses direct WebRTC. A TURN relay is needed for networks that cannot form a direct connection. Cross-network delivery and mobile capture still require testing.

### Watching a shared tab

Accepting a tab share opens the live video in Watch Together. If autoplay is blocked, use **Start watching**. The sharer can open a muted in-app preview. The viewer can send **Request pause**. The sharer gets an in-app popup and can pause the source tab when ready. Desktop browsers that support notifications can show a pause alert while USOO is in the background after the sharer enables desktop alerts. The USOO page must remain open.

Hosted setup requires `006_tab_share_pause.sql` after migration 005.

Accepting a tab share pauses YouTube Together or the other room player at its current position. End tab sharing before starting shared room playback again. Click **Play together** to resume. Hosted deployments require `007_one_watch_player.sql`.
