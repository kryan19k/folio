# Folio
A focused document workspace for the Ajaia developer assignment.

**Current status: planning scaffold only; application not implemented.** Replace this notice and verify all commands/links before submission.

## Reviewer quick start (template)
- Live application: TBD
- Demo accounts: Alice (owner), Bob (viewer), Charlie (unrelated); actual emails and deliberately public demo password: TBD.
- Start as Alice, create and format a document, wait for Saved, reload, import a TXT file, share with Bob, sign in as Bob and open Shared with me. Charlie must not have access. Do not store private data in demo accounts.

## Local setup (proposed commands; verify after implementation)
Requirements: compatible Node/npm versions (record exact tested versions), Supabase project/free local setup if implemented, environment variables in .env.example.
1. `npm ci`
2. Copy `.env.example` to `.env.local`; fill project URL, publishable key, app origin. Keep secret seed credentials local.
3. Apply `supabase/migrations/001_initial.sql` through SQL editor or documented CLI migration command. Never reset an existing shared database.
4. Run `npm run seed:demo` (implement script; document exact environment loading and demo credentials).
5. `npm run dev`; open http://localhost:3000.
6. `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`; record actual results and optional e2e setup.

## Features and limits
Target: rich text, persistence, text import, owner/viewer sharing, clear save state. Import `.txt` and optionally `.md` as literal UTF-8 text, max 512 KiB; final UI and README must match actual implementation. No real-time merge or email invites. Demo credentials intentionally shared; not production auth onboarding. Fill actual implemented/partial items before submission.

## Documentation
PLAN.md, AGENTS.md, progress.md, ARCHITECTURE.md, AI_WORKFLOW.md, SUBMISSION.md and docs/.
