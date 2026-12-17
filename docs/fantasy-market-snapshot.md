# Fantasy Rugby market snapshot

V11.137: read-only market, wallet and roster.

Apply backend/fantasy_market_snapshot.sql after fantasy_market_atomic.sql and its prerequisites, in the existing SQL migration order. Do not apply to production until the migration chain and authenticated REST contract have been verified in staging.

POST /rest/v1/rpc/fantasy_market_snapshot receives p_tournament (UUID) and p_offset (integer, 0 to 1000000). Requires the authenticated user's bearer token. No caller-supplied user ID. RLS and the explicit membership guard apply. The snapshot uses SECURITY INVOKER and exposes only authorized player columns; source_key remains inaccessible.

The balance and price amounts are integer strings, with the balance aggregated across the complete ledger. The last 20 ledger entries are display history, not the basis for the balance. Market pages return up to 25 rows (24 displayed plus lookahead); the roster is not paginated (existing 30-player purchase constraint). The function reads all components within one statement snapshot. Offset pagination can shift when offers change between requests.

Browser purchase is intentionally disabled: the existing server gateway and private purchase command must remain the only mutation path. Deployment must provide and verify an authenticated command URL, authoritative price confirmation, idempotency/retry behavior, and post-purchase snapshot refresh. Do not expose a service-role key or grant browser access to the private purchase function.

Local verification (from repository root, pinned PGlite 0.3.15 in isolated test dependencies):
- node tests/sql-market-snapshot.mjs .
- node tests/sql-market-functional.mjs .
- node --test tests/api-gateway.test.mjs tests/http-handler.test.mjs tests/fantasy-service-deadlines.test.mjs
- npx playwright test tests/fantasy-dashboard.spec.cjs --workers=1

The browser suite uses controlled network responses. The SQL suites execute the migration and authorization logic in PGlite. These do not certify the hosted Supabase API or a production deployment.
