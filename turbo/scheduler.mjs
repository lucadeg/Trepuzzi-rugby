import {randomBytes} from 'node:crypto';
import {restoreSnapshot} from './snapshot.mjs';
import {drawDue} from './domain.mjs';
export function advanceMatch(store,id,now,{entropy=()=>randomBytes(32).toString('hex')}={}){
 if(!Number.isSafeInteger(now))throw Error('INVALID_CLOCK');
 let snapshot=store.load(id),state=restoreSnapshot(snapshot);
 const clock=state.matchClock;if(!clock||now<clock.start)return snapshot;
 for(const actorId of Object.keys(state.hands??{})){
 const zones=state.hands[actorId],processed=zones.processed??0;
 if(!drawDue(clock.start,now,processed,clock.end))continue;
 const timestamp=Math.min(now,clock.end-1);
 snapshot=store.append(id,snapshot.revision,{id:JSON.stringify(['draw',actorId,processed]),kind:'draw',timestamp,seed:entropy(),payload:{actorId}});
 state=restoreSnapshot(snapshot);
 }
 if(Object.values(state.cards).some(c=>c.status==='armed'&&now>=c.expiresAt)){
 snapshot=store.append(id,snapshot.revision,{id:JSON.stringify(['expiry',now]),kind:'expiry',timestamp:now,payload:{}});
 }
 return snapshot;
}
