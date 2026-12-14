# Folio — implementation master plan
> The original plan, kept as a record. The finished app goes further than this scope; see [README.md](README.md).

Status: M1 to M4 built and verified locally against the hosted database; deployed to Vercel. Assignment: Ajaia I-Native Full Stack Developer.

## Product contract
A focused document workspace for writing, importing and sharing. Primary journey: sign in as Alice → create and format a document → see Saved → reload → import a text file → grant Bob access → sign in as Bob → see Shared with me → open document. A third user Charlie cannot access it even with its URL. No real-time coediting promises. Better than a generic clone in clarity of save state, sharing transparency and visual finish, not feature count.

## Scope and timebox
Hard stop at six hours of total assignment effort, including planning, deployment, video and packaging. Human sets actual start/deadline in progress.md; deduct elapsed time before work. Target four to five hours; final 45–60 minutes reserved for submission. Times below are cumulative target offsets, not permission to exceed deadline.

| Offset | Milestone | Exit gate |
|---|---|---|
| 0–25 min | M0 scaffold, env, DB and deployment skeleton | build and remote preview, DB reachable |
| 25–70 min | M1 accounts, schema, access rules, dashboard | Alice and Bob sessions, create/list restricted by identity |
| 70–135 min | M2 editor and persistence | formatting survives reload; save errors recover |
| 135–175 min | M3 sharing and import | Alice→Bob flow; Charlie denied; text import works |
| 175–220 min | M4 tests and targeted UX polish | core test matrix passes, clean build |
| 220–255 min | M5 live deployment and external smoke | live URL works incognito and cross-account |
| 255–300 min | M6 docs, recording, Drive and submission | reviewer can open every deliverable |
| 300–360 min | buffer only | fix blockers, never add scope if deliverables missing |

At 120 min if behind: cut Markdown support to TXT, search, dark theme and outline. At 180 min freeze optional features. At 240 min stop feature work regardless; secure deployment and documentation. If deployment fails, troubleshoot env/migrations first; keep local working version and honestly document failure. Never claim deployed/tested without evidence.

## Milestones — executable backlog
### M0 — foundation
- [x] T00 inspect existing repo, package manager and working tree; do not overwrite user work. Record clock/deadline.
- [x] T01 scaffold Next App Router TypeScript, Tailwind, ESLint, npm lockfile. Install only needed dependencies: Tiptap React/PM/StarterKit, underline only if not in installed kit, Supabase JS/SSR, Zod, Lucide, Vitest. Playwright if available. Pin resolved versions in lockfile. Use currently supported Node version compatible with deployment.
- [x] T02 create .env.example, gitignore, scripts (dev/build/start/lint/typecheck/test), shell and preview deploy. Provision free-access Postgres/Auth and check quotas/deployment availability. Never use local SQLite on ephemeral serverless disk.
### M1 — identity and data
- [x] T03 migration and seed script per architecture; three demo accounts; login with normal Supabase password auth (no public service key). Login page offers clear demo credentials/buttons using deliberately public demo passwords. No signup or external email sending.
- [x] T04 implement server-only auth/DAL, validation, scoped list/create/detail/patch routes. All requests derive actor from verified auth; implement RLS and restricted grant changes. Verify unauthenticated and unrelated users denied.
- [x] T05 workspace with My documents / Shared with me, New document, recent order, empty/error/loading states. Click creates then redirects; prevent duplicate submissions. Show owner and updated time.
### M2 — writing
- [x] T06 Tiptap editor client component, immediatelyRender:false; load persisted JSON once per doc; read-only for shared viewers. Toolbar bold, italic, underline, paragraph/H1/H2/H3, bullet/ordered lists, undo/redo. Focus selection after toolbar actions. Accessible labels and active states. No custom contentEditable.
- [x] T07 rename and autosave via PATCH revision contract. Debounce ~700ms, serialize saves, dirty generation tracking, conflict/retry handling, Ctrl/Cmd+S, visible Saving/Saved/Unsaved/Conflict. Never overwrite newer revision silently. Test rapid typing and slow requests. Keep local dirty content on failure, warn before navigation; explicit save before in-app back.
### M3 — collaboration and import
- [x] T08 owner-only share dialog: choose seeded account/email, grant viewer access, show existing members; copy authenticated link; revoke if time (recommended). Bob sees shared doc and read-only toolbar, Charlie gets 404. Public URL alone does not grant access. Editing role optional only with all policy/tests updated.
- [x] T09 import .txt and optionally .md as plain text into NEW document; explicitly label Markdown syntax imported literally. Max 512 KiB; UTF-8 strict decode, reject binary/NUL, invalid extension, empty content. Map line breaks into paragraph nodes, never inject HTML. Server checks size and content; no raw file retention. Use multipart route. Show actionable error and supported types.
### M4 — quality
- [x] T10 run unit and integration/real browser checks in docs/TESTING.md. Fix security/data-loss and core failures first.
- [x] T11 polish typography, accessible controls, mobile overflow, status indicators, word count if easy. Search/dark mode only if all core passes. Avoid fake avatars or fake online presence. No decorative landing page.
### M5 — ship
- [x] T12 migrate remote DB, seed once without destructive resets, configure Vercel env, production build, test real live URL in incognito. Check that credentials work and are intentionally demo-only. Verify sharing across separate browser contexts and persistence after fresh session.
### M6 — submission
- [ ] T13 finish README.md, ARCHITECTURE.md, AI_WORKFLOW.md, SUBMISSION.md with actual evidence; fill video-url.txt after recording. Use docs/DEMO.md. Archive source excluding secrets/node_modules/.next; upload to Drive and test sharing with signed-out browser. Submit live URL, folder URL and video URL in portal, respecting 1000-line max. Do not fabricate or claim submission if not performed.

## Release gate
P0 flow passes, unauthorized access denied, no silent save loss, format persists, file validation works, build/test result recorded, live URL verified, demo credentials documented, actual video link and Drive folder accessible. Optional work stops when gate is at risk.

## Stretch (choose at most one)
Editor role on shared documents, with owner-only sharing, server/RLS enforcement, revision conflicts, rename reserved for owner. Only add if P0 is green and at least 60 minutes remain beyond packaging reserve. Otherwise explicitly defer. No concurrent merge or real-time editing.

## References
- https://tiptap.dev/docs/editor/getting-started/install/nextjs
- https://supabase.com/docs/guides/getting-started/quickstarts/nextjs
- https://supabase.com/docs/guides/database/postgres/row-level-security
- https://nextjs.org/docs/app/guides/authentication
Verify APIs against installed versions, not assumed latest examples.
