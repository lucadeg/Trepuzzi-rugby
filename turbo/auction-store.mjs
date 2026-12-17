import {DatabaseSync} from 'node:sqlite';
import {createTournament,joinTournament,beginAuction,bid,settle} from './tournament.mjs';
export class AuctionStore{
 constructor(path){this.db=new DatabaseSync(path);this.db.exec('PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; CREATE TABLE IF NOT EXISTS turbo_tournaments(id TEXT PRIMARY KEY,revision INTEGER NOT NULL,state TEXT NOT NULL,due INTEGER); CREATE INDEX IF NOT EXISTS turbo_auction_due ON turbo_tournaments(due,id)');}
 create(id,owner){const state=createTournament(id,owner);this.db.prepare('INSERT INTO turbo_tournaments VALUES(?,?,?,?)').run(id,0,JSON.stringify(state),null);return {revision:0,state};}
 load(id){const row=this.db.prepare('SELECT revision,state FROM turbo_tournaments WHERE id=?').get(id);if(!row)throw Error('TOURNAMENT_NOT_FOUND');return {revision:row.revision,state:JSON.parse(row.state)};}
 due(now){return this.db.prepare('SELECT id FROM turbo_tournaments WHERE due<=? ORDER BY due,id').all(now);}
 change(id,revision,transition){this.db.exec('BEGIN IMMEDIATE');try{const old=this.load(id);if(old.revision!==revision)throw Error('REVISION_CONFLICT');const state=transition(old.state);const result=this.db.prepare('UPDATE turbo_tournaments SET revision=?,state=?,due=? WHERE id=? AND revision=?').run(revision+1,JSON.stringify(state),state.auction?.closesAt??null,id,revision);if(result.changes!==1)throw Error('REVISION_CONFLICT');this.db.exec('COMMIT');return {revision:revision+1,state};}catch(e){this.db.exec('ROLLBACK');throw e;}}
 join(id,revision,actor){return this.change(id,revision,s=>joinTournament(s,actor));}
 start(id,revision,actor,players,now){return this.change(id,revision,s=>beginAuction(s,actor,players,now));}
 bid(id,revision,actor,amount,now){return this.change(id,revision,s=>bid(s,actor,amount,now));}
 settle(id,revision,player,now){return this.change(id,revision,s=>settle(s,now,player));}
 close(){this.db.close();}
}
