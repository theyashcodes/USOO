# Architecture

Vite builds a single React application. React Router resolves dashboard and secondary destinations. Named dialogs load on demand. Native dialog behavior supplies modal focus containment and Escape dismissal. Locally bundled fonts and vector illustrations avoid asset requests to third parties.

The data adapter selects Supabase only when both public environment variables are set. Partial configuration fails startup. Auth events select the current query key. Explicit mutations invalidate queries. Browser focus refreshes hosted data. Local storage events refresh other tabs.

In local development, a session-storage identifier selects a fictional profile and localStorage holds the test workspace. Local profiles have no passwords. Users who can access the browser can inspect or resume them. This adapter is for UI and flow testing.

In connected mode the Supabase SDK manages the browser session. PostgreSQL enforces access and atomically consumes invitations. Authenticated reads retrieve the owner's profile and preferences, their workspace, their unexpired invitation, and a limited partner projection. Invitations travel in URL fragments and can be entered as codes.

Phase 2 will add authorized realtime channels and reconnect handling. Native packaging, installable PWA support, offline caching and release pipelines are scheduled for Phase 7.
