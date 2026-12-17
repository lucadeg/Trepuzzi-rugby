import {replayJournal,digestState} from './journal.mjs';
import {SCORING} from './catalog.mjs';
export function reconcileSportsEvents({baseline,commands,repository,provider,matchId,asOf}){
 if(!provider||!matchId||!Number.isSafeInteger(asOf)||!baseline.matchClock||!Array.isArray(commands)||commands.some(c=>c.kind==='event'||c.timestamp>asOf))throw Error('INVALID_BRIDGE_CONTEXT');
 const rows=repository.events(provider,matchId,asOf);
 const entries=rows.map(e=>{if(!Object.hasOwn(SCORING,e.kind)||e.timestamp<baseline.matchClock.start||e.timestamp>=baseline.matchClock.end||e.timestamp>asOf)throw Error('EVENT_OUTSIDE_MATCH');return {id:JSON.stringify(['sports',provider,matchId,e.id]),kind:'event',timestamp:e.timestamp,payload:{playerId:e.playerId,type:e.kind,quantity:e.quantity}}});
 const state=replayJournal(baseline,[...commands,...entries]);return {state,digest:digestState(state),eventCount:entries.length,entries};
}

export function reconcileSportsMatches({baseline,commands,repository,provider,matchIds,asOf}){
 if(typeof provider!=='string'||!provider||!Array.isArray(matchIds)||!matchIds.length||matchIds.some(id=>typeof id!=='string'||!id)||new Set(matchIds).size!==matchIds.length||!Number.isSafeInteger(asOf)||!baseline.matchClock||!Array.isArray(commands)||commands.some(c=>c.kind==='event'||c.timestamp>asOf))throw Error('INVALID_BRIDGE_CONTEXT');
 const entries=[];
 for(const matchId of [...matchIds].sort()){
 const status=repository.assertMatchAt(provider,matchId,asOf,{allowInactive:true});
 if(status==='scheduled'||status==='cancelled')continue;
 if(status!=='live'&&status!=='final')throw Error('SPORTS_MATCH_NOT_OBSERVED');
 for(const e of repository.events(provider,matchId,asOf)){
 if(!Object.hasOwn(SCORING,e.kind)||!Number.isSafeInteger(e.timestamp)||e.timestamp>asOf)throw Error('INVALID_EVENT');
 if(e.timestamp<baseline.matchClock.start||e.timestamp>=baseline.matchClock.end)continue;
 entries.push({id:JSON.stringify(['sports',provider,matchId,e.id]),kind:'event',timestamp:e.timestamp,payload:{playerId:e.playerId,type:e.kind,quantity:e.quantity}});
 }}
 const state=replayJournal(baseline,[...commands,...entries]);return {state,digest:digestState(state),eventCount:entries.length,entries};
}
