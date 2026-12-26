import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { gameDatabase } from '../tests/game-database.mjs';
import { loadPlan } from './migrate.mjs';

test('the CLI reports missing configuration instead of silently exiting on Windows', () => {
  const file = fileURLToPath(new URL('./migrate.mjs', import.meta.url));
  const result = spawnSync(process.execPath, [file, '--dry-run'], {
    env: { ...process.env, DATABASE_URL: '' }, encoding: 'utf8',
  });
  assert.equal(result.status, 2);
  assert.match(result.stderr, /DATABASE_URL/);
  const typo = spawnSync(process.execPath, [file, '--dryrun'], {
    env: { ...process.env, DATABASE_URL: '' }, encoding: 'utf8',
  });
  assert.equal(typo.status, 2);
  assert.match(typo.stderr, /Usage/);
});

test('a dry run works in a read-only transaction before and after the full migration plan', async t => {
  const database = await gameDatabase();
  t.after(() => database.close());
  const { db, migrate } = database;
  const plan = await loadPlan();
  await db.exec('begin read only');
  assert.equal(await migrate({ dryRun: true, bootstrap: true }), plan.length);
  const { rows } = await db.query("select to_regclass('public.game_migrations') as history, to_regclass('auth.users') as users");
  assert.deepEqual(rows[0], { history: null, users: null });
  await db.exec('commit');
  await db.exec('begin; create table public.categories (id int)');
  await assert.rejects(migrate({ dryRun: true }), /Existing club schema/);
  await assert.rejects(migrate({ bootstrap: true }), /Existing club schema/);
  await db.exec('rollback');
  await db.exec('begin; create schema auth');
  await assert.rejects(migrate({ bootstrap: true }), /Bootstrap refused/);
  assert.equal((await db.query("select to_regclass('auth.users') as users")).rows[0].users, null);
  await db.exec('rollback');
  // A failure to persist the receipt must also roll back the schema change.
  await db.exec(`create table public.game_migrations (
    name text primary key, sha256 text not null constraint rejected_receipt check (false)
  )`);
  await assert.rejects(migrate({ bootstrap: true }), /rejected_receipt/);
  assert.equal((await db.query("select to_regclass('public.categories') as categories")).rows[0].categories, null);
  await db.exec('alter table public.game_migrations drop constraint rejected_receipt');
  assert.equal(await migrate({ bootstrap: true }), plan.length);
  assert.equal(await migrate(), 0);
  for (const role of ['anon', 'authenticated', 'fantasy_api']) {
    const { rows: [grants] } = await db.query(`select
      has_function_privilege($1, 'treputium.admit_match(uuid,text,text)', 'EXECUTE') as admit,
      has_function_privilege($1, 'treputium.has_admission(uuid,text,text)', 'EXECUTE') as check_admission,
      has_table_privilege($1, 'treputium.monthly_usage', 'SELECT') as usage,
      has_table_privilege($1, 'treputium.match_admissions', 'INSERT') as write`, [role]);
    const game = role === 'fantasy_api';
    assert.deepEqual(grants, { admit: game, check_admission: game, usage: false, write: false });
  }
  await db.exec('begin read only');
  assert.equal(await migrate({ dryRun: true }), 0);
  await db.exec('commit');
  await db.query("update public.game_migrations set sha256 = 'drift' where name = $1", [plan[1].name]);
  await db.query('delete from public.game_migrations where name = $1', [plan[0].name]);
  await assert.rejects(migrate({ dryRun: true }), /checksum mismatch/i);
  await assert.rejects(migrate(), /checksum mismatch/i);
  assert.equal((await db.query('select count(*)::int as n from public.game_migrations')).rows[0].n, plan.length - 1);
});
