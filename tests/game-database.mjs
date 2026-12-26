import { PGlite } from '@electric-sql/pglite';
import { migrate } from '../backend/migrate.mjs';

// Keep the full migration plan in an isolated database. PGlite uses exec for
// multi-statement SQL, while the application's parameterized queries use query.
export async function gameDatabase() {
  const db = new PGlite();
  await db.waitReady;
  const client = {
    query: (sql, args) => args || /^\s*select\b/i.test(sql) ? db.query(sql, args) : db.exec(sql),
  };
  return {
    db,
    migrate: options => migrate(client, { log: () => {}, ...options }),
    close: () => db.close(),
  };
}
