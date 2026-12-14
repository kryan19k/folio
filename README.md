# Folio
A collaborative document workspace: write, import, share and edit together live. Built for the Ajaia developer assignment.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/editor-dark.png">
  <img alt="Folio with the document Q1 Product Strategy open in the editor" src="docs/images/editor-light.png">
</picture>

- **Live app:** https://folio-three-red.vercel.app
- **Video walkthrough (5 minutes):** https://www.loom.com/share/77c235d524654ae795068e442d3cb9fa
- **Built with:** Next.js, React, TypeScript, Tailwind CSS, Tiptap, Yjs and Supabase (Postgres, Auth, Realtime), hosted on Vercel
- **Demo accounts** (deliberately public, so keep private text out): `alice@example.com` (owner), `bob@example.com` (recipient), `charlie@example.com` (outsider). Password for all three: `folio-demo-2026`. The login page has one-click buttons.

## Review it in three minutes
1. Continue as Alice and open **Q1 Product Strategy**. Format something, wait for **Saved**, then reload.
2. Choose **Upload a file** and pick a `.docx`, `.md`, `.html` or `.txt` file.
3. Choose **Share**. Bob is already an editor there; switch him to viewer, or invite `charlie@example.com`.
4. In a second browser, continue as Bob and open the same document. Type in both, even in the same sentence: text and named cursors appear as you type. Switch the pencil menu to **Suggesting**, change a few words, then accept or reject them from the comments panel.
5. Use the **+** menu for an equation, drawing or footnote, and the **…** menu for **Page setup** (paper size, margins, header, footer, page numbers).
6. Remove Bob's access, then open the URL as that person. It is not found.
7. Switch between light and dark under **Settings**.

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
| `npm test` | import, content validation, autosave, shared history, suggestions, page breaks, templates |
| `npm run test:integration` | real sessions against a running app (`npm run build && npm start`) and the real database, including direct row-level-security and live-channel probes. Set `TEST_BASE_URL` to test a deployment. Removes the documents it creates. |

## What it does
- **Write:** headings, fonts, sizes, colours, highlight, alignment, line spacing, indents, lists, checklists, links, images (paste, drop or upload, resizable), tables, quotes, code, footnotes, equations (LaTeX), drawings, find and replace, outline, word count, zoom, keyboard shortcuts.
- **Lay out pages:** paper size, orientation, margins, header, footer, page numbers and manual page breaks, on screen, in print and in Word files.
- **Work together:** letter-by-letter co-editing with named cursors, suggestions to accept or reject, viewer and editor roles, comments with replies, presence. If the live connection is blocked, edits still merge about every three seconds.
- **Stay safe:** autosave with offline retry, version history with restore, trash.
- **Move files:** import Word, Markdown, HTML and text. Export Word, HTML and text, or print to PDF.
- **Organize:** search, favorites, recent, templates, light and dark.

## What it does not do
No voice typing, spell-check beyond the browser's, translation, add-ons, folders, offline editing, sign-up or email invitations. `.txt` import is literal text.

Limits of what is there: suggestions cover text and new lines, not formatting or inserted objects. On screen a page breaks between paragraphs and list items, so a printed page can break a little differently. Footnotes are listed at the end of the document, though Word files place them on their page. Word files get equations as LaTeX text and drawings as pictures. Restoring a version starts a new undo history.

See [ARCHITECTURE.md](ARCHITECTURE.md) for design, [docs/DECISIONS.md](docs/DECISIONS.md) for tradeoffs, [progress.md](progress.md) for test evidence, and [AI_WORKFLOW.md](AI_WORKFLOW.md) for how AI was used.
