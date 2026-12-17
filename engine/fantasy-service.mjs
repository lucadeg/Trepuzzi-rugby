import {createHttpHandler} from './http-handler.mjs';
import {createGateway} from './api-gateway.mjs';
import {createAuthVerifier} from './auth-verifier.mjs';
import {createIdempotentCommands} from './idempotent-commands.mjs';
export function createFantasyService({auth,db}){
 return createHttpHandler(createGateway({verifyToken:createAuthVerifier(auth),commands:createIdempotentCommands(db)}));
}
