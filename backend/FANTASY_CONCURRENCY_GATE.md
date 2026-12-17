# Native concurrency gate

Static audit of core/gameplay/draft/draft_timeout/h2h/knockout foreign keys, API role and social functions; migration 22 regression baseline a071f1ee7d3ff6ec1db1bbab3fa858e640091cdd: 22 migrations, 20 tests passed, PID 30640, exit 0. No native concurrency result.

Explicit ordering: league before team/round; draft config before team. Social profile locks sorted by user_id. Foreign key checks may acquire key-share locks on referenced rows; implicit locks and trigger interactions require native verification.

Acceptance matrix (two independent native PostgreSQL connections, disposable database only):

| Race | Required invariant |
|---|---|
| Two picks same version | At most one committed pick, one version increment, one debit |
| Manual pick vs timeout | Exactly one turn resolution, no duplicate pick/skip |
| Lineup vs scoring | No deadlock; closed round rejects late lineup; consistent scores |
| Join vs configure draft/H2H/knockout | Enrollment serialized; no unseeded participant after freeze |
| Reciprocal social mutations | No deadlock; block removes follows in both directions |
| Market vs lineup | No deadlock; assigned player cannot be sold |

Use explicit transaction barriers, bounded lock and statement timeouts, SQLSTATE capture (40P01, 55P03, 40001), and independent final ledger readback. Do not treat timeout as PASS. Verify effective role and server version. Do not run against production. Native server availability and connection setup remain blockers; embedded PGlite tests are not a substitute.
