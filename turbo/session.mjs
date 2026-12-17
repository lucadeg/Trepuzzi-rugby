import {DatabaseSync} from 'node:sqlite';
import {randomBytes,createHash} from 'node:crypto';
const hash=t=>createHash('sha256').update(t).digest('hex');
export class SessionStore{
 constructor(path,{clock=Date.now}={}){this.clock=clock;this.db=new DatabaseSync(path);this.db.exec('PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS turbo_sessions(token_hash TEXT PRIMARY KEY, actor TEXT NOT NULL, expires INTEGER NOT NULL)');}
 issue(actor,ttl=3600000){if(typeof actor!=='string'||!actor||!Number.isSafeInteger(ttl)||ttl<=0||ttl>86400000)throw Error('INVALID_SESSION');const token=randomBytes(32).toString('hex');this.db.prepare('INSERT INTO turbo_sessions VALUES(?,?,?)').run(hash(token),actor,this.clock()+ttl);return token;}
 authenticate(req){const m=/^Bearer ([a-f0-9]{64})$/.exec(req.headers.authorization??'');if(!m)return null;const row=this.db.prepare('SELECT actor,expires FROM turbo_sessions WHERE token_hash=?').get(hash(m[1]));return row&&row.expires>this.clock()?row.actor:null;}
 revoke(token){return this.db.prepare('DELETE FROM turbo_sessions WHERE token_hash=?').run(hash(token)).changes===1;}
 close(){this.db.close();}
}
