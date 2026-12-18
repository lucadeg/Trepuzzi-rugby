// Applica gli SQL del servizio di gioco, in ordine, una sola volta ciascuno.
// Uso:  DATABASE_URL=postgres://... node backend/migrate.mjs [--dry-run] [--bootstrap]
//  --bootstrap  crea ruoli anon/authenticated/service_role e lo schema auth minimo
//               (SOLO per un Postgres che non e' Supabase: su Supabase esistono gia').
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { resolve, dirname } from 'node:path';

const dir = dirname(fileURLToPath(import.meta.url));
export async function loadPlan() {
  const { files } = JSON.parse(await readFile(resolve(dir, 'migrations.json'), 'utf8'));
  const out = [];
  for (const name of files) {
    const sql = await readFile(resolve(dir, name), 'utf8');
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
  if (bootstrap && !dryRun) await client.query(BOOTSTRAP);
  await client.query('create table if not exists public.game_migrations(name text primary key, sha256 text not null, applied_at timestamptz not null default now())');
  const done = new Map((await client.query('select name, sha256 from public.game_migrations')).rows.map((r) => [r.name, r.sha256]));
  let applied = 0;
  for (const m of plan) {
    if (done.has(m.name)) {
      if (done.get(m.name) !== m.sha256) log(`ATTENZIONE ${m.name}: il file e' cambiato dopo l'applicazione (non riapplicato)`);
      continue;
    }
    if (dryRun) { log('da applicare  ' + m.name); applied++; continue; }
    try {
      await client.query(m.sql); // il file contiene gia' begin/commit
      await client.query('insert into public.game_migrations(name,sha256) values($1,$2)', [m.name, m.sha256]);
    } catch (e) {
      try { await client.query('rollback'); } catch { /* nessuna transazione aperta */ }
      throw new Error(`${m.name}: ${e.message}`);
    }
    log('applicato      ' + m.name);
    applied++;
  }
  log(applied ? `${applied} migrazioni ${dryRun ? 'da applicare' : 'applicate'}` : 'database gia\' aggiornato');
  return applied;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  if (!process.env.DATABASE_URL) { console.error('DATABASE_URL mancante'); process.exit(2); }
  const { default: pg } = await import('pg');
  const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  try { await migrate(client, { dryRun: process.argv.includes('--dry-run'), bootstrap: process.argv.includes('--bootstrap') }); }
  catch (e) { console.error('ERRORE', e.message); process.exitCode = 1; }
  finally { await client.end(); }
}
