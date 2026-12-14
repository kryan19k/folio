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

Append actual deviations: date/time, author, decision, options considered, rationale, consequences, tests/evidence. Do not erase earlier decisions.
