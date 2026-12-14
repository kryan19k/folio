# Folio
A focused document workspace: write, import and share. Built for the Ajaia developer assignment.

- **Live app:** https://folio-three-red.vercel.app
- **Demo accounts** (deliberately public, so keep private text out): `alice@example.com` (owner), `bob@example.com` (recipient), `charlie@example.com` (outsider). Password for all three: `folio-demo-2026`. The login page has one-click buttons.

## Review it in three minutes
1. Continue as Alice and open **Q1 Product Strategy**. Format something, wait for **Saved**, then reload.
2. Choose **Upload a file** and pick a `.docx`, `.md`, `.html` or `.txt` file.
3. Choose **Share**. Bob is already an editor there; switch him to viewer, or invite `charlie@example.com`.
4. In a second browser, continue as Bob and open the same document. Edit different paragraphs in both: the changes combine within a few seconds. Edit the same paragraph at the same moment and Folio asks instead of overwriting.
5. Remove access, then open the URL as that person. It is not found.
6. Switch between light and dark under **Settings**.

## Run it locally
Tested with Node 24.11 and npm 11.6. You need a Supabase project.

1. `npm ci`
2. Copy `.env.example` to `.env.local` and fill it in. `DATABASE_URL` is the Supabase **session pooler** string; the direct host is IPv6-only. Only the two scripts below and the integration tests use it.
3. `npm run db:migrate` applies `supabase/migrations` once each.
4. `npm run seed:demo` creates the three accounts and any missing sample documents. It is safe to rerun.
5. `npm run dev`, then open http://localhost:3000.

## Checks
| Command | Covers |
|---|---|
| `npm run lint`, `npm run typecheck`, `npm run build` | static checks and production build |
| `npm test` | import, content validation, autosave and merge logic, templates |
| `npm run test:integration` | real sessions against a running app (`npm run build && npm start`) and the real database, including direct row-level-security probes. Set `TEST_BASE_URL` to test a deployment. Removes the documents it creates. |

## What it does
- **Write:** headings, fonts, sizes, colours, highlight, alignment, line spacing, indents, lists, checklists, links, images (paste, drop or upload, resizable), tables, quotes, code, find and replace, outline, word count, zoom, keyboard shortcuts.
- **Work together:** viewer and editor roles, comments with replies, live presence, automatic merge of edits to different paragraphs.
- **Stay safe:** autosave with offline retry, version history with restore, trash.
- **Move files:** import Word, Markdown, HTML and text. Export Word, HTML and text, or print to PDF.
- **Organize:** search, favorites, recent, templates, light and dark.

## What it does not do
No character-by-character co-editing or remote cursors (changes arrive about every three seconds), suggestion mode, footnotes, headers and footers, page layout, equations, drawings, voice typing, spell-check beyond the browser's, translation, add-ons, folders, offline editing, sign-up or email invitations. `.txt` import is literal text.

See [ARCHITECTURE.md](ARCHITECTURE.md) for design, [docs/DECISIONS.md](docs/DECISIONS.md) for tradeoffs, [progress.md](progress.md) for test evidence.
