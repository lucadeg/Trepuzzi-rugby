// Richiede un Postgres vuoto: TEST_DATABASE_ADMIN_URL=postgres://postgres@host:port/postgres
// Crea un database temporaneo, applica le migrazioni, avvia il servizio vero e prova login,
// API autenticate, persistenza della sessione dopo il riavvio e logout.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { randomBytes } from 'node:crypto';
import pg from 'pg';
import { tmpdir } from 'node:os';
import { rmSync } from 'node:fs';
import { migrate } from './migrate.mjs';
import { start } from './server.mjs';

const admin = process.env.TEST_DATABASE_ADMIN_URL;
test('servizio di gioco con Postgres reale', { skip: !admin && 'TEST_DATABASE_ADMIN_URL non impostata' }, async () => {
  const name = 'gt_' + randomBytes(4).toString('hex');
  const loginRole = name + '_app';
  let createdLogin = false;
  const a = new pg.Client({ connectionString: admin }); await a.connect(); await a.query('create database ' + name);
  const url = new URL(admin); url.pathname = '/' + name;
  const pool = new pg.Pool({ connectionString: url.href }); pool.on('error', () => {}); // ruolo amministratore: solo migrazioni e verifiche
  const uid = '22222222-2222-4222-8222-222222222222';
  // finto Supabase Auth
  const auth = createServer((req, res) => { const ok = req.headers.authorization === 'Bearer ' + 'T'.repeat(40) && req.headers.apikey === 'pubkey'; res.writeHead(ok ? 200 : 401, { 'content-type': 'application/json' }); res.end(JSON.stringify(ok ? { id: uid, email_confirmed_at: '2026-01-01' } : {})); });
  await new Promise((r) => auth.listen(0, '127.0.0.1', r));
  let svc;
  try {
    const c = await pool.connect();
    try {
      assert.ok(await migrate(c, { bootstrap: true, log: () => {} }) > 50);
      assert.equal(await migrate(c, { log: () => {} }), 0);
      await c.query('insert into auth.users(id,email,email_confirmed_at) values($1,$2,now())', [uid, 'a@example.test']);
      // PostgreSQL roles are cluster-wide. Only touch this run's generated login.
      await c.query('create role ' + loginRole + ' login noinherit');
      createdLogin = true;
      await c.query('grant fantasy_api, fantasy_draft_worker, service_role to ' + loginRole);
    } finally { c.release(); }
    const env = { PUBLIC_ORIGIN: 'http://127.0.0.1:0', DATABASE_URL: url.href, SUPABASE_URL: 'http://127.0.0.1:' + auth.address().port, SUPABASE_PUBLISHABLE_KEY: 'pubkey', SESSION_SECRET: randomBytes(48).toString('base64'), PORT: '0', DRAFT_WORKER: 'on', TURBO_ENABLED: 'on', TURBO_DATABASE: tmpdir() + '/turbo-' + name + '.db' };
    const appUrl = new URL(url.href); appUrl.username = loginRole; appUrl.password = ''; env.DATABASE_URL = appUrl.href;
    // porta nota in anticipo per costruire l'origine
    const probe = createServer(); await new Promise((r) => probe.listen(0, '127.0.0.1', r)); const port = probe.address().port; await new Promise((r) => probe.close(r));
    env.PORT = String(port); env.PUBLIC_ORIGIN = 'http://127.0.0.1:' + port;
    svc = await start(env, { log: () => {} });
    const o = env.PUBLIC_ORIGIN, post = (p, body, h = {}) => fetch(o + p, { method: 'POST', headers: { 'content-type': 'application/json', origin: o, ...h }, body: JSON.stringify(body) });
    assert.equal((await fetch(o + '/healthz')).status, 200);
    assert.equal((await fetch(o + '/api/fantasy/teams')).status, 401, 'senza sessione');
    assert.equal((await post('/api/fantasy/auth/login', { proof: 'X'.repeat(40) })).status, 401, 'token non valido');
    const login = await post('/api/fantasy/auth/login', { proof: 'T'.repeat(40) });
    assert.equal(login.status, 200);
    const cookies = login.headers.getSetCookie().map((x) => x.split(';')[0]).join('; ');
    assert.match(cookies, /__Host-fantasy=/);
    assert.equal((await pool.query('select count(*)::int n from fantasy.sessions where user_id=$1', [uid])).rows[0].n, 1, 'sessione salvata in database');
    const teams = await fetch(o + '/api/fantasy/teams', { headers: { cookie: cookies } });
    assert.equal(teams.status, 200);
    const opts = await fetch(o + '/api/fantasy/turbo/options', { headers: { cookie: cookies } });
    assert.equal(opts.status, 200, 'Turbo attivo e raggiungibile');
    assert.deepEqual(await opts.json(), { fixtures: [], opponents: [] });
    // riavvio del servizio: la sessione vive nel database
    await svc.close();
    svc = await start(env, { log: () => {} });
    const again = async (url, init) => { try { return await fetch(url, init); } catch { return fetch(url, init); } }; // connessione keep-alive del vecchio processo
    assert.equal((await again(o + '/api/fantasy/teams', { headers: { cookie: cookies } })).status, 200, 'sessione valida dopo il riavvio');
    const csrf = /__Host-fantasy-csrf=([^;]+)/.exec(cookies)?.[1];
    const out = await post('/api/fantasy/auth/logout', {}, { cookie: cookies, 'x-csrf-token': csrf });
    assert.equal(out.status, 200);
    assert.equal((await fetch(o + '/api/fantasy/teams', { headers: { cookie: cookies } })).status, 401, 'sessione revocata');
    await svc.close(); svc = null;
  } finally {
    if (svc) await svc.close().catch(() => {});
    await pool.end().catch(() => {}); for (const x of ['', '-wal', '-shm']) rmSync(tmpdir() + '/turbo-' + name + '.db' + x, { force: true }); await new Promise((r) => auth.close(r));
    try {
      await a.query('drop database ' + name + ' with (force)');
      if (createdLogin) await a.query('drop role ' + loginRole);
    } finally { await a.end(); }
  }
});
