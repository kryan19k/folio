# Live implementation ledger
Status: second phase (new design, themes, collaboration features) verified locally against the hosted database. First phase is live.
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
| — | Phase 2 | two real browsers side by side, printing, replying to and resolving comments by hand | not run |
| — | — | screen reader, full keyboard-only pass, Safari and Firefox | not run |

## Scope cuts and blockers
Record time, decision, impact, workaround and whether human approval required.
