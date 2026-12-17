import {CARDS} from './catalog.mjs';
export function cardSynergy(cardId,rows,{windowSeconds=60,minMinutes=240}={}){
 const card=CARDS.find(c=>c.id===cardId);
 if(!card||card.family!=='action')throw Error('UNSUPPORTED_CARD');
 if(!Number.isFinite(windowSeconds)||windowSeconds<=0||!Number.isFinite(minMinutes)||minMinutes<=0)throw Error('INVALID_CONFIG');
 let minutes=0,events=0,covered=0;const ids=new Set();
 for(const row of rows){if(!row.id||ids.has(row.id))throw Error('INVALID_MATCH');ids.add(row.id);if(row.status!=='final')continue;
 const n=row.metrics?.[card.eventType];if(n==null||row.minutes==null)continue;
 if(!Number.isSafeInteger(n)||n<0||!Number.isFinite(row.minutes)||row.minutes<0||row.minutes===0&&n>0)throw Error('INVALID_OBSERVATION');
 if(row.minutes===0)continue;minutes+=row.minutes;events+=n;covered++;}
 const rate=minutes?events/minutes:null;
 const probability=minutes>=minMinutes?-Math.expm1(-rate*windowSeconds/60):null;
 return {cardId,eventType:card.eventType,events,minutes,covered,eventsPer80:rate===null?null:rate*80,probability,expectedBonus:probability===null?null:probability*card.points,model:'homogeneous-poisson-v1',windowSeconds};
}
export function rankActionCards(rows,options){return CARDS.filter(c=>c.family==='action').map(c=>cardSynergy(c.id,rows,options)).sort((a,b)=>(b.expectedBonus??-1)-(a.expectedBonus??-1)||a.cardId.localeCompare(b.cardId));}
