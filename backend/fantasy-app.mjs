import {createAcademyRoute,createAcademyExecutor} from './fantasy-academy.mjs';
import {createAuthHandler} from './fantasy-auth.mjs';
import {createFantasyServer} from './fantasy-http.mjs';
import {createFantasyHandler} from './fantasy-api.mjs';
import {createSessionStore} from './fantasy-session-store.mjs';
import {createSessionSecurity} from './fantasy-session.mjs';
import {createSessionContext} from './fantasy-session-context.mjs';
import {createPostgresExecutor} from './fantasy-postgres.mjs';
import {createReadExecutor} from './fantasy-read.mjs';
import {createTurboBridge} from './treputium-turbo-bridge.mjs';
import {createPublicAuthRoute} from './treputium-public-auth.mjs';
import {createVerifiedPublicIdentity} from './treputium-public-identity.mjs';

export function createFantasyApplication({origin,root,query,verifyIdentity,sessionSecret,resolveTeam,ttlSeconds=3600,limit=60,allowLogin=async()=>false,academyEnabled=false,academyAccountEnabled=false,academyRankingEnabled=false,academyBadgesEnabled=false,turboEnabled=false,turboService,turboAdmit,turboHasAdmission,scheduledMatches,matchmaking,publicAuthEnabled=false,publicAuthProvider,allowPublicAuth,publicAuthSiteKey}){
 if(typeof query!=='function'||typeof verifyIdentity!=='function'||typeof resolveTeam!=='function')throw Error('Missing application adapters');
 if(publicAuthEnabled&&(typeof publicAuthSiteKey!=='string'||!/^[A-Za-z0-9_-]{1,100}$/.test(publicAuthSiteKey)))throw Error('CAPTCHA_CONFIGURATION_REQUIRED');
 const identity=publicAuthEnabled?createVerifiedPublicIdentity({getUser:publicAuthProvider?.getUser,query}):verifyIdentity;
 const store=createSessionStore({query,verifyIdentity:identity,ttlSeconds,limit});
 const security=createSessionSecurity({lookupSession:store.lookupSession});
 const sessionContext=createSessionContext({secret:sessionSecret,verifyCsrf:security.verifyCsrf});
 const execute=createPostgresExecutor({query,resolveTeam,resolveRound:()=>{throw Error('Implicit round resolution forbidden')}});
 const read=createReadExecutor({query,resolveTeam});
 const api=createFantasyHandler({origin,...security,rateLimit:store.rateLimit,execute,read,sessionContext});
 const academy=createAcademyRoute({origin,enabled:academyEnabled,...security,rateLimit:store.rateLimit,sessionContext,execute:createAcademyExecutor({query}),handle:api});
 const account=createAcademyRoute({origin,enabled:academyAccountEnabled,rankingEnabled:academyRankingEnabled,badgesEnabled:academyBadgesEnabled,version:'v3',...security,rateLimit:store.rateLimit,sessionContext,execute:createAcademyExecutor({query,version:'v3'}),handle:academy});
 const turbo=createTurboBridge({origin,enabled:turboEnabled,...security,rateLimit:store.rateLimit,sessionContext,service:turboService,admit:turboAdmit,hasAdmission:turboHasAdmission,scheduledMatches,matchmaking,handle:account});
 const handle=createAuthHandler({origin,store,security,allowLogin,handle:turbo});
 const publicHandle=createPublicAuthRoute({origin,enabled:publicAuthEnabled,provider:publicAuthProvider,allowAttempt:allowPublicAuth,security,store,handle});
 const server=createFantasyServer({
  origin,root,handle:publicHandle,publicAuthSiteKey:publicAuthEnabled?publicAuthSiteKey:undefined,
  features:{
   turbo:turboEnabled,academy:academyAccountEnabled,
   ranking:academyAccountEnabled && academyRankingEnabled,
   badges:academyAccountEnabled && academyBadgesEnabled
  }
 });
 return Object.freeze({server,handle:publicHandle,store,security});
}
