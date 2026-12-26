# USOO contributor instructions

Build a lightweight, mobile-first space for two consenting users. Follow PROJECT_PLAN.md in order. Pause at the Phase 1 checkpoint for product review before implementing Phase 2.

Use TypeScript, React and Vite. Keep server state in TanStack Query and ephemeral UI state in Zustand. Preserve the local development adapter and its prominent labeling. Keep local and hosted data separate. Treat dates as calendar dates.

Use the colors and typefaces in DESIGN_SYSTEM.md. Maintain desktop navigation and five mobile tabs. Prefer purposeful empty states, reduced-motion support and original lightweight artwork. Use truthful feature availability and user-supplied data.

Use Supabase RLS, explicit column grants and narrowly scoped transactions. Never expose privileged keys or log personal information. Keep birthdays, health records and private photos owner-only unless a future feature implements specific consent. No public discovery. No paid services, public deployment or live payments without approval.

Run lint, typecheck, build and relevant tests. Document any unverified integration. Update the schema, security notes, plan and changelog when their guarantees change. Use authorized client-side video sources and lightweight transport when building watch rooms.
