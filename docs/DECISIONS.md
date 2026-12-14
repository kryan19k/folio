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
