# AI workflow note
## Tools used
Confirmed: ChatGPT helped draft architecture, scoped backlog, agent instructions, QA matrix and submission templates. Claude Code (Claude Opus 5.5) wrote the implementation, tests and these documents from that plan.

## Where AI accelerated work
Planning: converted assignment into timeboxed vertical slices and testable contracts. Implementation: one pass produced the schema and access policies, API, editor, sharing, import and tests, which were then run against the real database.

## Output I changed or rejected
Found by running the code, and corrected by the agent:
- The first access check for signed-out visitors returned HTTP 200 and redirected afterwards. An integration test caught it, and `proxy.ts` now sends a real redirect.
- The first seed script failed on a SQL type mismatch. It ran in a transaction, so nothing was left half-written.
- The plan's service-role seed was replaced with SQL, removing a powerful key from the setup.
- Phase 2, browser check: pictures in Word files vanished on import, and copied documents kept pointing at the original's images. Both fixed and retested.
- Phase 3, two sessions side by side: an open editor kept its tools after being switched to view-only (the server refused the saves). The live check now returns the role. A test also caught editors joining the live channel before their sign-in was attached.
- The human reviewed the first version, judged it too basic, and directed the new design, themes and wider feature set.

My own call: I rejected the first version as too basic, supplied a new design to match, and asked for light and dark themes. When live co-editing, suggestions and page layout were listed as left out, I had them added.

## Verification and judgment
Agent-run: lint, typecheck, build, 43 unit tests, 28 integration tests including direct row-level-security and live-channel probes, and browser checks. Results and gaps are in progress.md.

Human-run: I tested the features myself and checked security, making sure nothing sensitive, such as API keys, was exposed.

## Working log (append throughout build)
| Time | Tool/model | Task | Proposal/output | Accepted/changed/rejected and why | Verification |
|---|---|---|---|---|---|
| Planning | ChatGPT | architecture | timebox, contracts and handoff pack | proposed baseline; human review pending | implementation not tested |
| 2026-12-13 | Claude Code, Opus 5.5 | T00-T11 | full implementation | accepted after tests; corrections above | progress.md |
| 2026-12-13 | Claude Code, Opus 5.5 | Phase 2 | redesign, themes, collaboration, file formats | accepted after tests; corrections above | progress.md |
| 2026-12-13 | Claude Code, Opus 5.5 | Phase 3 | live co-editing, suggestions, footnotes, page layout, equations, drawings | accepted after tests; corrections above | progress.md |

AI is an accelerator, not the authority on correctness. Keep final note concise and grounded in observed work. No fabricated personal review claims.
