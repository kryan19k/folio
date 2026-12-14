# Architecture
## Differences from the original design below
The sections after this one are the planning design, and the build follows them except here:
- **No browser Supabase client.** Login is a server action, so the browser only ever talks to this app.
- **Content loads on mount** through `GET /api/documents/:id` after the server page checks access. Browser Back and Forward therefore never revive a stale copy.
- **Revisions** advance only in the `documents_advance_revision` trigger. Column grants stop clients from writing `revision`, `owner_id` or timestamps.
- **RLS helpers** are `private.is_document_owner` and `private.has_document_share`.
- **Migrations and seed use `DATABASE_URL`**, so no service-role key exists anywhere. The seed writes Supabase `auth` tables by SQL.
- **Demo password** is a committed constant in `lib/demo-accounts.json`, shared by the login page and the seed.
- **`proxy.ts`** refreshes sessions and redirects signed-out visitors. Pages, API routes and RLS each still check access.
- **Autosave logic** is the plain class `lib/autosave.ts`, so it is testable without React.
- **Page status:** an inaccessible document page shows "not found" but streams with HTTP 200, because the loading state is sent first. The API returns a real 404.


## Second phase: the full workspace
Migrations `002_workspace.sql` and `003_images.sql`. Every rule below is enforced by row-level security as well as by the API.
- **Roles:** owner, editor, viewer, from `private.document_role(doc)`. Editors change title and content. Only owners share, trash or delete. Viewers read and comment. A trashed document is visible to its owner only.
- **Simultaneous edits:** `lib/merge.ts` does a three-way merge by top-level block. A save that loses the revision check (409) fetches the newer copy, merges and retries. If both people changed the same block, autosave stops and the user chooses. `components/editor/session.ts` owns this.
- **Near-live updates:** `POST /api/documents/:id/live` every 3 seconds while the tab is visible records presence and returns the revision, people and a comment fingerprint. This needs no socket server, at the cost of about 3 seconds of delay.
- **Versions:** a trigger keeps the replaced state at most every 5 minutes, or whenever the author changes, up to 50.
- **Comments** store the quoted text and position. Highlights are editor decorations, so comments never alter the document. If the quoted text is rewritten, the comment stays in the panel without a highlight.
- **Images** are stored in Postgres (2 MB each, 60 per document) and served through an access-checked route. Copied content gets its own images.
- **File conversion** runs in the browser (`lib/convert.ts`). Files become structured JSON, unsafe links and attributes are dropped, and the server validates the result.
- **Theme:** CSS `light-dark()` tokens plus a cookie, so pages never flash the wrong theme.

`PATCH /api/documents/:id` now returns the summary without content. New routes: `live`, `state`, `duplicate`, `images`, `versions`, `comments`, and `PATCH shares/:userId`.

## Third phase: live co-editing, suggestions, page layout
Migration `004_collaboration.sql`. This replaces `lib/merge.ts` and the first two points on simultaneous edits and near-live updates above.
- **Shared history:** each document has a Yjs history (`collab_state`) saved together with the JSON content. The JSON stays the source for search, export, versions and validation. The history is never trusted on its own: the server validates the JSON on every save.
- **Two paths, one merge:** keystrokes and cursors go between browsers over a private Supabase Realtime channel (`lib/live.ts`). Saves and the 3-second check still go through the API. A save that loses the revision check fetches the newer history, merges and retries. If the channel is blocked, the second path alone keeps everyone in step.
- **Epoch:** when content is replaced without its history (version restore, or a direct API write), the trigger clears the history and raises `collab_epoch`. Open editors then reload instead of merging two unrelated histories.
- **Channel access:** policies on `realtime.messages` let members listen and only owners and editors send. The channel name contains `live_key`, a secret that changes when someone loses access, changes role, or the document is trashed. Realtime checks policies when joining, so a removed person could keep hearing the old channel until the others move: at once for changes made in the Share panel, otherwise within about 3 seconds.
- **Browser token:** `GET /api/realtime` hands the signed-in user their own short-lived session token, because the channel connects straight to Supabase. This is the one exception to "the browser only talks to this app".
- **Trust limit:** cursor names come from the sender's browser, so an editor could show a false name. Suggestion authors have the same limit. Saved revisions record the verified user.
- **Roles while open:** the 3-second check returns the current role, so an open editor turns read-only when access is reduced or removed.
- **Suggestions** are insertion and deletion marks on text (`lib/suggestions.ts`). A suggested new line is a marked line-separator character that becomes a real paragraph when accepted.
- **Pages:** `documents.page` holds the setup, or null for pageless. `lib/pagination.ts` measures blocks and adds spacers as decorations, so automatic page breaks never enter the content. Manual breaks do. Printing uses CSS `@page` rules.
- **Equations** are stored as LaTeX and rendered by KaTeX. **Drawings** are stored as a validated list of shapes, never as SVG markup.

