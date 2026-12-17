import {verifySourcePayload} from './source-integrity.mjs';
export class SourceArchive{
 constructor(db,{maxBytes=8*1024*1024}={}){if(!Number.isSafeInteger(maxBytes)||maxBytes<1)throw Error('INVALID_LIMIT');this.db=db;this.maxBytes=maxBytes;db.exec('CREATE TABLE IF NOT EXISTS sports_payloads(digest TEXT PRIMARY KEY NOT NULL,payload BLOB NOT NULL)');}
 put(payload,digest){if(!(payload instanceof Uint8Array)||payload.byteLength>this.maxBytes)throw Error('SOURCE_SIZE_INVALID');const bytes=verifySourcePayload(payload,digest);this.db.prepare('INSERT INTO sports_payloads VALUES(?,?) ON CONFLICT DO NOTHING').run(digest,bytes);this.get(digest);return digest;}
 get(digest){const row=this.db.prepare('SELECT payload FROM sports_payloads WHERE digest=?').get(digest);if(!row)throw Error('SOURCE_NOT_FOUND');return verifySourcePayload(row.payload,digest);}
}
