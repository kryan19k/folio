# Folio
A focused document workspace: write, import and share. Built for the Ajaia developer assignment.

- **Live app:** https://folio-three-red.vercel.app
- **Demo accounts** (deliberately public, so keep private text out): `alice@example.com` (owner), `bob@example.com` (recipient), `charlie@example.com` (outsider). Password for all three: `folio-demo-2026`. The login page has one-click buttons.

## Review it in two minutes
1. Continue as Alice and create a document. Format some text and wait for **Saved**, then reload.
2. Import a `.txt` file from the documents page.
3. Choose **Share** and grant `bob@example.com` access.
4. Sign out and continue as Bob. The document is under **Shared with me**, read-only.
5. Continue as Charlie and open the same URL. It is not found.

## Run it locally
Tested with Node 24.11 and npm 11.6. You need a Supabase project.

1. `npm ci`
2. Copy `.env.example` to `.env.local` and fill it in. `DATABASE_URL` is the Supabase **session pooler** string; the direct host is IPv6-only. Only the two scripts below and the integration tests use it.
3. `npm run db:migrate` applies `supabase/migrations` once each.
4. `npm run seed:demo` creates the three accounts and a sample document. It is safe to rerun.
5. `npm run dev`, then open http://localhost:3000.

## Checks
| Command | Covers |
|---|---|
| `npm run lint`, `npm run typecheck`, `npm run build` | static checks and production build |
| `npm test` | import, content validation, autosave logic |
| `npm run test:integration` | real sessions against a running app (`npm run build && npm start`) and the real database, including direct row-level-security probes. Set `TEST_BASE_URL` to test a deployment. Removes the documents it creates. |

## What it does, and does not
Rich text (bold, italic, underline, three heading levels, two list types, undo/redo), autosave with conflict detection, view-only sharing with revoke, and `.txt`/`.md` import up to 512 KiB. Markdown is imported as literal text, not rendered.

Not included: shared editing, real-time collaboration, sign-up, email invitations, document deletion, `.docx`.

See [ARCHITECTURE.md](ARCHITECTURE.md) for design, [docs/DECISIONS.md](docs/DECISIONS.md) for tradeoffs, [progress.md](progress.md) for test evidence.
