# Ajaia I-Native Full Stack Developer Assignment — Folio
Candidate: Kory Ryan
Status: DRAFT — replace placeholders with actual verified facts before portal submission.

## Links
- Google Drive folder: TBD
- Live deployment: https://folio-three-red.vercel.app
- Walkthrough (3–5 minutes): TBD
- Source code: included in Drive folder as [actual archive/folder name]

## Review instructions
Demo accounts (intentionally public, no private data): alice@example.com, bob@example.com, charlie@example.com; password `folio-demo-2026`. Sign in as Alice, create a document, format it, wait for Saved, refresh, import a supported file, share with Bob; sign in as Bob and open Shared with me. Charlie is denied. Verified locally on 2026-12-13; the access tests also pass on the live site.

## Included files
- Source code and lockfile, migrations, seed script, tests, .env.example
- README.md (verified local setup)
- ARCHITECTURE.md (actual design and tradeoffs)
- AI_WORKFLOW.md (actual AI use and verification)
- SUBMISSION.md (this file)
- video-url.txt (actual video URL)
- Screenshots/demo GIF if needed: TBD
- Optional engineering handoff files: PLAN.md, AGENTS.md, progress.md, docs/

## Working / partial / next
Working: rich text editing, autosave with offline retry and conflict protection, view-only sharing with revoke, TXT/MD plain-text import, access control in both the API and the database.
Partial or incomplete: walkthrough video pending. No shared editing, document deletion or Markdown rendering.
With another 2–4 hours: prioritize actual unresolved issues, then editor role and conflict UX if useful; real-time collaboration remains a separate design effort.

## Quality evidence
`npm test` 26 of 26, `npm run test:integration` 14 of 14 against the hosted database, lint, typecheck and build pass. Live: the same 14 integration tests pass against the deployed URL. Known limitations: shared public demo accounts; no screen-reader or cross-browser pass. Time spent: TBD.

## Delivery checklist
- [ ] No secrets, node_modules, build caches or private content in archive.
- [ ] README commands tested from clean checkout, demo credentials verified.
- [ ] Drive folder and video accessible to reviewer in signed-out browser (or explicitly shared with reviewer).
- [ ] Live URL tested from fresh browser session, not just local.
- [ ] All placeholders replaced or explicitly marked incomplete.
- [ ] Paste video URL in required portal field and this concise Markdown in submission field (max 1000 lines); human confirms actual submission.
