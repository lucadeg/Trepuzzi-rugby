export const XV=Object.freeze(['loosehead','hooker','tighthead','lock','lock','flanker','flanker','number8','scrumhalf','flyhalf','wing','centre','centre','wing','fullback']);
export function validatePositions(active,profiles){
 if(!Array.isArray(active)||active.length!==15||new Set(active).size!==15)throw Error('INVALID_XV');
 for(let i=0;i<15;i++){const id=active[i];if(!Object.hasOwn(profiles,id)||!Array.isArray(profiles[id].roles)||!profiles[id].roles.includes(XV[i]))throw Error('POSITION_MISMATCH:'+String(i+1));}
 return true;
}
export function substituteXV(lineup,outId,inId,profiles){
 validatePositions(lineup.active,profiles);
 const i=lineup.active.indexOf(outId);
 if(i<0||!lineup.bench.includes(inId)||lineup.active.includes(inId)||outId===lineup.captainId)throw Error('INVALID_SUBSTITUTION');
 const active=[...lineup.active];active[i]=inId;validatePositions(active,profiles);
 return {...lineup,active,bench:lineup.bench.filter(id=>id!==inId),substituted:[...(lineup.substituted??[]),outId]};
}
