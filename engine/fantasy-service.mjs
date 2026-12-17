import {createHttpHandler} from './http-handler.mjs';
import {createGateway} from './api-gateway.mjs';
import {createAuthVerifier} from './auth-verifier.mjs';
import {createIdempotentCommands} from './idempotent-commands.mjs';
export function createFantasyService({auth,db}){
 return createHttpHandler(createGateway({verifyToken:createAuthVerifier(auth),commands:createIdempotentCommands(db),consumeQuota:async id=>{const r=await db.query('select fantasy_private.consume_command_quota($1::uuid) as allowed',[id]);return r.rows[0]?.allowed;}}));
}
