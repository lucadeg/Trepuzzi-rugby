// Servizio di gioco Treputium: Fantasy, Academy con account, (opzionale) Turbo.
// Avvio:  node backend/server.mjs        (configurazione solo da variabili d'ambiente)
import { pathToFileURL } from 'node:url';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createFantasyApplication } from './fantasy-app.mjs';
import { createDraftWorker } from './fantasy-draft-worker.mjs';
import { createDraftScheduler } from './fantasy-draft-scheduler.mjs';
import { createQuotaMaintenance } from '../engine/quota-maintenance.mjs';
import { createMaintenanceScheduler } from '../engine/maintenance-scheduler.mjs';
import { createTurboAdmissionAdapter } from './treputium-turbo-admission.mjs';
import { createScheduledMatchAdapters } from './treputium-scheduled-match.mjs';
import { createPublicAuthProvider } from './treputium-public-identity.mjs';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const flag = (env, k) => ['1', 'true', 'on', 'yes'].includes(String(env[k] ?? '').toLowerCase());

export function readConfig(env = process.env) {
  const need = (k) => { if (!env[k]) throw new Error(`Variabile mancante: ${k}`); return env[k]; };
  const origin = need('PUBLIC_ORIGIN');
  const u = new URL(origin);
  if (u.origin !== origin) throw new Error('PUBLIC_ORIGIN deve essere solo schema+host (es. https://gioca.example.it), senza slash finale');
  if (u.protocol !== 'https:' && !['127.0.0.1', 'localhost'].includes(u.hostname)) throw new Error('PUBLIC_ORIGIN deve essere https (i cookie __Host- richiedono HTTPS)');
  const secret = Buffer.from(need('SESSION_SECRET'), 'base64');
  if (secret.length < 32) throw new Error('SESSION_SECRET: servono almeno 32 byte in base64 (openssl rand -base64 48)');
  if (flag(env, 'TURBO_ENABLED') && (!env.TURBO_DATABASE || env.TURBO_DATABASE === ':memory:')) throw new Error('TURBO_ENABLED richiede TURBO_DATABASE: percorso di un file SQLite persistente (es. /data/turbo.db)');
  const publicAuthEnabled = flag(env, 'PUBLIC_AUTH_ENABLED');
  const publicAuthSiteKey = publicAuthEnabled ? need('TURNSTILE_SITE_KEY') : undefined;
  if (publicAuthEnabled && !/^[A-Za-z0-9_-]{1,100}$/.test(publicAuthSiteKey)) {
    throw new Error('Invalid TURNSTILE_SITE_KEY');
  }
  const loginPerMinute = Number(env.LOGIN_PER_MINUTE ?? 10);
  if (!Number.isSafeInteger(loginPerMinute) || loginPerMinute < 1) throw new Error('Invalid LOGIN_PER_MINUTE');
  return {
    origin,
    port: Number(env.PORT ?? 8080),
    host: env.HOST ?? '127.0.0.1',
    databaseUrl: need('DATABASE_URL'),
    supabaseUrl: need('SUPABASE_URL').replace(/\/$/, ''),
    supabaseKey: need('SUPABASE_PUBLISHABLE_KEY'),
    secret,
    root: resolve(env.SITE_ROOT ?? resolve(dirname(fileURLToPath(import.meta.url)), '..')),
    trustProxy: flag(env, 'TRUST_PROXY'),
    loginPerMinute,
    publicAuthEnabled,
    publicAuthSiteKey,
    sessionTtl: Number(env.SESSION_TTL_SECONDS ?? 3600),
    academyEnabled: flag(env, 'ACADEMY_ENABLED'),
    academyAccountEnabled: flag(env, 'ACADEMY_ACCOUNT_ENABLED'),
    turboEnabled: flag(env, 'TURBO_ENABLED'),
    turboDatabase: env.TURBO_DATABASE ?? '',
    draftWorker: env.DRAFT_WORKER === undefined ? true : flag(env, 'DRAFT_WORKER'),
  };
}

// Verifica del token Supabase: solo utenti con email confermata.
export function supabaseIdentity({ supabaseUrl, supabaseKey, fetchImpl = fetch }) {
  return async (token) => {
    if (typeof token !== 'string' || token.length < 20) return null;
    const r = await fetchImpl(supabaseUrl + '/auth/v1/user', { headers: { apikey: supabaseKey, authorization: 'Bearer ' + token } });
    if (!r.ok) return null;
    const u = await r.json();
    return u && UUID.test(u.id) && (u.email_confirmed_at || u.confirmed_at) ? u.id : null;
  };
}

// Limite di tentativi di login per indirizzo IP (finestra di un minuto, in memoria).
export function loginLimiter({ perMinute, trustProxy, now = Date.now }) {
  const hits = new Map();
  return async (request) => {
    const ip = (trustProxy && request.headers.get('x-forwarded-for')?.split(',')[0].trim()) || 'direct';
    const t = now(), rec = hits.get(ip);
    if (!rec || t - rec.start > 60000) { hits.set(ip, { start: t, n: 1 }); if (hits.size > 5000) for (const [k, v] of hits) if (t - v.start > 60000) hits.delete(k); return true; }
    return ++rec.n <= perMinute;
  };
}

