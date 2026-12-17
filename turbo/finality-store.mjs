import {DatabaseSync} from 'node:sqlite';
import {restoreSnapshot} from './snapshot.mjs';
export class FinalityStore{
 constructor(path){this.db=new DatabaseSync(path);this.db.exec('PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; CREATE TABLE IF NOT EXISTS turbo_finality(match_id TEXT PRIMARY KEY,revision INTEGER NOT NULL,digest TEXT NOT NULL,reviewer TEXT NOT NULL,approved_at INTEGER NOT NULL)');}
 // Internal trusted operator boundary; never expose this method directly to clients.
 approve({matchId,revision,stateDigest,reviewer,now=Date.now()}, {requireGrant=false}={}){
 if(typeof reviewer!=='string'||!reviewer.trim()||!Number.isSafeInteger(now))throw Error('INVALID_APPROVAL');
 this.db.exec('BEGIN IMMEDIATE');try{if(requireGrant===true&&!this.db.prepare('SELECT 1 FROM turbo_reviewer_grants WHERE actor=? AND match_id=? AND expires_at>?').get(reviewer,matchId,now))throw Error('FORBIDDEN');const row=this.db.prepare('SELECT revision,snapshot FROM matches WHERE id=?').get(matchId);if(!row||row.revision!==revision)throw Error('FINALITY_CONFLICT');const s=JSON.parse(row.snapshot),state=restoreSnapshot(s);if(s.stateDigest!==stateDigest)throw Error('FINALITY_CONFLICT');if(now<state.matchClock.end)throw Error('MATCH_NOT_ENDED');const old=this.db.prepare('SELECT * FROM turbo_finality WHERE match_id=?').get(matchId);if(old&&(old.revision!==revision||old.digest!==stateDigest))throw Error('APPROVAL_CONFLICT');if(!old)this.db.prepare('INSERT INTO turbo_finality VALUES(?,?,?,?,?)').run(matchId,revision,stateDigest,reviewer,now);this.db.exec('COMMIT');return this.get(matchId)}catch(e){this.db.exec('ROLLBACK');throw e;}}
 get(id){const r=this.db.prepare('SELECT match_id AS matchId,revision,digest AS stateDigest,reviewer,approved_at AS approvedAt FROM turbo_finality WHERE match_id=?').get(id);return r?{...r,final:true}:null;}
 pending(limit=100){if(!Number.isInteger(limit)||limit<1||limit>1000)throw Error('INVALID_LIMIT');return this.db.prepare('SELECT f.match_id AS matchId FROM turbo_finality f LEFT JOIN turbo_reward_settlements r ON r.match_id=f.match_id JOIN matches m ON m.id=f.match_id AND m.revision=f.revision WHERE r.match_id IS NULL ORDER BY f.approved_at,f.match_id LIMIT ?').all(limit).map(r=>this.get(r.matchId));}
 close(){this.db.close()}
}
