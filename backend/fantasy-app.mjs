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

export function createFantasyApplication({origin,root,query,verifyIdentity,sessionSecret,resolveTeam,ttlSeconds=3600,limit=60,allowLogin=async()=>false,academyEnabled=false,academyAccountEnabled=false,academyRankingEnabled=false,academyBadgesEnabled=false,turboEnabled=false,turboService,turboAdmit,turboHasAdmission}){
 if(typeof query!=='function'||typeof verifyIdentity!=='function'||typeof resolveTeam!=='function')throw Error('Missing application adapters');
 const store=createSessionStore({query,verifyIdentity,ttlSeconds,limit});
 const security=createSessionSecurity({lookupSession:store.lookupSession});
 const sessionContext=createSessionContext({secret:sessionSecret,verifyCsrf:security.verifyCsrf});
 const execute=createPostgresExecutor({query,resolveTeam,resolveRound:()=>{throw Error('Implicit round resolution forbidden')}});
 const read=createReadExecutor({query,resolveTeam});
 const api=createFantasyHandler({origin,...security,rateLimit:store.rateLimit,execute,read,sessionContext});
 const academy=createAcademyRoute({origin,enabled:academyEnabled,...security,rateLimit:store.rateLimit,sessionContext,execute:createAcademyExecutor({query}),handle:api});
 const account=createAcademyRoute({origin,enabled:academyAccountEnabled,rankingEnabled:academyRankingEnabled,badgesEnabled:academyBadgesEnabled,version:'v3',...security,rateLimit:store.rateLimit,sessionContext,execute:createAcademyExecutor({query,version:'v3'}),handle:academy});
 const turbo=createTurboBridge({origin,enabled:turboEnabled,...security,rateLimit:store.rateLimit,sessionContext,service:turboService,admit:turboAdmit,hasAdmission:turboHasAdmission,handle:account});
 const handle=createAuthHandler({origin,store,security,allowLogin,handle:turbo});
 const server=createFantasyServer({origin,root,handle});
 return Object.freeze({server,handle,store,security});
}
