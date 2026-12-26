// Test-only adapter. No external API requests, credentials or production data.
import { randomBytes, randomUUID } from 'node:crypto';
import { createServer } from 'node:net';
import { once } from 'node:events';
import { readFile, mkdtemp, rm, rmdir } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { start } from '../backend/server.mjs';
import { gameDatabase } from './game-database.mjs';

const randomValue = () => randomBytes(32).toString('base64url');

async function loopbackPort() {
  const probe = createServer().listen(0, '127.0.0.1');
  await once(probe, 'listening');
  const { port } = probe.address();
  await new Promise(resolve => probe.close(resolve));
  return port;
}

export async function accountFixture({ enabled = true, attempts = 10, academy = false, turbo = false } = {}) {
  const port = await loopbackPort();
  const origin = 'http://127.0.0.1:' + port;
  const database = await gameDatabase();
  const { db } = database;
  const championship = randomUUID();
  const captchaToken = randomValue();
  const members = ['first', 'second', 'pending'].map((name, i) => ({
    id: randomUUID(), email: name + '@example.test', password: randomValue(), proof: randomValue(),
    confirmed: i < 2,
  }));
  const env = {
    PUBLIC_ORIGIN: origin, PORT: String(port), HOST: '127.0.0.1', DRAFT_WORKER: 'off',
    DATABASE_URL: 'postgres://localhost/unused', SESSION_SECRET: randomBytes(48).toString('base64'),
    PUBLIC_AUTH_ENABLED: enabled ? 'on' : 'off', TURNSTILE_SITE_KEY: 'test-site',
    SUPABASE_URL: 'https://identity.example.test', SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_' + randomValue(),
    LOGIN_PER_MINUTE: String(attempts),
  };
  const calls = [];
  async function identity(url, options) {
    const target = new URL(url);
    if (target.origin !== env.SUPABASE_URL || options.headers.apikey !== env.SUPABASE_PUBLISHABLE_KEY) {
      throw new Error('Unexpected identity destination');
    }
    const path = target.pathname + target.search;
    calls.push(path);
    if (path === '/auth/v1/user' && options.method === 'GET') {
      const member = members.find(m => options.headers.Authorization === 'Bearer ' + m.proof);
      if (!member) return new Response(null, { status: 401 });
      return Response.json({
        id: member.id, email: member.email, is_anonymous: false,
        email_confirmed_at: member.confirmed ? '2026-01-01T00:00:00Z' : null,
      });
    }
    const body = JSON.parse(options.body);
    if (options.method !== 'POST' || body.gotrue_meta_security?.captcha_token !== captchaToken) {
      return new Response(null, { status: 400 });
    }
    if (path === '/auth/v1/signup') return Response.json({ identities: [] });
    if (path !== '/auth/v1/token?grant_type=password') throw new Error('Unexpected identity request');
    const member = members.find(m => m.email === body.email && m.password === body.password);
    return member ? Response.json({ access_token: member.proof }) : new Response(null, { status: 400 });
  }
  const registry = {
    query: (sql, args) => db.transaction(async tx => {
      await tx.exec('set local role service_role');
      return tx.query(sql, args);
    }),
  };
  const launch = () => start(env, { pools: { api: db, maint: registry }, fetchImpl: identity, log: () => {} });
  let service, turboPath;
  const cleanup = async () => {
    await database.close();
    if (turboPath) {
      for (const suffix of ['', '-wal', '-shm', '-journal']) {
        await rm(join(turboPath, 'games.db' + suffix), { force: true });
      }
      await rmdir(turboPath);
    }
  };
  try {
    await database.migrate({ bootstrap: true });
    for (const member of members) {
      await db.query('insert into auth.users(id,email,email_confirmed_at) values ($1,$2,$3)',
        [member.id, member.email, member.confirmed ? new Date() : null]);
    }
    await db.query('insert into fantasy.championships(id,name,season,source_url) values ($1,$2,$3,$4)',
      [championship, 'Test Championship', '2026', 'https://example.test/']);
    if (academy) {
      const { accountSeed, ACCOUNT_VERSION } = await import('../fantasy/server/academy-seed-v3.mjs');
      for (const script of ['academy-service-v3.sql', 'academy-runtime-v3.sql']) {
        await db.exec(await readFile(new URL('../fantasy/server/' + script, import.meta.url), 'utf8'));
      }
      await db.exec(accountSeed());
      // Activate just one module, exclusively inside this in-memory test database.
      await db.query('update public.academy_modules set active = true where id = $1', [ACCOUNT_VERSION + '-l1']);
      env.ACADEMY_ACCOUNT_ENABLED = 'on';
    }
    if (turbo) {
      const { MatchStore } = await import('../turbo/store.mjs');
      const { createSnapshot } = await import('../turbo/snapshot.mjs');
      turboPath = await mkdtemp(join(tmpdir(), 'treputium-qa-'));
      env.TURBO_DATABASE = join(turboPath, 'games.db');
      env.TURBO_ENABLED = 'on';
      const store = new MatchStore(env.TURBO_DATABASE);
      const ownerId = members[0].id;
      try {
        store.create('training', createSnapshot({
          cards: { c: { id: 'c', ownerId, status: 'held', definitionId: 'action_turnover' } },
          targets: { x: { ownerId, kind: 'player', providerPlayerId: 'p', teamId: 't' }, t: { ownerId, kind: 'team' } },
          rosters: { [ownerId]: { active: ['x'] } }, effects: [], eventIds: [], ledger: [],
          matchClock: { start: Date.now() - 1000, end: Date.now() + 600000 },
        }));
      } finally { store.close(); }
    }
    await db.exec('set role fantasy_api');
    service = await launch();
    return {
      origin, championship, calls, captchaToken, members,
      async restart() {
        await service.close();
        service = await launch();
      },
      async close() {
        try { await service.close(); } finally { await cleanup(); }
      },
    };
  } catch (error) {
    await cleanup();
    throw error;
  }
}
