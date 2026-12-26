# Privacy and security

Hosted profiles are private under RLS. Pairing exposes only a partner's display name and identifier plus explicitly shared workspace settings. The profile photo is decoded locally and resized to a 128-pixel JPEG. The private profile row stores its thumbnail with a server-side length and format constraint. No public image bucket is used.

One person creates a bearer invitation and the other explicitly accepts. UUID tokens expire after 24 hours and are consumed in a transaction. Replacing an invitation invalidates the old one. Anyone holding a live link can accept it, so share directly. Declining dismisses the link for that viewer. The issuer can rotate it. Report submissions and invitation replacement are throttled in hosted routines.

Unpairing deletes the shared space for both members. Blocking also prevents the two accounts from pairing again. Deletion removes the auth user, profile, thumbnail, invitations, preferences and membership. Restricted moderation reports survive with deleted-account references cleared. The JSON export includes profile and shared dashboard data. Provider backups follow the operator's own retention schedule.

Browser sessions use the Supabase client. Local mode uses browser storage without authentication or confidentiality and shares records only within that browser origin. Development reports stay local. Hosted reports require a restricted operator workflow before public release.

Review eligibility, consent wording, retention, abuse monitoring, session handling, email recovery and deletion against the production deployment. Age eligibility is self-attested. A hosted project, real email/OAuth round trips and device tests are outstanding. No end-to-end encryption claim is made.

## Phase 2 core data

Messages and playback events are workspace-scoped. Hosted writes authorize against membership inside database routines or RLS. Private Realtime broadcasts contain a change signal, and clients retrieve content through RLS. The current watch room retains only the latest playback state. Local video bytes are read by the browser via object URLs. Direct video links are visible to the paired partner and requested by each browser. Avoid supplying links that carry personal credentials or session tokens.

Unpairing deletes chat, room state and watchlist rows in the same database cascade. Phase 1 profile export still exports profile and workspace settings. Broader core data export, notification controls and hosted Realtime validation are pending.

## Phase 3 relationship data

Hosted cycle logs have no partner access policy and the database disallows workspace attachment for those rows. Mood and memory sharing is opt-in per entry. Stopping sharing changes the row to owner-only. Open When letters are released to partners using server time. Daily question answers are returned through a mutual reveal routine. Shared Realtime events contain invalidations only.

Local profiles and entries are stored in the browser and meant for fictional testing. The profile export currently covers profile and shared settings. Additional export tooling and optional health sharing are pending.

## Browser tab sharing

The browser picker owns capture permission. USOO requires the captured video track to identify a browser tab and requires an audio track. It requests neither microphone nor desktop audio. WebRTC negotiation starts after the paired viewer accepts. Database signaling is accessible to eligible workspace participants. USOO sends media peer-to-peer and does not store it. Successful setup clears the SDP exchange, while stop or unpair deletes the session. Expired setup rows become inaccessible and may be replaced by later invitations. The peer-to-peer connection can expose connection addresses to the paired participant.

## Chat encryption, disappearing messages, and capture protections

Chat supports client-side encryption using Web Crypto ECDH (P-256) key exchange, HKDF-SHA-256 key derivation, and AES-256-GCM authenticated encryption when both devices have published public keys in `conversation_keys`. Security codes (SHA-256 fingerprints of sorted public keys) allow participants to verify identity and detect key changes. Limitations: web clients rely on hosted script integrity and do not yet implement Signal Double Ratchet per-message forward secrecy; attachments and voice notes are encrypted client-side when both keys are present.

Disappearing messages support off, on-leave, and timed post-read expiration enforced via `expires_at` and `purge_expired_messages`, though recipients can still save or photograph content before expiration. Web browsers cannot prevent OS screenshots or screen recordings; USOO offers an optional focus-loss privacy blur and documents native `FLAG_SECURE` (Android) / screen-capture state APIs (iOS) as future native-app integrations.
