import {percentile} from './history.mjs';
export const ATTRIBUTES=Object.freeze({
attack:['try','try_assist','line_break'],defence:['tackle','dominant_tackle','try_save'],speed:['max_speed'],endurance:['minutes'],strength:['dominant_tackle','dominant_scrum'],distribution:['pass_completed','offload'],accuracy:['pass_accuracy','kick_accuracy'],aerial:['high_ball'],scrum:['scrum_won','scrum_steal'],lineout:['lineout_catch','lineout_steal'],possession:['turnover','jackal'],discipline:['discipline_rate'],consistency:['consistency_index'],form:['recent_fantasy_per80'],reliability:['availability_rate'],impact:['contextual_impact']});
const weights={prop:{scrum:4,strength:3,defence:2},hooker:{scrum:3,lineout:4,defence:2},lock:{lineout:4,scrum:3,aerial:2},flanker:{defence:4,possession:3,endurance:2},number8:{attack:3,possession:3,strength:2},scrumhalf:{distribution:4,accuracy:3},flyhalf:{accuracy:4,distribution:3,impact:2},centre:{attack:3,defence:3,strength:2},wing:{speed:4,attack:3,aerial:2},fullback:{aerial:4,accuracy:3,speed:2}};
export function playerRating(player,peers,{minPeers=5,minCoverage=.75}={}){
 if(!Object.hasOwn(weights,player.role)||!Number.isInteger(minPeers)||minPeers<2||!Number.isFinite(minCoverage)||minCoverage<=0||minCoverage>1)throw Error('INVALID_RATING_CONFIG');
 const cohort=peers.filter(p=>p.role===player.role&&p.id!==player.id);
 if(new Set(cohort.map(p=>p.id)).size!==cohort.length)throw Error('DUPLICATE_PEER');
 const attributes={};let sum=0,available=0,total=0;
 for(const [name,metrics] of Object.entries(ATTRIBUTES)){
 const w=weights[player.role][name]??1;total+=w;
 const scores=metrics.map(k=>{const values=cohort.map(p=>p.metrics?.[k]).filter(Number.isFinite);return values.length>=minPeers?percentile(player.metrics?.[k],values):null;}).filter(v=>v!==null);
 const value=scores.length===metrics.length?scores.reduce((a,b)=>a+b,0)/scores.length:null;
 attributes[name]=value===null?null:Math.round(value);
 if(value!==null){sum+=value*w;available+=w;}
 }
 return {version:1,role:player.role,attributes,coverage:available/total,overall:available/total>=minCoverage?Math.round(sum/available):null,peerCount:cohort.length};
}
export function aggregateRate(rows,successKey,attemptKey){
 let successes=0,attempts=0,covered=0;
 for(const row of rows){const s=row.metrics?.[successKey],a=row.metrics?.[attemptKey];if(s==null||a==null)continue;if(!Number.isSafeInteger(s)||!Number.isSafeInteger(a)||s<0||a<s)throw Error('INVALID_RATE');successes+=s;attempts+=a;covered++;}
 return {successes:covered?successes:null,attempts:covered?attempts:null,rate:attempts?successes/attempts:null,covered,matches:rows.length};
}
export function valuePerCredit(points,credits){return Number.isFinite(points)&&Number.isFinite(credits)&&credits>0?points/credits:null;}
