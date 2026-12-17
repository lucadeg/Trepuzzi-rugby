# Fantasy database integration
Baseline: f082f75d5cf2fd329e93175776a4428dea86c1c4

Run only on a disposable PostgreSQL database, never production.
Prerequisites: PostgreSQL, psql, dedicated database, auth.users and anon/authenticated roles compatible with the target platform.
Apply in this order with psql -X -v ON_ERROR_STOP=1:
1. fantasy_core.sql
2. fantasy_gameplay.sql
3. fantasy_market.sql
4. fantasy_lineups.sql
5. fantasy_league_join.sql
6. fantasy_competitions.sql
7. fantasy_invites.sql
8. fantasy_reconciliation.sql
9. fantasy_scoring.sql
10. fantasy_social.sql
11. fantasy_sessions.sql
12. fantasy_api_role.sql
13. fantasy_invite_transactions.sql

After application verify table count, RLS, function signatures, privileges, foreign keys, rollback and concurrency. No production credentials or data should be used.
Current status: runtime discovery on Laptop_3lucadeg found no PostgreSQL commands on PATH or standard installation/service. No migration executed. Unit regression 79/79 on baseline, not database integration evidence.

## Forward migration registry update

The competition integration and native fresh-schema runners now include migration 23, `fantasy_auth_correlation.sql`, after `fantasy_scoring_lock_order.sql`. Historical results cover only their original baselines. Migration 23 is not executed or certified. Native resume does not apply new migrations; use a fresh disposable schema for this baseline.
