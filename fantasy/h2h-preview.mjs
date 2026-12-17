export function previewCalendar(teams,rounds){
 if(!Array.isArray(teams)||teams.length<2||teams.length>64||new Set(teams.map(t=>t.id)).size!==teams.length)throw Error('Squadre non valide');
 const roster=[...teams].sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);if(roster.length%2)roster.push(null);
 const n=roster.length;if(!Array.isArray(rounds)||rounds.length!==n-1||rounds.some(r=>r.open!==true))throw Error('Configurare '+(n-1)+' giornate future prima di generare il calendario');
 return [...rounds].sort((a,b)=>a.number-b.number).map(round=>{const matches=Array.from({length:n/2},(_,i)=>{const a=roster[i],b=roster[n-1-i];return {home:a??b,away:a?b:null}});roster.splice(1,0,roster.pop());return {...round,matches}});
}
