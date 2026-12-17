// In-memory invalidation ledger. No personal data or credentials are cached.
const resources=Object.freeze(['squadra','mercato','formazione','leghe','classifica','social','notifiche','academy-account','academy-registered']);
const dependencies=Object.freeze({
 'team.changed':['squadra','mercato','formazione','leghe','classifica'],
 'market.changed':['squadra','mercato','formazione','classifica'],
 'lineup.changed':['squadra','formazione','classifica'],
 'league.changed':['squadra','mercato','formazione','leghe','classifica'],
 'community.changed':['social','notifiche'],
 'notifications.changed':['notifiche']
});
export function createCacheInvalidation(){
 let scope=null,epoch=0,disposed=false;
 const assertActive=()=>{if(disposed)throw Error('Registro disattivato')};
 const versions=new Map(resources.map(resource=>[resource,0]));
 const dirty=new Set(resources),tickets=new WeakMap();
 const check=resource=>{if(!versions.has(resource))throw Error('Risorsa non valida')};
 const invalidate=list=>{for(const resource of list){versions.set(resource,versions.get(resource)+1);dirty.add(resource)}};
 const setScope=next=>{
 assertActive();
 if(next!==null&&(typeof next!=='string'||!next.trim()))throw Error('Sessione non valida');
 if(next!==scope){scope=next;epoch++;invalidate(resources)}
 };
 return Object.freeze({
 setScope,
 dispose(){if(disposed)return;setScope(null);disposed=true},
 begin(resource){
 assertActive();
 check(resource);if(scope===null)throw Error('Sessione richiesta');
 // Only the most recent request for a resource may acknowledge it.
 invalidate([resource]);
 const ticket=Object.freeze({resource});
 tickets.set(ticket,{epoch,version:versions.get(resource)});
 return ticket;
 },
 complete(ticket){
 if(disposed)return false;
 const record=tickets.get(ticket);if(!record)return false;tickets.delete(ticket);
 if(scope===null||record.epoch!==epoch||record.version!==versions.get(ticket.resource))return false;
 dirty.delete(ticket.resource);return true;
 },
 invalidate(resource){assertActive();check(resource);invalidate([resource])},
 invalidateAll(){assertActive();invalidate(resources)},
 applyEvent(event){
 assertActive();
 if(!event||typeof event.type!=='string'||!Number.isSafeInteger(event.version)||event.version<0)throw Error('Evento non valido');
 if(event.type==='session.expired'){setScope(null);return}
 if(!Object.hasOwn(dependencies,event.type))throw Error('Evento non supportato');
 // Server versions are aggregate-specific; never compare across different entities.
 invalidate(dependencies[event.type]);
 },
 isDirty(resource){check(resource);return dirty.has(resource)},
 snapshot:()=>Object.freeze({epoch,authenticated:scope!==null,dirty:Object.freeze(resources.filter(resource=>dirty.has(resource)))})
 });
}