// Tre pool con privilegi minimi: l'API non usa mai il ruolo di manutenzione.
export const ROLES = { api: 'fantasy_api', draft: 'fantasy_draft_worker', maint: 'service_role' };
async function makePools(c, env) {
  const { default: pg } = await import('pg');
  const mk = (role, max) => new pg.Pool({ connectionString: c.databaseUrl, max, options: `-c role=${role}` });
  return { api: mk(ROLES.api, Number(env.DB_POOL_MAX ?? 10)), draft: mk(ROLES.draft, 1), maint: mk(ROLES.maint, 1) };
}

export async function start(env = process.env, { pools: injected, log = console.log, fetchImpl = fetch } = {}) {
  const c = readConfig(env);
  // Validate the provider before opening database connections or starting workers.
  const publicAuthProvider = c.publicAuthEnabled ? createPublicAuthProvider({
    url: c.supabaseUrl, publishableKey: c.supabaseKey, fetcher: fetchImpl,
  }) : undefined;
  const allowLogin = loginLimiter({ perMinute: c.loginPerMinute, trustProxy: c.trustProxy });
  const pools = injected ?? await makePools(c, env);
  const query = (sql, args) => pools.api.query(sql, args);
  // Turbo: partite salvate in SQLite (volume persistente) + ammissione per account nel database.
  let turbo = {};
  const stops = [];
  if (c.turboEnabled) {
    const [{ MatchStore }, { MatchService }, { createWorker }, { ScheduledMatchService }, { PublicMatchmakingService }, { MatchmakingQueue }] = await Promise.all([import('../turbo/store.mjs'), import('../turbo/service.mjs'), import('../turbo/worker.mjs'), import('../turbo/scheduled-match.mjs'), import('../turbo/public-matchmaking.mjs'), import('../turbo/matchmaking-queue.mjs')]);
    const store = new MatchStore(c.turboDatabase);
    const adm = createTurboAdmissionAdapter({ query });
    const reg = createScheduledMatchAdapters({ registryQuery: (sql, args) => pools.maint.query(sql, args), profileQuery: query });
    const scheduled = new ScheduledMatchService(store, { loadFixture: reg.loadFixture, eligibleOpponent: reg.eligibleOpponent, listFixtures: reg.listFixtures, listOpponents: reg.listOpponents, clock: Date.now });
    const matchmaking = new PublicMatchmakingService({ queue: new MatchmakingQueue(store.db, { clock: Date.now }), scheduled, eligiblePublicOpponent: reg.eligiblePublicOpponent });
    turbo = { turboEnabled: true, turboService: new MatchService(store), turboAdmit: adm.admit, turboHasAdmission: adm.hasAdmission, scheduledMatches: scheduled, matchmaking };
    const w = createWorker(store, { clock: Date.now, onError: (e, id) => log('turbo worker', id, e.message) });
    w.start(); stops.push(async () => { w.stop(); store.close(); });
  }
  const app = createFantasyApplication({
    ...turbo,
    origin: c.origin, root: c.root, query,
    verifyIdentity: supabaseIdentity({ ...c, fetchImpl }),
    publicAuthEnabled: c.publicAuthEnabled,
    publicAuthSiteKey: c.publicAuthSiteKey,
    publicAuthProvider,
    allowPublicAuth: allowLogin,
    resolveTeam: async (userId) => (await query('select id from fantasy.teams where owner_id=$1 order by id limit 1', [userId])).rows[0]?.id ?? null,
    sessionSecret: c.secret, ttlSeconds: c.sessionTtl,
    allowLogin,
    academyEnabled: c.academyEnabled, academyAccountEnabled: c.academyAccountEnabled,
  });
  // /healthz: risponde 200 solo se il database risponde.
  const inner = app.server.listeners('request')[0];
  app.server.removeAllListeners('request');
  app.server.on('request', async (req, res) => {
    if (req.url === '/healthz') {
      try { await query('select 1'); res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end('{"ok":true}'); }
      catch { res.writeHead(503, { 'cache-control': 'no-store' }); res.end('{"ok":false}'); }
      return;
    }
    return inner(req, res);
  });
  if (c.draftWorker) {
    const s = createDraftScheduler({ tick: createDraftWorker({ query: (sql, args) => pools.draft.query(sql, args), report: (e) => log('draft', JSON.stringify(e)) }), intervalMs: 1000, report: (e) => log('draft', JSON.stringify(e)) });
    s.start(); stops.push(() => s.stop());
  }
  const m = createMaintenanceScheduler({ run: createQuotaMaintenance({ query: (sql, args) => pools.maint.query(sql, args) }), onResult: (r) => log('maintenance', JSON.stringify(r)), onError: (e) => log('maintenance error', e.message), intervalMs: 3600000 });
  m.start(); stops.push(() => m.stop());
  await new Promise((ok, ko) => { app.server.once('error', ko); app.server.listen(c.port, c.host, ok); });
  log(`Servizio di gioco in ascolto su ${c.host}:${app.server.address().port} (origine pubblica ${c.origin})`);
  return {
    app, port: app.server.address().port,
    async close() { for (const s of stops) await s(); await new Promise((r) => app.server.close(r)); if (!injected) await Promise.all(Object.values(pools).map((p) => p.end())); },
  };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  try {
    const svc = await start();
    const down = () => svc.close().then(() => process.exit(0), () => process.exit(1));
    process.once('SIGINT', down); process.once('SIGTERM', down);
  } catch (e) { console.error('Avvio non riuscito:', e.message); process.exit(1); }
}
