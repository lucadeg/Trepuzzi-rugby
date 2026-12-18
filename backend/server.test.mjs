import test from 'node:test';
import assert from 'node:assert/strict';
import { readConfig, supabaseIdentity, loginLimiter } from './server.mjs';
import { loadPlan } from './migrate.mjs';
import { readdir } from 'node:fs/promises';

const env = { PUBLIC_ORIGIN: 'https://gioca.example.it', DATABASE_URL: 'postgres://x', SUPABASE_URL: 'https://p.supabase.co/', SUPABASE_PUBLISHABLE_KEY: 'k', SESSION_SECRET: Buffer.alloc(48, 1).toString('base64') };

test('configurazione valida e valori di default', () => {
  const c = readConfig(env);
  assert.equal(c.port, 8080); assert.equal(c.host, '127.0.0.1'); assert.equal(c.supabaseUrl, 'https://p.supabase.co');
  assert.equal(c.academyEnabled, false); assert.equal(c.draftWorker, true);
});
test('configurazione rifiutata: variabile mancante, http, slash finale, segreto corto', () => {
  assert.throws(() => readConfig({ ...env, DATABASE_URL: '' }), /DATABASE_URL/);
  assert.throws(() => readConfig({ ...env, PUBLIC_ORIGIN: 'http://gioca.example.it' }), /https/);
  assert.throws(() => readConfig({ ...env, PUBLIC_ORIGIN: 'https://gioca.example.it/' }), /senza slash/);
  assert.throws(() => readConfig({ ...env, SESSION_SECRET: Buffer.alloc(8).toString('base64') }), /32 byte/);
});
test('identita Supabase: solo utenti confermati', async () => {
  const uid = '11111111-1111-4111-8111-111111111111';
  const mk = (status, body) => supabaseIdentity({ supabaseUrl: 'https://p', supabaseKey: 'k', fetchImpl: async (u, o) => { assert.equal(u, 'https://p/auth/v1/user'); assert.equal(o.headers.authorization, 'Bearer ' + 'a'.repeat(30)); return { ok: status === 200, json: async () => body }; } });
  assert.equal(await mk(200, { id: uid, email_confirmed_at: '2026-01-01' })('a'.repeat(30)), uid);
  assert.equal(await mk(200, { id: uid })('a'.repeat(30)), null);
  assert.equal(await mk(401, {})('a'.repeat(30)), null);
  assert.equal(await mk(200, { id: uid, email_confirmed_at: 'x' })('corto'), null);
});
test('limite di login per IP', async () => {
  let t = 0; const lim = loginLimiter({ perMinute: 2, trustProxy: true, now: () => t });
  const req = (ip) => ({ headers: new Headers({ 'x-forwarded-for': ip }) });
  assert.ok(await lim(req('1.1.1.1'))); assert.ok(await lim(req('1.1.1.1'))); assert.equal(await lim(req('1.1.1.1')), false);
  assert.ok(await lim(req('2.2.2.2'))); t = 61000; assert.ok(await lim(req('1.1.1.1')));
});
test('piano di migrazione: file esistenti, senza doppioni, ognuno con begin/commit', async () => {
  const plan = await loadPlan(); const names = plan.map((p) => p.name);
  assert.equal(new Set(names).size, names.length);
  for (const p of plan) assert.match(p.sql, /^\s*begin;/i, p.name);
  const all = (await readdir(new URL('.', import.meta.url))).filter((f) => /^fantasy_.*\.sql$/.test(f));
  const missing = all.filter((f) => !names.includes(f));
  assert.deepEqual(missing, [], 'file fantasy_*.sql non inclusi in migrations.json');
});
