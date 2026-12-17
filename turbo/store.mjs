import {DatabaseSync} from 'node:sqlite';
import {restoreSnapshot,appendSnapshot} from './snapshot.mjs';
import {nextDue} from './due.mjs';
export class MatchStore{
 constructor(path){this.db=new DatabaseSync(path);try{this.db.exec('PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; CREATE TABLE IF NOT EXISTS matches(id TEXT PRIMARY KEY, revision INTEGER NOT NULL, snapshot TEXT NOT NULL); BEGIN IMMEDIATE');if(!this.db.prepare('PRAGMA table_info(matches)').all().some(c=>c.name==='next_due_at')){this.db.exec('ALTER TABLE matches ADD COLUMN next_due_at INTEGER');for(const row of this.db.prepare('SELECT id,snapshot FROM matches').all())this.db.prepare('UPDATE matches SET next_due_at=? WHERE id=?').run(nextDue(restoreSnapshot(JSON.parse(row.snapshot))),row.id);}this.db.exec('DROP INDEX IF EXISTS matches_due_idx; CREATE INDEX IF NOT EXISTS matches_due_order_idx ON matches(next_due_at,id); COMMIT');}catch(e){this.db.close();throw e;}}
 create(id,snapshot){const due=nextDue(restoreSnapshot(snapshot));this.db.prepare('INSERT INTO matches(id,revision,snapshot,next_due_at) VALUES(?,?,?,?)').run(id,snapshot.revision,JSON.stringify(snapshot),due);}
 due(now){return this.db.prepare('SELECT id FROM matches WHERE next_due_at<=? ORDER BY next_due_at,id').all(now);}
 load(id){const row=this.db.prepare('SELECT revision,snapshot FROM matches WHERE id=?').get(id);if(!row)throw Error('MATCH_NOT_FOUND');const s=JSON.parse(row.snapshot);if(s.revision!==row.revision)throw Error('REVISION_INTEGRITY');restoreSnapshot(s);return s;}
 append(id,revision,entry){this.db.exec('BEGIN IMMEDIATE');try{const old=this.load(id),next=appendSnapshot(old,revision,entry);if(next!==old){const r=this.db.prepare('UPDATE matches SET revision=?,snapshot=?,next_due_at=? WHERE id=? AND revision=?').run(next.revision,JSON.stringify(next),nextDue(restoreSnapshot(next)),id,revision);if(r.changes!==1)throw Error('REVISION_CONFLICT');}this.db.exec('COMMIT');return next;}catch(e){this.db.exec('ROLLBACK');throw e;}}
 close(){this.db.close();}
}
