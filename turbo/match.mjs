import {randomInt} from 'node:crypto';
import {generateDeck} from './deck.mjs';
import {tickDraw} from './engine.mjs';
export const secureRandom=()=>randomInt(0,2**32)/2**32;
export function initializeMatch({matchId,participants,start,end,random=secureRandom,collections,ranked=false}){
 if(typeof matchId!=='string'||!matchId||!Array.isArray(participants)||participants.length<2||participants.length>100||participants.some(id=>typeof id!=='string'||!id||['__proto__','constructor','prototype'].includes(id))||new Set(participants).size!==participants.length||!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||end<=start||end-start>7200000)throw Error('INVALID_MATCH');
 let state={matchId,matchClock:{start,end},cards:{},hands:{},rosters:{},targets:{},effects:[],eventIds:[],ledger:[],credits:{}};
 for(const actorId of participants){
 const deck=generateDeck({ownerId:actorId,deckId:matchId,size:Math.ceil((end-start)/300000)*5,random});
 const collection=collections?.load(actorId);if(collections&&(!collection||!Number.isSafeInteger(collection.revision)))throw Error('INVALID_COLLECTION');for(const c of deck){const p=collection?.state.cards[c.definitionId];if(collections&&(!p||!Number.isInteger(p.level)||p.level<1||p.level>10))throw Error('INVALID_PROGRESSION');state.cards[c.id]=collection?{...c,level:ranked?1:p.level,frontSkin:p.frontSkin,backSkin:p.backSkin,collectionRevision:collection.revision}:c;}
 state.hands[actorId]={hand:[],deck:deck.map(c=>c.id),discard:[],processed:0};
 state.rosters[actorId]={active:[],bench:[],eligible:[],captainId:null,reserveCardId:null};
 state.credits[actorId]=1000;
 }
 return state;
}
export function startMatch(state,now,random=secureRandom){
 if(now<state.matchClock.start||now>=state.matchClock.end)throw Error('OUTSIDE_MATCH');
 return Object.keys(state.hands).reduce((s,actorId)=>tickDraw(s,{actorId,now,random}),state);
}
