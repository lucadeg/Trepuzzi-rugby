import {SCORING,scoreMetrics} from './catalog.mjs';
const DAY=86400000;
export function selectHistory(matches,{asOf,season,opponent,venue,starter,last,days}={}){
 if(!Number.isSafeInteger(asOf))throw Error('INVALID_AS_OF');
 if(last!==undefined&&(!Number.isSafeInteger(last)||last<1)||days!==undefined&&(!Number.isSafeInteger(days)||days<1))throw Error('INVALID_WINDOW');
 const ids=new Set();
 const rows=matches.filter(m=>{if(!m.id||ids.has(m.id)||!Number.isSafeInteger(m.timestamp))throw Error('INVALID_MATCH');ids.add(m.id);return m.status==='final'&&m.timestamp<=asOf&&(season===undefined||m.season===season)&&(opponent===undefined||m.opponent===opponent)&&(venue===undefined||m.venue===venue)&&(starter===undefined||m.starter===starter)&&(days===undefined||m.timestamp>asOf-days*DAY);}).sort((a,b)=>b.timestamp-a.timestamp||a.id.localeCompare(b.id));
 return last===undefined?rows:rows.slice(0,last);
}
export function summarizeMetric(rows,key){
 const values=[];let minutes=0,normalizedTotal=0;
 for(const r of rows){const v=r.metrics?.[key];if(v==null)continue;if(!Number.isFinite(v)||v<0)throw Error('INVALID_METRIC');values.push(v);if(Number.isFinite(r.minutes)&&r.minutes>0){minutes+=r.minutes;normalizedTotal+=v;}}
 const n=values.length;if(!n)return {total:null,mean:null,median:null,min:null,max:null,stddev:null,per80:null,covered:0,matches:rows.length};
 values.sort((a,b)=>a-b);const total=values.reduce((a,b)=>a+b,0),mean=total/n;
 return {total,mean,median:(values[Math.floor((n-1)/2)]+values[Math.floor(n/2)])/2,min:values[0],max:values[n-1],stddev:Math.sqrt(values.reduce((a,v)=>a+(v-mean)**2,0)/n),per80:minutes?normalizedTotal*80/minutes:null,covered:n,matches:rows.length};
}
export function historicalProfile(matches,filters){
 const rows=selectHistory(matches,filters);
 return {matches:rows.length,metrics:Object.fromEntries(Object.keys(SCORING).map(k=>[k,summarizeMetric(rows,k)])),fantasy:rows.map(r=>({matchId:r.id,...scoreMetrics(r.metrics??{})})),sources:[...new Set(rows.map(r=>r.source).filter(Boolean))]};
}
export function percentile(value,peers){if(!Number.isFinite(value)||!peers.length||peers.some(v=>!Number.isFinite(v)))return null;return 100*(peers.filter(v=>v<value).length+.5*peers.filter(v=>v===value).length)/peers.length;}
