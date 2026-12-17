import {createHttpHandler} from './http-handler.mjs';
import {createGateway} from './api-gateway.mjs';
import {createAuthVerifier} from './auth-verifier.mjs';
import {createIdempotentCommands} from './idempotent-commands.mjs';
import {createDeadlineDatabase} from './transaction-deadlines.mjs';
export function createFantasyService({auth,db,pool,deadlines}){
 if(pool){if(db)throw new TypeError('AMBIGUOUS_DATABASE');db=createDeadlineDatabase(pool,deadlines);}
 if(typeof db?.query!=='function')throw new TypeError('DATABASE_REQUIRED');
 return createHttpHandler(createGateway({verifyToken:createAuthVerifier(auth),commands:createIdempotentCommands(db),consumeQuota:async (id,command)=>{const r=await db.query('select fantasy_private.consume_command_quota($1::uuid,$2::text) as allowed',[id,command]);return r.rows[0]?.allowed;}}));
}
