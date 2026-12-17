import {createApplicationState} from './application-state.mjs';
import {createCacheInvalidation} from './cache-invalidation.mjs';
import {createEventBus} from './events.mjs';

const eventTypes=['team.changed','market.changed','lineup.changed','league.changed','community.changed','notifications.changed','session.expired'];
export function createStateCoordinator({onError=()=>{}}={}){
 const state=createApplicationState({onError}),cache=createCacheInvalidation(),bus=createEventBus(onError);
 let disposed=false;
 const externalSubscriptions=new Set();
 const unsubscribeState=state.subscribe((next,previous)=>{
 if(next.scope!==previous.scope)cache.setScope(next.scope);
 else if(next.teamId!==previous.teamId||next.roundId!==previous.roundId){
 for(const resource of ['squadra','mercato','formazione','classifica'])cache.invalidate(resource);
 }
 });
 const subscriptions=eventTypes.map(type=>bus.subscribe(type,event=>{
 if(disposed)return;
 if(type==='session.expired'){state.invalidate();cache.setScope(null)}
 else cache.applyEvent(event);
 }));
 const assertActive=()=>{if(disposed)throw Error('Coordinatore disattivato')};
 return Object.freeze({
 state,cache,
 mutationBus(scope){
 assertActive();
 if(state.snapshot().phase!=='ready'||!scope||scope!==state.snapshot().scope)throw Error('Sessione non verificata');
 const epoch=cache.snapshot().epoch;
 return Object.freeze({emit(type,version){
 if(disposed||state.snapshot().phase!=='ready'||scope!==state.snapshot().scope||epoch!==cache.snapshot().epoch)return false;
 bus.emit(type,version);return true;
 }});
 },
 subscribe(type,listener){assertActive();const unsubscribe=bus.subscribe(type,listener);const remove=()=>{unsubscribe();externalSubscriptions.delete(remove)};externalSubscriptions.add(remove);return remove},
 dispose(){
 if(disposed)return;
 disposed=true;
 unsubscribeState();for(const unsubscribe of subscriptions)unsubscribe();
 cache.dispose();state.dispose();for(const unsubscribe of [...externalSubscriptions])unsubscribe();
 }
 });
}
