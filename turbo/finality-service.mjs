// Internal authorization boundary. The principal must come from a trusted authenticator.
export class FinalityService {
 constructor({store,authorize}={}){if(!store||typeof authorize!=='function')throw Error('AUTHORIZATION_REQUIRED');this.store=store;this.authorize=authorize;}
 async approve(principal,input){
 if(!principal||typeof principal.userId!=='string'||!principal.userId.trim())throw Error('UNAUTHENTICATED');
 if(!input||typeof input.matchId!=='string'||!input.matchId||!Number.isSafeInteger(input.revision)||input.revision<0||typeof input.stateDigest!=='string'||!/^[a-f0-9]{64}$/.test(input.stateDigest))throw Error('INVALID_APPROVAL');
 const sessionHash=principal.sessionHash,actor=principal.userId,matchId=input.matchId,revision=input.revision,stateDigest=input.stateDigest;
 if(await this.authorize(actor,'turbo.finality.approve',matchId)!==true)throw Error('FORBIDDEN');
 return this.store.approve({matchId,revision,stateDigest,reviewer:actor,...(sessionHash===undefined?{}:{sessionHash})});
 }
}
