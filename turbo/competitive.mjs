import {submitLineup,prepareTournamentMatch} from './lineup.mjs';
import {validatePositions,XV} from './positions.mjs';
export function submitCompetitiveLineup(s,actorId,lineup,profiles){
 const next=submitLineup(s,actorId,lineup);
 validatePositions(lineup.active,profiles);
 for(const id of lineup.bench)if(!Object.hasOwn(profiles,id)||!Array.isArray(profiles[id].roles)||!profiles[id].roles.some(r=>XV.includes(r)))throw Error('INVALID_RESERVE_PROFILE');
 return next;
}
export function prepareCompetitiveMatch(s,actorId,config,profiles){
 for(const p of Object.values(s.participants)){
 if(!p.lineup)throw Error('MATCH_NOT_READY');
 submitCompetitiveLineup(s,p.id,p.lineup,profiles);
 }
 const result=prepareTournamentMatch(s,actorId,config);
 for(const target of Object.values(result.match.targets))if(target.kind==='player'){
 const roles=profiles[target.providerPlayerId]?.roles;
 if(!Array.isArray(roles)||!roles.some(r=>XV.includes(r)))throw Error('INVALID_PLAYER_PROFILE');
 target.roles=[...roles];target.frontRow=roles.some(r=>XV.slice(0,3).includes(r));
 }
 return result;
}
