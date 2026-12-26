// Apply each game migration once. Use --bootstrap only on disposable plain
// PostgreSQL instances. Managed Supabase already owns its roles and auth schema.
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { resolve, dirname } from 'node:path';

const dir = dirname(fileURLToPath(import.meta.url));
export async function loadPlan() {
  const { files } = JSON.parse(await readFile(resolve(dir, 'migrations.json'), 'utf8'));
  const out = [];
  for (const name of files) {
    const sql = await readFile(resolve(dir, name), 'utf8');
    if (!/^\s*begin;/i.test(sql) || !/\bcommit;\s*$/i.test(sql) || sql.match(/\bcommit;/gi)?.length !== 1) {
      throw new Error(`Expected a single migration transaction in ${name}`);
    }
    out.push({ name, sql, sha256: createHash('sha256').update(sql).digest('hex') });
  }
  return out;
}

export const BOOTSTRAP = `
do $$ begin
 if not exists (select 1 from pg_roles where rolname='anon') then create role anon nologin; end if;
 if not exists (select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin; end if;
 if not exists (select 1 from pg_roles where rolname='service_role') then create role service_role nologin bypassrls; end if;
end $$;
create schema if not exists auth;
create table if not exists auth.users(id uuid primary key default gen_random_uuid(), email text, email_confirmed_at timestamptz);
create or replace function auth.uid() returns uuid language sql stable as $f$ select nullif(current_setting('request.uid',true),'')::uuid $f$;
grant usage on schema public, auth to anon, authenticated, service_role;`;

export async function migrate(client, { dryRun = false, bootstrap = false, log = console.log } = {}) {
  const plan = await loadPlan();
  const { rows: [schema] } = await client.query(
    "select to_regclass('public.game_migrations') as history, to_regclass('public.categories') as categories, to_regnamespace('auth') as auth"
  );
  const history = schema.history ? (await client.query('select name, sha256 from public.game_migrations')).rows : [];
  const done = new Map(history.map(r => [r.name, r.sha256]));
  for (const m of plan) {
    if (done.has(m.name) && done.get(m.name) !== m.sha256) {
      throw new Error(`Migration checksum mismatch in ${m.name}`);
    }
  }
  if (!done.has('club_core_rls.sql') && schema.categories) {
    throw new Error('Existing club schema without migration history. Reconcile before applying migrations.');
  }
  if (bootstrap && schema.auth && !schema.history) {
    throw new Error('Bootstrap refused for an existing auth schema.');
  }
  if (!dryRun) {
    if (bootstrap && !schema.auth) await client.query(BOOTSTRAP);
    if (!schema.history) await client.query('create table public.game_migrations(name text primary key, sha256 text not null, applied_at timestamptz not null default now())');
  }
  let applied = 0;
  for (const m of plan) {
    if (done.has(m.name)) continue;
    if (dryRun) { log('pending  ' + m.name); applied++; continue; }
    try {
      // Commit the SQL and its receipt together on the same connection.
      await client.query(m.sql.replace(/\bcommit;\s*$/i, ''));
      await client.query('insert into public.game_migrations(name,sha256) values($1,$2)', [m.name, m.sha256]);
      await client.query('commit');
    } catch (e) {
      try { await client.query('rollback'); } catch { /* Keep the original error. */ }
      throw new Error(`${m.name}: ${e.message}`);
    }
    log('applied  ' + m.name);
    applied++;
  }
  log(`${applied} migrations ${dryRun ? 'pending' : 'applied'}`);
  return applied;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  if (args.some(arg => !['--dry-run', '--bootstrap'].includes(arg))) {
    console.error('Usage: node backend/migrate.mjs [--dry-run] [--bootstrap]');
    process.exit(2);
  }
  if (!process.env.DATABASE_URL) { console.error('Missing DATABASE_URL'); process.exit(2); }
  const { default: pg } = await import('pg');
  let client;
  try {
    client = new pg.Client({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 10000 });
    await client.connect();
    await migrate(client, { dryRun: args.includes('--dry-run'), bootstrap: args.includes('--bootstrap') });
  } catch (e) {
    // Never echo connection strings, SQL parameters or raw database diagnostics.
    const file = /^([a-z0-9_]+\.sql):/.exec(e.message)?.[1];
    const code = /^[A-Z0-9_]{2,30}$/.test(e.code ?? '') ? e.code : 'FAILED';
    const reason = /^(Migration checksum mismatch in [a-z0-9_]+\.sql|Existing club schema without migration history\.|Bootstrap refused for an existing auth schema\.)/.exec(e.message)?.[1];
    console.error('Migration failed', reason ?? file ?? code);
    process.exitCode = 1;
  } finally { await client?.end(); }
}
