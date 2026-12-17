import {DatabaseSync} from 'node:sqlite';
import {grantReward,openReward} from './rewards.mjs';
import {randomInt} from 'node:crypto';
import {newCollection,changeCollection,collectionView} from './collection.mjs';
export class CollectionStore{
 constructor(path){this.db=new DatabaseSync(path);this.db.exec('PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; CREATE TABLE IF NOT EXISTS turbo_collections(user_id TEXT PRIMARY KEY,revision INTEGER NOT NULL,state TEXT NOT NULL)');}
 load(userId){const row=this.db.prepare('SELECT revision,state FROM turbo_collections WHERE user_id=?').get(userId);return row?{revision:row.revision,state:JSON.parse(row.state)}:{revision:0,state:newCollection(userId)};}
 view(userId){const row=this.load(userId);return {revision:row.revision,...collectionView(row.state)};}
 change(userId,revision,command){this.db.exec('BEGIN IMMEDIATE');try{const old=this.load(userId);if(old.revision!==revision)throw Error('REVISION_CONFLICT');const next=command.type==='open'?openReward(old.state,command.rewardId):changeCollection(old.state,command);if(next!==old.state)this.db.prepare('INSERT INTO turbo_collections VALUES(?,?,?) ON CONFLICT(user_id) DO UPDATE SET revision=excluded.revision,state=excluded.state').run(userId,revision+1,JSON.stringify(next));this.db.exec('COMMIT');return this.view(userId)}catch(e){this.db.exec('ROLLBACK');throw e;}}
 grant(userId,{matchId,tier,random=randomInt(0,2**32)/2**32}){this.db.exec('BEGIN IMMEDIATE');try{const old=this.load(userId),next=grantReward(old.state,{matchId,userId,tier,random});if(next!==old.state)this.db.prepare('INSERT INTO turbo_collections VALUES(?,?,?) ON CONFLICT(user_id) DO UPDATE SET revision=excluded.revision,state=excluded.state').run(userId,old.revision+1,JSON.stringify(next));this.db.exec('COMMIT');return this.view(userId)}catch(e){this.db.exec('ROLLBACK');throw e;}}
 close(){this.db.close()}
}
