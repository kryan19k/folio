# Ajaia I-Native Full Stack Developer Assignment — Folio
Candidate: Kory Ryan
Status: Final

## Links
- Google Drive folder: https://drive.google.com/drive/folders/1j1J1sCgLlXC54lU8SF7nEFLPSibC-tw7?usp=sharing
- Live deployment: https://folio-three-red.vercel.app
- Walkthrough (3–5 minutes): https://www.loom.com/share/77c235d524654ae795068e442d3cb9fa
- Source code: https://github.com/kryan19k/folio, also included in the Drive folder as folio-source.zip

## Review instructions
Demo accounts (intentionally public, no private data): alice@example.com, bob@example.com, charlie@example.com; password `folio-demo-2026`. Follow "Review it in three minutes" in README.md. Verified locally and on the live site on 2026-12-13.

## Included files
- Source code and lockfile, migrations, seed script, tests, .env.example
- README.md (verified local setup)
- ARCHITECTURE.md (actual design and tradeoffs)
- AI_WORKFLOW.md (actual AI use and verification)
- SUBMISSION.md (this file)
- video-url.txt (actual video URL)
- Optional engineering handoff files: PLAN.md, AGENTS.md, progress.md, docs/

## Working / partial / next
Working: rich text editing with tables and images, autosave with offline retry, viewer and editor sharing, live co-editing with cursors, suggestions, comments, version history, trash, Word/Markdown/HTML/text import, Word/HTML/text export, footnotes, equations, drawings, page layout with headers and footers, light and dark themes, access control in both the API and the database.
Partial or incomplete: README.md lists what is left out and the limits of each feature.
With another 2–4 hours: a screen-reader and cross-browser pass, then suggestions for formatting.

## Quality evidence
`npm test` 43 of 43, `npm run test:integration` 28 of 28 against the live site, lint, typecheck and build pass. Known limitations: shared public demo accounts; no screen-reader or cross-browser pass. Time spent: about 2.5 hours.

## Delivery checklist
- [ ] No secrets, node_modules, build caches or private content in archive.
- [ ] README commands tested from clean checkout, demo credentials verified.
- [ ] Drive folder and video accessible to reviewer in signed-out browser (or explicitly shared with reviewer).
- [ ] Live URL tested from fresh browser session, not just local.
- [ ] All placeholders replaced or explicitly marked incomplete.
- [ ] Paste video URL in required portal field and this concise Markdown in submission field (max 1000 lines); human confirms actual submission.
