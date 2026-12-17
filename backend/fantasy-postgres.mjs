// Trusted server adapter. query must be a parameterized PostgreSQL query function.
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const id=x=>{if(typeof x!=='string'||!uuid.test(x))throw Error('INVALID_ID');return x};
const ids=x=>{if(!Array.isArray(x))throw Error('INVALID_IDS');return x.map(id)};
export function createPostgresExecutor({query,resolveTeam,resolveRound}){
 if([query,resolveTeam,resolveRound].some(f=>typeof f!=='function'))throw Error('Invalid database adapter');
 return async ({operation,userId,key,version,hash,payload:p})=>{
 const u=id(userId),k=id(key);let sql,args;
 if(operation==='reconcile'){sql='select fantasy.reconcile_transaction($1,$2) as receipt';args=[u,k]}
 else if(operation==='buy'||operation==='sell'){
 const team=id(p.teamId);
 sql='select fantasy.market_mutate($1,$2,$3,$4,$5,$6,$7) as receipt';args=[u,team,id(p.playerId),operation,version,k,hash];
 }else if(operation==='lineup.save'){
 const team=id(p.teamId),round=id(p.roundId);
 sql='select fantasy.save_lineup($1,$2,$3,$4::uuid[],$5::uuid[],$6,$7,$8,$9) as receipt';args=[u,team,round,ids(p.starters),ids(p.reserves),id(p.captain),version,k,hash];
 }else if(operation==='league.create'){
 if(version!==0)throw Error('INVALID_INITIAL_VERSION');
 sql='select fantasy.create_league($1,$2,$3,$4::uuid[],$5,$6,$7,$8,$9::jsonb,$10,$11) as receipt';args=[u,p.name,p.mode,ids(p.championships),p.rules.budget,p.rules.maxRoster,p.rules.lineupSize,p.maxTeams,JSON.stringify(p.weights),k,hash];
 }else if(operation==='draft.configure'){
 sql='select fantasy.configure_draft($1,$2,$3::uuid[],$4,$5,$6,$7,$8) as receipt';args=[u,id(p.leagueId),ids(p.teams),p.rounds,p.seconds,version,k,hash];
 }else if(operation==='draft.pick'){
 sql='select fantasy.draft_pick($1,$2,$3,$4,$5,$6,$7) as receipt';args=[u,id(p.leagueId),id(p.teamId),id(p.playerId),version,k,hash];
 }else if(operation==='knockout.configure'){
 sql='select fantasy.configure_knockout($1,$2,$3::uuid[],$4::timestamptz[],$5,$6,$7,$8) as receipt';args=[u,id(p.leagueId),ids(p.seeds),p.dates,p.tieBreak,version,k,hash];
 }else if(operation==='h2h.rounds'){
 sql='select fantasy.initialize_h2h_rounds($1,$2,$3::timestamptz[],$4,$5,$6) as receipt';args=[u,id(p.leagueId),p.dates,version,k,hash];
 }else if(operation==='h2h.configure'){
 sql='select fantasy.configure_h2h($1,$2,$3,$4,$5,$6,$7,$8) as receipt';args=[u,id(p.leagueId),p.win,p.draw,p.loss,version,k,hash];
 }else if(['invite.issue','invite.revoke'].includes(operation)){
 sql='select fantasy.invite_mutate($1,$2,$3,$4,$5,$6,$7,$8) as receipt';args=[u,id(p.leagueId),id(p.inviteeId),operation.slice(7),p.days??null,version,k,hash];
 }else if(operation==='league.join'){
 sql='select fantasy.join_league($1,$2,$3,$4,$5,$6) as receipt';args=[u,id(p.leagueId),p.name,version,k,hash];
 }else if(['community.follow','community.unfollow','community.block','community.unblock','community.report'].includes(operation)){
 sql='select fantasy.social_mutate($1,$2,$3,$4,$5,$6,$7) as receipt';args=[u,id(p.profileId),operation.slice(10),p.reason??null,version,k,hash];
 }else throw Error('UNKNOWN_OPERATION');
 const result=await query(sql,args);
 if(result?.rows?.length!==1||!result.rows[0].receipt)throw Error('INVALID_DATABASE_RECEIPT');
 return result.rows[0].receipt;
 };
}
