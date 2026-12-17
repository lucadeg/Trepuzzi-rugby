import {initializeMatch} from './match.mjs';
export function submitLineup(s,actorId,{active,bench,captainId},activeSize=15){
 if(s.phase!=='lineup'||!Object.hasOwn(s.participants,actorId)||!Number.isSafeInteger(activeSize)||activeSize<1||activeSize>15||!Array.isArray(active)||!Array.isArray(bench)||active.length!==activeSize||bench.length>8)throw Error('INVALID_LINEUP');
 const p=s.participants[actorId],all=[...active,...bench];
 if(new Set(all).size!==all.length||all.some(id=>!p.players.includes(id))||!active.includes(captainId))throw Error('INVALID_ROSTER');
 return {...s,participants:{...s.participants,[actorId]:{...p,lineup:{active:[...active],bench:[...bench],captainId}}}};
}
export function prepareTournamentMatch(s,actorId,{matchId,start,end,random,collections,ranked=false}){
 if(s.phase!=='lineup'||actorId!==s.ownerId||Object.values(s.participants).some(p=>!p.lineup))throw Error('MATCH_NOT_READY');
 const state=initializeMatch({matchId,start,end,random,collections,ranked,participants:Object.keys(s.participants)});
 for(const p of Object.values(s.participants)){
 const teamId=JSON.stringify([p.id,'team']),targetId=id=>JSON.stringify([p.id,'player',id]);
 state.targets[teamId]={ownerId:p.id,kind:'team'};
 for(const id of p.players)state.targets[targetId(id)]={ownerId:p.id,kind:'player',teamId,providerPlayerId:id};
 state.rosters[p.id]={active:p.lineup.active.map(targetId),bench:p.lineup.bench.map(targetId),eligible:p.players.map(targetId),captainId:targetId(p.lineup.captainId),reserveCardId:null};
 state.credits[p.id]=p.credits;
 }
 return {tournament:{...s,phase:'match',matchId},match:state};
}
