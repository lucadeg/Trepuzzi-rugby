export function createReadExecutor({query,resolveTeam}){
 if(typeof query!=='function'||typeof resolveTeam!=='function')throw Error('Missing read adapters');
 const rows=async(sql,args)=> (await query(sql,args)).rows;
 const num=x=>{const n=Number(x);if(!Number.isSafeInteger(n))throw Error('Unsafe integer');return n};
 return async function read(path,userId){
 switch(path){
 case 'teams':return {items:await rows('select id,name,balance from fantasy.teams where owner_id=$1 order by name',[userId])};
 case 'leagues':return {version:0,championships:await rows('select id,name,season from fantasy.championships order by name,season',[]),items:await rows("select l.id,l.name,l.mode from fantasy.leagues l where l.mode<>'private' or l.owner_id=$1 or exists(select 1 from fantasy.teams t where t.league_id=l.id and t.owner_id=$1) order by l.name",[userId])};
 case 'notifications':return {items:await rows('select id,message,read,created_at as "createdAt" from fantasy.notifications where user_id=$1 order by created_at desc limit 200',[userId])};
 case 'community':{
 const [profile]=await rows('select social_version from fantasy.profiles where user_id=$1',[userId]);if(!profile)throw Error('Profile unavailable');
 return {version:num(profile.social_version),items:await rows('select p.user_id as id,p.display_name as name,p.role,exists(select 1 from fantasy.follows f where f.actor_id=$1 and f.target_id=p.user_id) as following,exists(select 1 from fantasy.blocks b where b.actor_id=$1 and b.target_id=p.user_id) as blocked from fantasy.profiles p where p.user_id<>$1 and not exists(select 1 from fantasy.blocks b where b.actor_id=p.user_id and b.target_id=$1) order by p.display_name,p.user_id limit 200',[userId])};
 }
 case 'players':case 'lineups':case 'standings':{
 const teamId=await resolveTeam(userId);
 const [t]=await rows('select t.id,t.name,t.balance,t.version,t.league_id,l.budget,l.max_roster,l.lineup_size from fantasy.teams t join fantasy.leagues l on l.id=t.league_id where t.id=$1 and t.owner_id=$2',[teamId,userId]);if(!t)throw Error('Team unavailable');
 if(path==='standings')return {items:await rows('select s.team_id as id,t.name,s.points,s.rank from fantasy.league_standings($1) s join fantasy.teams t on t.id=s.team_id order by s.rank,t.id',[t.league_id])};
 const roster=await rows('select p.id,p.display_name as name,r.purchase_price as price from fantasy.roster r join fantasy.players p on p.id=r.player_id where r.team_id=$1 order by p.display_name',[t.id]);
 const data={version:num(t.version),team:{id:t.id,name:t.name,balance:num(t.balance),roster:roster.map(p=>({...p,price:num(p.price)}))},rules:{budget:num(t.budget),maxRoster:num(t.max_roster),lineupSize:num(t.lineup_size)},names:Object.fromEntries(roster.map(p=>[p.id,p.name]))};
 if(path==='lineups'){const [round]=await rows('select id from fantasy.rounds where league_id=$1 and locks_at>clock_timestamp() order by locks_at,number limit 1',[t.league_id]);data.team.roundId=round?.id??null;}
 if(path==='players')data.players=(await rows('select p.id,p.display_name as name,p.price from fantasy.players p where (p.active and exists(select 1 from fantasy.league_championships c where c.league_id=$1 and c.championship_id=p.championship_id)) or exists(select 1 from fantasy.roster r where r.team_id=$2 and r.player_id=p.id) order by p.display_name,p.id',[t.league_id,t.id])).map(p=>({...p,price:num(p.price)}));
 return data;
 }
 default:throw Error('Unknown read route');
 }
 };
}