# Original design
## Decision summary
Next.js monolith (App Router, TS), Tiptap JSON, Supabase Postgres + Auth, Vercel. Single deployable service; no WebSocket or background worker. Server route handlers and shared server-only DAL, DB RLS, optimistic concurrency. Viewer sharing is sufficient for P0; editing by multiple users is deferred. Database survives deploys and refreshes. Auth uses seeded password accounts to avoid email setup. All reviewers use demo data only. Verify free access/quotas and deployment terms before committing.

```mermaid
flowchart LR
  UI[Browser workspace and Tiptap] -->|HTTPS JSON / multipart| API[Next.js route handlers]
  UI -->|Password login| AUTH[Supabase Auth]
  API --> DAL[Server-only auth validation and DAL]
  DAL -->|User session scoped queries| DB[(Postgres JSONB + RLS)]
  AUTH --> DAL
```

## Repo layout (adapt scaffold without unnecessary folders)
```
app/(auth)/login/page.tsx
app/(workspace)/layout.tsx
app/(workspace)/documents/page.tsx
app/(workspace)/documents/[id]/page.tsx
app/api/documents/route.ts
app/api/documents/[id]/route.ts
app/api/documents/[id]/shares/route.ts
app/api/documents/[id]/shares/[userId]/route.ts
app/api/documents/import/route.ts
components/workspace/{sidebar,document-list}.tsx
components/editor/{document-editor,toolbar,save-status,share-dialog}.tsx
lib/supabase/{client,server}.ts
lib/server/{auth,documents,sharing}.ts
lib/{validation,import-text,editor-schema}.ts
hooks/use-autosave.ts
supabase/migrations/001_initial.sql
scripts/seed-demo.mjs
tests/{unit,integration,e2e}/
```

## Schema and policy blueprint
- profiles: id UUID PK references auth.users(id), display_name text, email text unique lowercased; seed only known demo users. Authenticated profiles readable in this demo directory, no arbitrary public signup; do not expose other user metadata. Service role used only by local seed script. No runtime client write access to profiles.
- documents: id UUID PK default gen_random_uuid(), owner_id UUID FK profiles NOT NULL, title text NOT NULL default 'Untitled document' length 1–120, content JSONB NOT NULL default canonical empty doc, revision integer NOT NULL default 0 CHECK >=0, created_at and updated_at timestamptz default now(). index(owner_id, updated_at desc).
- document_shares: document_id UUID FK documents ON DELETE CASCADE, user_id UUID FK profiles, role text CHECK role='viewer' for P0, created_at timestamptz; composite PK(document_id,user_id), index(user_id,document_id).
- Canonical empty JSON: {"type":"doc","content":[{"type":"paragraph"}]}. No raw HTML column. DB checks title length, JSON object type; app validates full structure. Updated timestamp/revision advanced atomically by DB update trigger or one checked update implementation; choose one authoritative path, do not double-increment.
- Enable RLS on all tables. Revoke anon access. Grant authenticated only needed SQL privileges. Document SELECT owner or matching share; INSERT owner = auth.uid(); UPDATE owner only, WITH CHECK owner unchanged (restrict update grants to title/content/revision or enforce trigger; never allow owner_id/id changes). No DELETE required. Shares SELECT owner or recipient, INSERT/DELETE owner only; no arbitrary UPDATE required. Reject owner self-share, nonexisting target, duplicates idempotently. Enforce self-share at DB boundary if practical. Profile read restricted to authenticated demo directory.
- Avoid recursive RLS: policy helpers `private.is_document_owner(doc_id)` and `private.has_document_access(doc_id)` can be SECURITY DEFINER functions with fixed empty search_path, fully qualified relations, auth.uid() internal, no actor parameter, minimal boolean result, restricted EXECUTE to authenticated, owned by trusted migration role. Do not expose helper schema via REST. Verify actual policies with all three sessions. Alternatively use equivalent nonrecursive policy design; record choice. No broad service role bypass in app routes.
- For robust mutation contract prefer DB trigger or narrow RPC so direct authenticated DB requests cannot bypass revision advancement. Trigger on update sets NEW.revision=OLD.revision+1 and updated_at=now(); server performs conditional UPDATE WHERE id AND revision=expected, returns new row. Direct client writes are outside supported editor protocol but cannot bypass RLS or modify ownership; note this limitation if not using restricted RPC. If using RPC, enforce ownership and expected revision inside and restrict direct column writes.

