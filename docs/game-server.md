# Treputium account service and staging checks

Updated 22 December 2026. **Arcade stays on GitHub Pages.** The account service is a separate staging candidate. The public [game hub](https://lucadeg.github.io/Trepuzzi-rugby/treputium/) offers Turbo, Fantasy, Academy and Match Center without registration. Static game links retain their Arcade destinations. No production migration, hosting change or public account activation is part of this procedure.

## Local verification

Use the repository root, Node.js with built-in SQLite (tested with 24.19.0) and the dependencies in the lockfile. Run `npm ci` on a fresh checkout. The tests need no club credentials.

```sh
npm run test:accounts
npm run test:accounts:browser
```

The browser test uses Playwright Chromium by default. To use an installed Chrome on Windows, set `$env:PLAYWRIGHT_CHANNEL = 'chrome'` in that PowerShell session. The Turbo queue browser test accepts the same setting.

| Check | What it covers |
| --- | --- |
| `test:accounts` | Windows CLI, migration integrity and rollback, role permissions, closed-by-default endpoints, rate limits, two separate users, league membership, quota on retries, private Academy results, restart, sign-out and 40 account form locales |
| `test:accounts:browser` | Registration, privacy checkbox and verification, keyboard login, reload, Fantasy league, Academy question, Turbo match and sign-out. Layout checks at 320, 375, 768 and 1440 pixels. Automated accessibility checks cover the sign-in form, registration form and account menu |
| `test:games` | Public game flows on the static site selected by the Playwright configuration. For an isolated build set `SITE_URL` to its served base URL, including the trailing slash |
| `check:accounts` | Read-only check of an explicitly selected staging origin after deployment |

The account tests start the Node service on loopback, use an in-memory PostgreSQL engine (PGlite) with the restricted API role and use a temporary SQLite file for Turbo. They replace outbound Supabase Auth requests and the Turnstile widget with local test adapters. Fixtures generate disposable identities, one championship, one match and a single active Academy level. They never use the live club database. A restart test restarts Node while retaining the test stores.

Native PostgreSQL is a separate test. Run `node --test backend/server.integration.test.mjs` only with `TEST_DATABASE_ADMIN_URL` supplied securely for a disposable PostgreSQL cluster configured to accept the temporary local login. The test creates a database and roles. Some bootstrap roles are cluster-wide. Retire the disposable cluster after use. This check is skipped when the variable is absent. The earlier PostgreSQL 16 run covered the previous 73 migrations. The current 74-migration plan still needs a native run.

## Staging architecture

Keep the existing public origin, DNS and Pages branch unchanged. Use a separate, access-controlled HTTPS hostname for staging. The frontend and game API must share that origin. Use the repository root as the Node asset root. Only the output of `scripts/build-pages.mjs` belongs in the static web root.

| Route | Destination |
| --- | --- |
| `/fantasy/*`, `/area-riservata/academy/*` | Node serves game assets and injects same-origin configuration and the enabled features into the game pages |
| `/api/fantasy/*` | Node handles identity, sessions, CSRF, account data, Fantasy, Academy and Turbo |
| `/healthz` | HTTP 200 and `{"ok":true}` when the API pool can execute a database query |
| All other paths | Static build behind the same proxy, including privacy information, images and public Arcade |

The existing proxy routes are in [deploy/Caddyfile](../deploy/Caddyfile). Build the static tree with `node scripts/build-pages.mjs deploy/site-dist` into a fresh output directory. The builder reads Git-tracked paths. Include the server-only SQL, modules and styles in the server package. Keep them out of the public static tree.

## Prepare a clean database

1. Select an isolated Supabase project where Auth and the game database share the same user IDs. Confirm the target and a recoverable backup before any write. Keep production and member data out of staging. A separate PostgreSQL installation requires its own mapping to verified identities in `auth.users`.
2. Inject a migration connection as `DATABASE_URL` in the migration job only. Run `node backend/migrate.mjs --dry-run`. This reads the migration ledger without creating tables. A fresh database should report 74 pending migrations. An existing club schema without its migration history or a changed SQL checksum needs reconciliation before applying the plan. Do not mark migrations as applied by hand.
3. On the approved staging target run `node backend/migrate.mjs`, then repeat the dry run and expect zero pending migrations. Each migration and its receipt in `public.game_migrations` commit together. Previously completed migrations survive a later failure. The first migration includes the club schema. Reserve `--bootstrap` for blank, disposable plain PostgreSQL instances. Managed Supabase owns its existing Auth schema.
4. Use a separate runtime login with no inherited privileges. Confirm it can select the three roles used by [backend/server.mjs](../backend/server.mjs) through the configured PostgreSQL connection. The API pool uses `fantasy_api`, the draft scheduler uses `fantasy_draft_worker`, and maintenance and fixture reads use `service_role`. Verify role selection on the actual connection or pooler. If role selection fails, stop and resolve it with the staging database administrator. Keep administrator credentials out of the server.
5. For optional Academy V3 only, apply `fantasy/server/academy-service-v3.sql` then `fantasy/server/academy-runtime-v3.sql` once on a clean staging database after the base plan. Review the SQL from the `accountSeed()` export in `fantasy/server/academy-seed-v3.mjs` before applying it privately. It verifies five modules and 500 questions and leaves them inactive. Enable reviewed modules only. Keep the question bank, correct answers and seed output off the public site.

## Configure the service

Use the hosting secret store. The variable names are also in [deploy/.env.example](../deploy/.env.example). Keep secret values, cookies, proofs, addresses, request bodies and email links out of Git and test reports.

| Setting | Staging value or check |
| --- | --- |
| `SITE_HOST`, `PUBLIC_ORIGIN` | Staging hostname and its exact HTTPS origin without a trailing slash |
| `HOST`, `PORT`, `TRUST_PROXY` | Default listener is loopback on 8080. Enable proxy trust only behind a controlled proxy that overwrites forwarded headers |
| `DATABASE_URL`, `SESSION_SECRET` | Runtime connection and a stable, randomly generated secret with at least 32 bytes encoded in base64 |
| `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` | Staging Auth HTTPS origin and its publishable key. Never use an administrator key |
| `PUBLIC_AUTH_ENABLED`, `TURNSTILE_SITE_KEY` | Default off. Require email confirmation and configure Turnstile verification inside staging Supabase Auth first. Allow the staging hostname in Turnstile. Only its public site key belongs in this service |
| `LOGIN_PER_MINUTE`, `SESSION_TTL_SECONDS` | Defaults are 10 attempts per minute and 3600 seconds. The login budget is shared by the three authentication routes within one server process |
| `ACADEMY_ENABLED`, `ACADEMY_ACCOUNT_ENABLED` | Default off. Use the second flag for the V3 account service. Leave ranking, badges and XP disabled |
| `TURBO_ENABLED`, `TURBO_DATABASE` | Default off. Provide one dedicated persistent SQLite path, include the volume in backup and restore checks and use one writer |
| `DRAFT_WORKER` | Enabled by default. Use one scheduler for the staging database |

Start the service with `node backend/server.mjs` behind the staging proxy. For the existing container packaging, [Dockerfile](../Dockerfile) and [deploy/docker-compose.yml](../deploy/docker-compose.yml) describe the application, proxy, static mount and persistent volume. Keep migrations separate from runtime startup.

## Acceptance and rollback

1. With public authentication off, verify password sign-in and registration are unavailable and public Arcade still opens. Confirm the separate identity proof integration behaves as intended.
2. After configuring Auth, enable `PUBLIC_AUTH_ENABLED` on staging and restart. Set `GAME_STAGING_ORIGIN` to the exact staging HTTPS origin. Run `npm run check:accounts`. The command sends GET requests without credentials, follows no redirects and checks database health, account configuration, assets and HTTP 401 on anonymous team access. It never submits the form.
3. At `/fantasy/account.html`, use dedicated test mailboxes. Confirm the verification widget works on mobile and desktop. Registration must issue no game session. Check delivery, return URL, rejection before confirmation, login after confirmation and the expired challenge flow. Confirm the browser receives an HttpOnly game cookie and CSRF protection. Check that email confirmation does not expose a provider token to the public site.
4. Use two isolated browser profiles and approved test fixtures. Create a Fantasy league, join it from the second account, verify separate teams and reload after restarting Node. For Turbo, join the same eligible match twice and verify a single admission. For Academy, submit 20 answers, repeat the submission and verify a single attempt visible only to its owner. Confirm sign-out returns the protected team request to HTTP 401.
5. Record the tested revision, environment name, UTC time, aggregate results and unresolved checks. Review club privacy and age rules, editorial approval, sports data provenance, concurrency and backup restoration before any release. See [game service status](game-service-status.md) for the existing release criteria.
6. To withdraw staging, restrict the staging route first, disable the public and optional feature flags and stop the staging service. Disabling registration alone does not revoke existing sessions. Use the approved session revocation and database or volume recovery procedures if needed. Leave Pages and its players’ local progress untouched.
