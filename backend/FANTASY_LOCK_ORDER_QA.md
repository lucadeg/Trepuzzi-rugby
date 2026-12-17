# Lock ordering QA

Test baseline: `9b5ad54101305b3bcd93914c968a4bc130c377e7`. Migration commit: `2649b84b4a387397d3dc4fa2cbc472529bc8c4ce`.

Laptop_3lucadeg, PID 22276, disposable PGlite database. 21 migrations applied; 19 tests passed, zero failed, skipped or cancelled. Node test duration 7580.4598 ms, process runtime 8.38 s, exit 0. New restricted-role market/lineup regression passed in 45.7899 ms.

League-first acquisition is implemented in save_lineup and market_mutate. Ownership, replay, version, lineup sale restriction and balance assertions passed. Draft, timeout worker and API regressions passed.

Scope limitation: single embedded database execution is not native multi-connection PostgreSQL concurrency evidence. Full lock graph audit and native concurrent transactions remain pending. No production migration or deployment authorized by this result.
