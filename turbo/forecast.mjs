// Baseline forecast: only complete, finalized observations before the prediction cutoff.
export function forecast(rows,{asOf,expectedMinutes,minMatches=5,halfLifeDays=60}){
 if(!Number.isSafeInteger(asOf)||!Number.isFinite(expectedMinutes)||expectedMinutes<0||expectedMinutes>100||!Number.isInteger(minMatches)||minMatches<2||!Number.isFinite(halfLifeDays)||halfLifeDays<=0)throw Error('INVALID_CONFIG');
 const ids=new Set(),samples=[];
 for(const r of rows){if(!r.id||ids.has(r.id)||!Number.isSafeInteger(r.timestamp))throw Error('INVALID_MATCH');ids.add(r.id);
 if(r.status!=='final'||r.timestamp>=asOf||r.complete!==true||!Number.isFinite(r.points)||!Number.isFinite(r.minutes)||r.minutes<=0)continue;
 const w=Math.exp(-Math.LN2*(asOf-r.timestamp)/(86400000*halfLifeDays));if(w>0)samples.push({rate:r.points*80/r.minutes,w});}
 const weight=samples.reduce((s,r)=>s+r.w,0);
 if(samples.length<minMatches||!weight)return {prediction:null,volatility:null,sample:samples.length,model:'recency-baseline-v1'};
 const mean=samples.reduce((s,r)=>s+r.rate*r.w,0)/weight;
 const sd=Math.sqrt(samples.reduce((s,r)=>s+r.w*(r.rate-mean)**2,0)/weight);
 return {prediction:mean*expectedMinutes/80,volatility:sd*expectedMinutes/80,sample:samples.length,model:'recency-baseline-v1'};
}
export function backtest(rows,options){
 const predictions=[];
 for(const r of rows){if(r.status!=='final'||r.complete!==true||!Number.isFinite(r.points)||!Number.isFinite(r.preMatchExpectedMinutes))continue;
 const f=forecast(rows,{...options,asOf:r.timestamp,expectedMinutes:r.preMatchExpectedMinutes});
 if(f.prediction!==null)predictions.push({id:r.id,predicted:f.prediction,actual:r.points,error:f.prediction-r.points});}
 const n=predictions.length;
 return {predictions,mae:n?predictions.reduce((s,r)=>s+Math.abs(r.error),0)/n:null,rmse:n?Math.sqrt(predictions.reduce((s,r)=>s+r.error**2,0)/n):null};
}
