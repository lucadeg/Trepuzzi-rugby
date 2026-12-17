export class PublicMatchmakingService {
 constructor({queue,scheduled,eligiblePublicOpponent}){
  if(queue.db!==scheduled.store.db||typeof eligiblePublicOpponent!=='function')throw Error('MATCHMAKING_ADAPTER_REQUIRED');
  this.queue=queue;this.scheduled=scheduled;this.eligible=eligiblePublicOpponent;
 }
 async join(actor,fixture,request){
  const q=this.queue;let row=q.join(actor,fixture,request);
  if(row.state!=='waiting'||row.expires<=q.clock())return row;
  for(const peer of q.candidates(actor,fixture)){
   if(await this.eligible(actor,peer.actor)!==true)continue;
   const prepared=await this.scheduled.prepare(actor,{fixtureId:fixture,opponentId:peer.actor,side:'home',requestId:request});
   if(await this.eligible(actor,peer.actor)!==true)continue;
   try{q.pair(actor,fixture,request,peer.actor,peer.request,db=>{
    const key=JSON.stringify([actor,peer.actor].sort());
    if(db.prepare('SELECT 1 FROM challenges WHERE fixture_id=? AND pair_key=?').get(fixture,key))throw Error('CHALLENGE_EXISTS');
    this.scheduled.store.create(prepared.matchId,prepared.snapshot);
    db.prepare('INSERT INTO challenges VALUES(?,?,?,?,?,?,?)').run(actor,request,fixture,peer.actor,'home',prepared.matchId,key);
    return prepared.matchId;
   });break}catch(e){if(!['QUEUE_CONFLICT','CHALLENGE_EXISTS'].includes(e.message))throw e}
  }
  return q.status(actor,fixture);
 }
 status(actor,fixture){return this.queue.status(actor,fixture)}
 cancel(actor,fixture,request){return this.queue.cancel(actor,fixture,request)}
}
