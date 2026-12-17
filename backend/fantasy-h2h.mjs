const safe=x=>{if(typeof x==='string'&&!/^-?\d+$/.test(x))throw Error('Invalid H2H points');if(!['number','string','bigint'].includes(typeof x)||!Number.isSafeInteger(Number(x)))throw Error('Unsafe H2H points');return Number(x)};
export function buildHeadToHead(teams,rounds,matches,scores,rules){
 const {win,draw,loss}=rules;if(![win,draw,loss].every(v=>Number.isSafeInteger(v)&&v>=0&&v<=100)||win<=draw||draw<loss)throw Error('Invalid H2H rules');
 const ids=new Set(teams.map(t=>t.id)),roundIds=new Set(rounds.map(r=>r.id));if(ids.size!==teams.length||roundIds.size!==rounds.length)throw Error('Duplicate H2H source');
 const stats=new Map(teams.map(t=>[t.id,{...t,played:0,wins:0,draws:0,losses:0,byes:0,for:0,against:0,difference:0,points:0}]));
 const key=(t,r)=>JSON.stringify([t,r]),values=new Map();
 for(const s of scores){const k=key(s.teamId,s.roundId);if(!ids.has(s.teamId)||!roundIds.has(s.roundId)||values.has(k))throw Error('Invalid H2H score scope');values.set(k,safe(s.points))}
 const used=new Set(),pairs=new Set();
 const fixtures=matches.map(m=>{
 const {homeId,awayId,roundId}=m;if(!ids.has(homeId)||!roundIds.has(roundId)||awayId===homeId||(awayId!==null&&!ids.has(awayId)))throw Error('Invalid H2H fixture');
 for(const id of [homeId,awayId].filter(x=>x!==null)){const k=key(id,roundId);if(used.has(k))throw Error('Duplicate H2H round participant');used.add(k)}
 const h=stats.get(homeId),a=stats.get(awayId),hp=values.get(key(homeId,roundId))??null,ap=values.get(key(awayId,roundId))??null;
 if(awayId===null){h.byes++;return {...m,homeName:h.name,awayName:null,homePoints:null,awayPoints:null,status:'bye'}}
 const pair=JSON.stringify([homeId,awayId].sort());if(pairs.has(pair))throw Error('Duplicate H2H pair');pairs.add(pair);
 if(hp===null||ap===null)return {...m,homeName:h.name,awayName:a.name,homePoints:hp,awayPoints:ap,status:'pending'};
 for(const [t,p,q] of [[h,hp,ap],[a,ap,hp]]){t.played++;t.for=safe(t.for+p);t.against=safe(t.against+q);t.difference=safe(t.for-t.against);if(p>q){t.wins++;t.points=safe(t.points+win)}else if(p===q){t.draws++;t.points=safe(t.points+draw)}else{t.losses++;t.points=safe(t.points+loss)}}
 return {...m,homeName:h.name,awayName:a.name,homePoints:hp,awayPoints:ap,status:'provisional'};
 });
 const order=[...stats.values()].sort((a,b)=>b.points-a.points||b.difference-a.difference||b.for-a.for||a.id.localeCompare(b.id));
 const items=order.map((t,i)=>({...t,rank:i&&['points','difference','for'].every(k=>t[k]===order[i-1][k])?order.findIndex(x=>['points','difference','for'].every(k=>x[k]===t[k]))+1:i+1}));
 return {rules,items,fixtures};
}
