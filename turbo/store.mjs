import {DatabaseSync} from 'node:sqlite';
import {restoreSnapshot,appendSnapshot} from './snapshot.mjs';
export class MatchStore{
 constructor(path){this.db=new DatabaseSync(path);this.db.exec('PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; CREATE TABLE IF NOT EXISTS matches(id TEXT PRIMARY KEY, revision INTEGER NOT NULL, snapshot TEXT NOT NULL); CREATE INDEX IF NOT EXISTS matches_start_idx ON matches(json_extract(snapshot,\'$.baseline.matchClock.start\'))');}
 create(id,snapshot){restoreSnapshot(snapshot);this.db.prepare('INSERT INTO matches VALUES(?,?,?)').run(id,snapshot.revision,JSON.stringify(snapshot));}
 load(id){const row=this.db.prepare('SELECT revision,snapshot FROM matches WHERE id=?').get(id);if(!row)throw Error('MATCH_NOT_FOUND');const s=JSON.parse(row.snapshot);if(s.revision!==row.revision)throw Error('REVISION_INTEGRITY');restoreSnapshot(s);return s;}
 append(id,revision,entry){this.db.exec('BEGIN IMMEDIATE');try{const old=this.load(id),next=appendSnapshot(old,revision,entry);if(next!==old){const r=this.db.prepare('UPDATE matches SET revision=?,snapshot=? WHERE id=? AND revision=?').run(next.revision,JSON.stringify(next),id,revision);if(r.changes!==1)throw Error('REVISION_CONFLICT');}this.db.exec('COMMIT');return next;}catch(e){this.db.exec('ROLLBACK');throw e;}}
 close(){this.db.close();}
}