## Auth and route contracts
Use Supabase SSR cookie session, verified getUser() or documented equivalent verified claims server-side. Middleware/proxy refresh only, not authorization. Every handler and server page checks actor. No cached cross-user data. For cookie-authenticated mutations reject unexpected Origin against configured canonical allowed origin (test local and deployed); no permissive CORS. Never accept actor identity or owner from body. Use Zod schemas and consistent responses `{error:{code,message}}` on failure. No stack traces. 401 no session; 404 nonexistent/inaccessible document; 403 visible but action forbidden; 400 malformed; 409 stale revision; 413 oversized; 415 unsupported file; 500 generic unexpected. Use no-store for user-scoped data. Validate UUIDs.

| Endpoint | Input / success | Rule |
|---|---|---|
| GET /api/documents | `{documents:[{id,title,ownerId,ownerName,access,updatedAt,revision}]}` | owner or share only; sort updated desc; no body JSON |
| POST /api/documents | `{title?}` → 201 document | actor becomes owner |
| GET /api/documents/:id | full doc + `access:owner/viewer` | accessible only |
| PATCH /api/documents/:id | `{expectedRevision,title?,content?}` → updated doc | owner only; at least one field; atomic compare-and-update |
| GET /api/documents/:id/shares | list recipient profiles | owner only |
| POST /api/documents/:id/shares | `{email}` → grant viewer | owner only; normalized known account; no email actually sent |
| DELETE /api/documents/:id/shares/:userId | 204 | owner only; optional revoke but recommended |
| POST /api/documents/import | multipart `file` → 201 doc | actor owns imported doc |

Login/logout may use server actions, always validate. Server pages may call DAL directly instead of internal HTTP. UI directory can be server-loaded from profiles; use known demo accounts, no search service. Share link is standard document URL and does not confer rights.

## Content and import validation
Use installed Tiptap/ProseMirror schema on server (pure schema modules; no DOM) and Zod size/type boundary. Allow only installed P0 node/mark types (doc, paragraph, text, heading levels 1–3, bulletList, orderedList, listItem, hardBreak and marks bold/italic/underline; if StarterKit other nodes/marks enabled, disable or explicitly validate). Reject unknown types, unexpected attrs, malformed nesting; `nodeFromJSON` plus `check()` and explicit allowlist. Limit serialized content to 1 MiB UTF-8, node depth 32 and nodes 20k; enforce before expensive recursive schema checks. Title trimmed 1–120. Do not use dangerouslySetInnerHTML. Set sensible request size bounds before parsing when available; check actual payload sizes server-side. Keep errors useful.

Import TXT/MD plain text only: check filename extension (not just claimed MIME), actual bytes <=512 KiB, decode via TextDecoder('utf-8',{fatal:true}), reject NUL/disallowed binary control chars and whitespace-only text, normalize CRLF, strip BOM, derive safe title from basename (trim/truncate; fallback Imported document), convert lines to paragraphs, no HTML parser. Enforce output JSON size/node limits as well and report excessive structure. Import transaction creates new doc only after validation. Markdown markers remain literal; do not advertise Markdown rendering. TXT alone acceptable if behind. No storage bucket needed because raw upload not retained.

## Autosave state machine
Maintain per-document currentRevision, latest snapshot, dirty generation, acknowledged generation, one in-flight request, debounce timer. Content/title changes increment generation. After 700ms capture immutable latest snapshot and expected revision, send PATCH; only one in flight. On success update revision and acknowledged generation of captured snapshot; if newer dirty snapshot exists queue next save, otherwise mark Saved. Never replace active editor content from response. On failure keep latest snapshot, show error + retry; network failure may be ambiguous (server committed) so retry may yield conflict. On 409 stop autosave, preserve draft, show reload latest (explicit discard confirmation) and copy local text option; do not auto overwrite. Before app navigation await flush and block navigation if unsuccessful unless user explicitly discards. beforeunload warns when dirty/inflight (best effort, no guaranteed unload save). Clear timers on unmount; use per-document instance/key to avoid cross-doc saves. Ctrl/Cmd+S flushes; do not claim Saved until server ack. Viewers never schedule saves. Tests cover slow response and edits during save. Optional local draft recovery is deferred.

## Deployment and limitations
Vercel Node runtime; persistent hosted Postgres; env vars `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (or documented anon key equivalent), `APP_ORIGIN`; seed-only `SUPABASE_SERVICE_ROLE_KEY`, `DEMO_PASSWORD` stored locally and never added to runtime if unnecessary. Update Supabase site URL/redirect config if needed. Seed idempotently with known demo emails and no destructive resets. Use reserved example.com demo addresses if provider allows; if not use designated test addresses without sending mail. Shared public demo accounts mean reviewers may see each other's demo changes; disclose, no sensitive docs. No registration, password reset, real-time coediting, email invites, DOCX, full Markdown parsing or enterprise ACLs. Browser refresh persistence is server-backed, not localStorage. Cloud free tier availability, credentials and provider access are unverified planning assumptions.
