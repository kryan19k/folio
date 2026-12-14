# Verification matrix
Status: plan only. Record actual results in progress.md; do not copy expected outcomes as observed results.

## Automated minimum
Use Vitest for import and save logic; meaningful tests required. At least one real integration or Playwright test of sharing highly recommended. If test environment unavailable, record blocker and perform manual live checks; never weaken assertions. Use isolated demo docs/unique titles, no destructive reset of reviewer data.

| ID | Test | Expected |
|---|---|---|
| U01 | valid UTF-8 TXT CRLF and blank lines | canonical paragraph JSON, safe title |
| U02 | invalid extension, >512KiB, invalid UTF8, binary, empty | rejected, no doc created |
| U03 | literal script/HTML input | text only, no executable markup |
| U04 | unknown node/mark, malformed nesting, oversized/deep JSON | validation fails |
| U05 | title empty/too long, missing patch fields | validation fails |
| U06 | edits during in-flight save | next request uses new revision and latest content |
| U07 | network error/conflict | dirty snapshot retained; newer copies merge; a replaced document stops autosave |
| I01 | Alice creates, updates, refreshes | persisted JSON and title, revision advances |
| I02 | Bob direct GET/PATCH before share | denied; list excludes doc |
| I03 | Alice grants Bob; Bob list/detail | shared doc visible read-only |
| I04 | Bob attempts PATCH/share/revoke via API | denied, DB unchanged |
| I05 | Charlie knows document URL | denied before and after Bob grant |
| I06 | stale revision PATCH | 409, newer content retained |
| I07 | logged-out API and direct URL | 401/redirect, no content |
| I08 | revoke if implemented | Bob loses next access; list excludes doc |
| I09 | direct Supabase query as anon/Bob/Charlie | RLS denies unauthorized reads/writes |
| I10 | duplicate share / self-share / unknown email | idempotent or clear validation error |
| E01 | create/format/save/reload in browser | bold italic underline headings and lists preserved |
| E02 | import then share across two browser contexts | actual recipient can open imported document |
| E03 | deployed app incognito | login, core journey, refresh and sharing work |

## Execution order
`npm ci` (or install for first lockfile), `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`, optional `npm run test:e2e`. Configure scripts actually available; document exact commands. Integration tests require seeded test environment; do not run destructive suites against production. Verify UI manually at desktop/mobile, keyboard-only, slow/offline network, reload, navigation while saving, viewer controls. Check browser console/network for errors and secrets. Run production smoke against actual URL using separate sessions, not one switched UI state. Capture screenshots only after real implementation; redact sensitive env values.

## Release severity
P0: unauthorized access, silent data loss, failed persistence, broken core flow, unreachable deployment. Fix before polish. P1: confusing error state, keyboard blockers, major mobile overflow. P2: cosmetic nits. If time expires, list unresolved issues accurately.
