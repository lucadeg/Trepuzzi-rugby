const routes=new Set(['squadra','mercato','formazione','leghe','classifica','social','notifiche','academy','academy-account','academy-registered']);
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const validId=v=>v===null||(typeof v==='string'&&uuid.test(v));
export function createApplicationState({onError=()=>{}}={}){
 if(typeof onError!=='function')throw Error('Error handler non valido');
 const listeners=new Set();let transitioning=false,disposed=false;
 let state=Object.freeze({route:'squadra',phase:'idle',scope:null,teamId:null,roundId:null,generation:0});
 let controller=null;
 const replace=patch=>state=Object.freeze({...state,...patch});
 const advance=patch=>{controller?.abort();controller=null;return replace({...patch,generation:state.generation+1})};
 const current=ticket=>ticket!==null&&ticket===controller&&!ticket.signal.aborted;
 const transition=fn=>{
 if(disposed)throw Error('Store disattivato');
 if(transitioning)throw Error('Transizione rientrante non consentita');
 transitioning=true;const previous=state;
 try{return fn()}finally{
 try{if(state!==previous)for(const listener of [...listeners]){if(!listeners.has(listener))continue;try{listener(state,previous)}catch(error){try{onError(error)}catch{}}}}finally{transitioning=false}
 }
 };
 const methods={
 snapshot:()=>state,
 subscribe(listener){if(disposed||typeof listener!=='function')throw Error('Sottoscrizione non valida');listeners.add(listener);return ()=>listeners.delete(listener)},
 navigate(route){
 if(!routes.has(route))throw Error('Route non valida');
 advance({route,phase:'loading',...(route==='academy'?{scope:null,teamId:null,roundId:null}:{})});
 controller=new AbortController();
 return controller;
 },
 resolve(ticket,{scope=null}={}){
 if(!current(ticket)||state.phase!=='loading')return false;
 if(scope!==null&&(typeof scope!=='string'||!scope.trim()))throw Error('Sessione non valida');
 if(state.route!=='academy'&&scope===null)throw Error('Sessione richiesta');
 if(state.route==='academy'&&scope!==null)throw Error('Route pubblica senza contesto privato');
 const changed=state.scope!==scope;
 replace({scope,phase:'ready',...(changed?{teamId:null,roundId:null}:{})});
 return true;
 },
 fail(ticket){
 if(!current(ticket))return false;
 advance({phase:'error',scope:null,teamId:null,roundId:null});
 return true;
 },
 unauthenticated(ticket){
 if(!current(ticket))return false;
 replace({scope:null,teamId:null,roundId:null,phase:'unauthenticated'});return true;
 },
 bindSelection(ticket,{teamId=null,roundId=null}={}){
 if(!current(ticket)||state.phase!=='ready'||!state.scope)return false;
 if(!validId(teamId)||!validId(roundId)||(roundId!==null&&teamId===null))throw Error('Selezione server non valida');
 replace({teamId,roundId});return true;
 },
 selectTeam(id){
 if(!validId(id)||state.phase!=='ready'||!state.scope)throw Error('Selezione non consentita');
 if(state.teamId!==id)advance({teamId:id,roundId:null,phase:'idle'});
 return state;
 },
 selectRound(id){
 if(!validId(id)||state.phase!=='ready'||!state.scope||!state.teamId)throw Error('Selezione non consentita');
 if(state.roundId!==id)advance({roundId:id,phase:'idle'});
 return state;
 },
 invalidate(){
 return advance({phase:'idle',scope:null,teamId:null,roundId:null});
 },
 dispose(){if(disposed)return;transition(()=>{advance({phase:'disposed',scope:null,teamId:null,roundId:null});disposed=true});listeners.clear()},
 isCurrent:current
 };
 for(const name of ['navigate','resolve','fail','unauthenticated','bindSelection','selectTeam','selectRound','invalidate']){const fn=methods[name];methods[name]=(...args)=>transition(()=>fn(...args))}
 return Object.freeze(methods);
}
