import {restoreSnapshot} from './snapshot.mjs';
import {leaderboard} from './leaderboard.mjs';
// Internal only: approval must originate from a trusted finality workflow.
export function settleRewards({matches,collections,matchId,approval,now=Date.now()}){
 const snapshot=matches.load(matchId),state=restoreSnapshot(snapshot);
 if(!Number.isSafeInteger(now)||!state.matchClock||now<state.matchClock.end)throw Error('MATCH_NOT_ENDED');
 if(!approval||approval.matchId!==matchId||approval.revision!==snapshot.revision||approval.stateDigest!==snapshot.stateDigest||approval.final!==true)throw Error('FINALITY_REQUIRED');
 const actors=Object.keys(state.rosters);if(actors.length<2)throw Error('INVALID_PARTICIPANTS');
 const standings=leaderboard(state,snapshot.entries,actors[0]).standings;
 const plan=standings.map(({participantId,rank})=>({userId:participantId,tier:rank===1?'legendary':rank===2?'gold':rank===3?'silver':'bronze'}));
 return collections.settle(matchId,snapshot.revision,snapshot.stateDigest,plan);
}
