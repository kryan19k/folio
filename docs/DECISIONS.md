# Decision log (proposed; record actual changes)
| ID | Decision | Rationale | Tradeoff |
|---|---|---|---|
| D01 | Next.js monolith + hosted Postgres | deploy quickly, persistent state | provider dependency |
| D02 | Tiptap structured JSON | rich editing without custom engine | editor schema evolution |
| D03 | Seeded real auth | clear identity without signup/email | public demo accounts only |
| D04 | Owner + viewer sharing | core sharing and enforceable permissions | no joint editing in P0 |
| D05 | TXT/MD literal text import | useful, safe, easy to verify | no Word/Markdown rendering |
| D06 | serialized save + optimistic revision | prevents silent stale overwrite | explicit conflict recovery, no merge |
| D07 | deploy early and reserve final hour | delivery is evaluated | fewer optional features |

| D08 | Seed over SQL, no service-role key | one fewer powerful secret to handle | depends on Supabase auth table layout |
| D09 | Demo password committed as a constant | it is public by design; login page and seed cannot drift | anyone can change demo data |
| D10 | Fetch content on mount | avoids stale cached copies after Back/Forward | one extra request per open |
| D11 | Editor role, search and dark mode deferred | core flow first | viewers cannot edit |

D08 to D11 were made on 2026-12-13 by the implementation agent during the build.

Append actual deviations: date/time, author, decision, options considered, rationale, consequences, tests/evidence. Do not erase earlier decisions.

## Second phase (2026-12-13, requested by the human after reviewing the first version)
- **Scope beyond the plan:** PLAN.md allowed one stretch item. The human asked for a new design, two themes and broad Google Docs coverage, so the scope cuts for editor role, history, comments and file formats were lifted.
- **Block merge over a CRDT:** it keeps plain JSON documents, the revision contract and serverless hosting. The cost is a prompt when two people edit one paragraph at the same moment.
- **Polling over websockets:** one deployable service; changes take about 3 seconds to appear.
- **Images in Postgres over object storage:** one access rule and no extra service. Revisit if documents become image-heavy.

## Third phase (2026-12-13, requested by the human)
- **Yjs over block merge:** the human asked for letter-by-letter co-editing, which lifts the "no CRDT" rule in AGENTS.md. JSON stays alongside the history, so validation, search, export and versions did not change. The same-paragraph conflict prompt is gone.
- **Supabase Realtime over our own socket server:** nothing new to host, and access is enforced by database policies. The cost is that the browser holds its own session token.
- **Suggestions on text only:** formatting and inserted objects are refused with a notice in suggesting mode instead of being applied silently.
- **Measured pages over a layout engine:** quick and editable, but a long paragraph is never split across two on-screen pages.
