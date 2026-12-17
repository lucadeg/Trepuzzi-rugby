export class AuctionService{
 constructor(store,{clock=Date.now,playerPool}={}){this.store=store;this.clock=clock;this.playerPool=playerPool;}
 create(actor,id){return this.store.create(id,actor);}
 view(id,actor){const x=this.store.load(id);if(x.state.ownerId!==actor&&!Object.hasOwn(x.state.participants,actor))throw Error('FORBIDDEN');return {...x,serverTime:this.clock()};}
 join(id,actor,revision){return this.store.join(id,revision,actor);}
 async start(id,actor,revision){const x=this.view(id,actor);if(x.state.ownerId!==actor)throw Error('FORBIDDEN');if(typeof this.playerPool!=='function')throw Error('PLAYER_POOL_UNAVAILABLE');const players=await this.playerPool(id);return this.store.start(id,revision,actor,players,this.clock());}
 bid(id,actor,revision,amount,playerId){const x=this.view(id,actor);if(x.state.auction?.playerId!==playerId)throw Error('AUCTION_CHANGED');return this.store.bid(id,revision,actor,amount,this.clock());}
}
