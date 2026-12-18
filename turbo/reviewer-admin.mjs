// Internal service: principal must be supplied by a trusted authenticator.
export class ReviewerAdmin {
 constructor({permissions,authorize}={}){if(!permissions||typeof authorize!=='function')throw Error('AUTHORIZATION_REQUIRED');this.permissions=permissions;this.authorize=authorize;}
 async change(principal,input){
 const operator=principal?.userId,sessionHash=principal?.sessionHash;if(typeof operator!=='string'||!operator.trim())throw Error('UNAUTHENTICATED');
 const {actor,matchId,action,expiresAt}=input??{};
 if(![actor,matchId].every(x=>typeof x==='string'&&x.trim()&&x.length<=256)||!['grant','revoke'].includes(action))throw Error('INVALID_PERMISSION_CHANGE');
 if(actor===operator)throw Error('SELF_ASSIGNMENT_FORBIDDEN');
 if(await this.authorize(operator,'turbo.reviewer.manage',matchId)!==true)throw Error('FORBIDDEN');
 this.permissions.change({actor,matchId,operator,action,expiresAt,...(sessionHash===undefined?{}:{sessionHash})});
 return {actor,matchId,action};
 }
}
