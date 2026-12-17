const integer=v=>{if(typeof v==='string'&&!/^-?\d+$/.test(v))throw Error('Invalid score');if(!['string','number','bigint'].includes(typeof v)||!Number.isSafeInteger(Number(v)))throw Error('Invalid score');return Number(v)};
export function buildKnockout(teams,rounds,scores,{tieBreak='manual'}={}){
 if(!Array.isArray(teams)||teams.length<2||teams.length>64||new Set(teams.map(t=>t.id)).size!==teams.length||teams.some(t=>typeof t.id!=='string'||!t.id||!Number.isSafeInteger(t.seed)||t.seed<1)||new Set(teams.map(t=>t.seed)).size!==teams.length)throw Error('Invalid seeds');
 if(!['manual','higher-seed'].includes(tieBreak))throw Error('Invalid tie break');
 const size=2**Math.ceil(Math.log2(teams.length)),depth=Math.log2(size);
 if(!Array.isArray(rounds)||rounds.length!==depth||new Set(rounds.map(r=>r.id)).size!==depth)throw Error('Invalid rounds');
 const ordered=[...teams].sort((a,b)=>a.seed-b.seed),ids=new Set(ordered.map(t=>t.id)),rids=new Set(rounds.map(r=>r.id)),map=new Map(),key=(t,r)=>JSON.stringify([t,r]);
 for(const s of scores){const k=key(s.teamId,s.roundId);if(!ids.has(s.teamId)||!rids.has(s.roundId)||map.has(k))throw Error('Invalid score scope');map.set(k,integer(s.points))}
 let seeds=[1,2];while(seeds.length<size){const next=seeds.length*2+1;seeds=seeds.flatMap(s=>[s,next-s])}
 let slots=seeds.map(s=>({resolved:true,team:ordered[s-1]??null}));const stages=[];
 for(let i=0;i<depth;i++){const round=rounds[i],matches=[],next=[];
 for(let j=0;j<slots.length;j+=2){const a=slots[j],b=slots[j+1],home=a.team,away=b.team;let status='waiting',winner=null,hp=null,ap=null,resolved=false;
 if(a.resolved&&b.resolved){if(!home||!away){winner=home??away;status='bye';resolved=true}else{hp=map.get(key(home.id,round.id))??null;ap=map.get(key(away.id,round.id))??null;status='pending';if(hp!==null&&ap!==null){if(hp!==ap){winner=hp>ap?home:away;status='provisional';resolved=true}else if(tieBreak==='higher-seed'){winner=home.seed<away.seed?home:away;status='provisional-tiebreak';resolved=true}else status='tie-unresolved'}}}
 matches.push({slot:j/2+1,home,away,homePoints:hp,awayPoints:ap,status,winner});next.push({resolved,team:winner})}
 stages.push({roundId:round.id,number:round.number,matches});slots=next}
 return {size,tieBreak,stages,champion:slots[0].resolved?slots[0].team:null,scoreStatus:'provisional'};
}
