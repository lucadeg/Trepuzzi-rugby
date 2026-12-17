// Scores without persisted rows remain unknown, not zero.
const integer=x=>{if(typeof x!=='number'&&typeof x!=='string'&&typeof x!=='bigint')throw Error('Invalid score');if(typeof x==='string'&&!/^-?\d+$/.test(x))throw Error('Invalid score');const n=Number(x);if(!Number.isSafeInteger(n))throw Error('Unsafe score');return n};
export function buildStandings(teams,rounds,scores,selectedTeam){
 if(!Array.isArray(teams)||!Array.isArray(rounds)||!Array.isArray(scores))throw Error('Invalid standings source');
 const teamIds=new Set(teams.map(t=>t.id)),roundIds=new Set(rounds.map(r=>r.id));
 if(teamIds.size!==teams.length||roundIds.size!==rounds.length||!teamIds.has(selectedTeam))throw Error('Invalid standings scope');
 const map=new Map();for(const s of scores){if(!teamIds.has(s.teamId)||!roundIds.has(s.roundId))throw Error('Score outside scope');const k=JSON.stringify([s.teamId,s.roundId]);if(map.has(k))throw Error('Duplicate score');map.set(k,integer(s.points))}
 const get=(t,r)=>map.get(JSON.stringify([t,r]))??null;
 const rank=items=>{const ordered=[...items].sort((a,b)=>a.points===null?b.points===null?a.id.localeCompare(b.id):1:b.points===null?-1:b.points-a.points||a.id.localeCompare(b.id));let last=null,position=null;return ordered.map((t,i)=>{if(t.points===null)return {...t,rank:null};if(t.points!==last){position=i+1;last=t.points}return {...t,rank:position}})};
 const roundViews=rounds.map(r=>({...r,items:rank(teams.map(t=>({...t,points:get(t.id,r.id)})))}));
 const items=rank(teams.map(t=>{const values=rounds.map(r=>get(t.id,r.id)).filter(v=>v!==null);return {...t,points:values.length?integer(values.reduce((a,b)=>integer(a+b),0)):null,scoredRounds:values.length,best:values.length?Math.max(...values):null,average:values.length?values.reduce((a,b)=>a+b,0)/values.length:null}}));
 let total=0;const history=roundViews.map(r=>{const me=r.items.find(t=>t.id===selectedTeam);if(me.points!==null)total=integer(total+me.points);return {id:r.id,number:r.number,points:me.points,rank:me.rank,cumulative:me.points===null?null:total}});
 return {items,rounds:roundViews,history,personal:items.find(t=>t.id===selectedTeam),scoredRounds:roundViews.filter(r=>r.items.some(t=>t.points!==null)).length,scoreStatus:'provisional'};
}
