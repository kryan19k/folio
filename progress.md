# Live implementation ledger
Status: third phase (live co-editing, suggestions, page layout, equations, drawings) verified locally against the hosted database. All phases are live.
- Actual assignment start (human): TBD
- Hard stop (start + max 6h, including planning): TBD
- Submission reserve: final 60 min
- Implementation started: 2026-12-13 16:04 PST
- Current task: T13 (video and submission, human)
- Branch: main, github.com/kryan19k/folio (private)
- Live URL: https://folio-three-red.vercel.app
- Drive folder / video URL: TBD
- Blockers: none technical. Deadline still needs setting by the human.

| Milestone | State | Owner | Evidence |
|---|---|---|---|
| M0 foundation | done except preview deploy | Claude | build passes, database reachable |
| M1 data/auth | done | Claude | integration tests |
| M2 editing | done | Claude | unit tests, browser check |
| M3 sharing/import | done | Claude | integration tests, browser check |
| M4 QA/polish | done | Claude | see ledger |
| M5 deployment | done | Claude | live integration tests |
| M6 submission | pending | unassigned | — |

## Active work
T13: record the video, create the Drive folder, submit.

## Handoff history (append only)
### Planning handoff
- Completed: repository planning files created; architectural choices proposed, not implemented.
- Next: inspect repo, confirm timebox, provision database/deployment, scaffold (T00–T02).
- Evidence: no implementation tests run; do not imply otherwise.

## Verification ledger
| Date/time | Task | Command or manual procedure | Result / evidence |
|---|---|---|---|
| 2026-12-13 | T03 | `npm run db:migrate`, `npm run seed:demo` twice | applied; second seed only updated |
| 2026-12-13 | T10 | `npm run lint`, `typecheck`, `build` | pass |
| 2026-12-13 | U01-U07 | `npm test` | 26 of 26 pass |
| 2026-12-13 | I01-I10 | `npm run test:integration` on local production build, hosted database | first run 13 of 14: signed-out page returned 200 before redirecting. Fixed in `proxy.ts`; rerun 14 of 14 |
| 2026-12-13 | E01 | browser: heading, bold, underline, bulleted list, reload | preserved. Italic and numbered list covered by tests, not by hand |
| 2026-12-13 | E02 | browser: import, share, then Bob and Charlie in turn | Bob read-only, Charlie not found. Same browser with sign-out, not two contexts |
| 2026-12-13 | T07 | browser: simulated offline save, then an edit from elsewhere | draft kept, Retry saved; conflict kept the newer server copy |
| 2026-12-13 | T11 | browser at 360px and 1280px | no page overflow |
| 2026-12-13 | E03 | `TEST_BASE_URL=https://folio-three-red.vercel.app npm run test:integration`; browser sign-in and document open | 14 of 14 |
| 2026-12-13 17:05 | Phase 2 | `npm run lint`, `typecheck`, `build`, `npm test` | pass; 38 of 38 |
| 2026-12-13 17:05 | Phase 2 | `npm run test:integration`, local production build, hosted database | 23 of 23 |
| 2026-12-13 17:06 | Phase 2 | phase 1 integration tests against the live (old) deployment after migrations 002 and 003 | 14 of 14 |
| 2026-12-13 | Phase 2 | browser as Alice, with Bob editing through the API | live update, stale-save merge, same-paragraph conflict, save as copy, comments shown, find and replace, version restore, Word round trip, Markdown import, image, table, trash, both themes, 375px without overflow. Found and fixed: Word images dropped on import, copied images tied to the original document |
| 2026-12-13 17:39 | Phase 3 | `npm run lint`, `typecheck`, `build`, `npm test` | pass; 43 of 43 |
| 2026-12-13 17:41 | Phase 3 | `npm run test:integration`, local production build, hosted database | 28 of 28. An earlier run was 26 of 28: editors joined the live channel before sign-in was attached. Fixed in `lib/live.ts` |
| 2026-12-13 17:42 | Phase 3 | phase 1 integration tests against the live (old) deployment after migration 004 | 14 of 14 |
| 2026-12-13 | Phase 3 | Alice and Bob signed in side by side (two origins in one browser) | typing in one line from both sides, named cursors, separate undo, suggestions, restore while both are open, fallback with the live connection blocked, viewer sees typing, downgrade and removal while open. Found and fixed: a downgraded person kept editing tools |
| 2026-12-13 | Phase 3 | browser: equation, drawing, footnote, page setup | insert and re-edit; every sheet 11 in tall at 50, 100 and 150% zoom; dialogs at 375px in dark mode |
| 2026-12-13 | Phase 3 | headless Edge print to PDF; Word export read as XML; Word re-import | 6 Letter pages with header, footer and numbers; tracked changes, footnote, page size present; footnote and drawing survive re-import. The Word file was not opened in Word |
| 2026-12-13 17:46 | Phases 2 and 3 live | `TEST_BASE_URL=https://folio-three-red.vercel.app npm run test:integration`; browser sign-in, document open and live channel joined | 28 of 28 |
| — | Phase 2 | replying to and resolving comments by hand | not run |
| — | — | screen reader, full keyboard-only pass, Safari and Firefox | not run |

## Scope cuts and blockers
Record time, decision, impact, workaround and whether human approval required.
