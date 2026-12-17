import {replayJournal,digestState} from './journal.mjs';
import {SCORING} from './catalog.mjs';
export function reconcileSportsEvents({baseline,commands,repository,provider,matchId,asOf}){
 if(!provider||!matchId||!Number.isSafeInteger(asOf)||!baseline.matchClock||!Array.isArray(commands)||commands.some(c=>c.kind==='event'||c.timestamp>asOf))throw Error('INVALID_BRIDGE_CONTEXT');
 const rows=repository.events(provider,matchId,asOf);
 const entries=rows.map(e=>{if(!Object.hasOwn(SCORING,e.kind)||e.timestamp<baseline.matchClock.start||e.timestamp>=baseline.matchClock.end||e.timestamp>asOf)throw Error('EVENT_OUTSIDE_MATCH');return {id:JSON.stringify(['sports',provider,matchId,e.id]),kind:'event',timestamp:e.timestamp,payload:{playerId:e.playerId,type:e.kind,quantity:e.quantity}}});
 const state=replayJournal(baseline,[...commands,...entries]);return {state,digest:digestState(state),eventCount:entries.length,entries};
}
