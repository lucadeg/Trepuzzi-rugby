const int=(x,min,max)=>Number.isSafeInteger(x)&&x>=min&&x<=max;
export function snakeOrder(teamIds,rounds){
 if(!Array.isArray(teamIds)||teamIds.length<2||teamIds.length>64||teamIds.some(x=>typeof x!=='string'||!x)||new Set(teamIds).size!==teamIds.length||!int(rounds,1,1000))throw Error('Invalid draft configuration');
 return Array.from({length:rounds},(_,i)=>i%2?[...teamIds].reverse():[...teamIds]).flat();
}
export function replayDraft({teams,players,rounds,picks}){
 const order=snakeOrder(teams.map(t=>t.id),rounds),balances=new Map(),pool=new Map(),owned=new Set();
 for(const t of teams){if(!int(t.budget,0,Number.MAX_SAFE_INTEGER))throw Error('Invalid budget');balances.set(t.id,t.budget)}
 for(const p of players){if(typeof p.id!=='string'||!p.id||pool.has(p.id)||!int(p.price,0,Number.MAX_SAFE_INTEGER))throw Error('Invalid player');pool.set(p.id,p)}
 if(!Array.isArray(picks)||picks.length>order.length)throw Error('Invalid picks');
 picks.forEach((p,i)=>{if(p.teamId!==order[i])throw Error('Wrong turn');const player=pool.get(p.playerId);if(!player||player.active!==true||owned.has(player.id))throw Error('Player unavailable');const balance=balances.get(p.teamId);if(player.price>balance)throw Error('Insufficient budget');balances.set(p.teamId,balance-player.price);owned.add(player.id)});
 return {nextTeamId:order[picks.length]??null,complete:picks.length===order.length,pickNumber:picks.length+1,balances:Object.fromEntries(balances),available:players.filter(p=>p.active===true&&!owned.has(p.id)).map(p=>p.id)};
}
export function selectDraftPlayer(config,pick,{now,deadline}){
 if(!Number.isFinite(now)||!Number.isFinite(deadline)||now>=deadline)throw Error('Turn expired');
 const picks=[...config.picks,{teamId:pick.teamId,playerId:pick.playerId}];return {picks,...replayDraft({...config,picks})};
}
