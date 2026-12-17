import {buildStandings} from './fantasy-standings.mjs';
export function createReadExecutor({query,resolveTeam}){
 if(typeof query!=='function'||typeof resolveTeam!=='function')throw Error('Missing read adapters');
 const rows=async(sql,args)=> (await query(sql,args)).rows;
 const num=x=>{const n=Number(x);if(!Number.isSafeInteger(n))throw Error('Unsafe integer');return n};
 return async function read(path,userId,selection={}){
 switch(path){
 case 'teams':return {items:await rows('select id,name,balance from fantasy.teams where owner_id=$1 order by name',[userId])};
 case 'leagues':{const championships=await rows('select id,name,season from fantasy.championships order by name,season',[]);const items=await rows("select l.id,l.name,l.mode,l.version,l.budget,l.max_teams as \"maxTeams\",l.owner_id=$1 as \"isOwner\",exists(select 1 from fantasy.teams t where t.league_id=l.id and t.owner_id=$1) as enrolled,exists(select 1 from fantasy.league_invites i where i.league_id=l.id and i.invitee_id=$1 and i.revoked_at is null and i.consumed_at is null and i.expires_at>clock_timestamp()) as invited,not exists(select 1 from fantasy.rounds r where r.league_id=l.id and r.locks_at<=clock_timestamp()) as \"registrationOpen\",(select count(*) from fantasy.teams t where t.league_id=l.id) as participants,array(select c.championship_id from fantasy.league_championships c where c.league_id=l.id order by c.championship_id) as \"championshipIds\" from fantasy.leagues l where l.mode<>'private' or l.owner_id=$1 or exists(select 1 from fantasy.teams t where t.league_id=l.id and t.owner_id=$1) or exists(select 1 from fantasy.league_invites i where i.league_id=l.id and i.invitee_id=$1 and i.revoked_at is null and i.consumed_at is null and i.expires_at>clock_timestamp()) order by l.name,l.id",[userId]);return {version:0,championships,items:items.map(x=>({...x,version:num(x.version),budget:num(x.budget),maxTeams:num(x.maxTeams),participants:num(x.participants)}))}}
 case 'league-admin':{
 const [league]=await rows("select id,name,version from fantasy.leagues where id=$1 and owner_id=$2 and mode='private'",[selection.leagueId,userId]);if(!league)throw Error('League unavailable');
 const invites=await rows("select i.invitee_id as id,p.display_name as name,i.expires_at as \"expiresAt\",case when i.consumed_at is not null then 'consumed' when i.revoked_at is not null then 'revoked' when i.expires_at<=clock_timestamp() then 'expired' else 'active' end as status from fantasy.league_invites i join fantasy.profiles p on p.user_id=i.invitee_id where i.league_id=$1 order by p.display_name,i.invitee_id",[league.id]);
 const candidates=await rows("select p.user_id as id,p.display_name as name from fantasy.profiles p where p.user_id<>$1 and not exists(select 1 from fantasy.blocks b where (b.actor_id=$1 and b.target_id=p.user_id) or (b.actor_id=p.user_id and b.target_id=$1)) and not exists(select 1 from fantasy.teams t where t.league_id=$2 and t.owner_id=p.user_id) order by p.display_name,p.user_id limit 200",[userId,league.id]);
 const participants=await rows('select t.id,t.name,p.display_name as owner from fantasy.teams t join fantasy.profiles p on p.user_id=t.owner_id where t.league_id=$1 order by t.name,t.id',[league.id]);
 return {league:{...league,version:num(league.version)},invites,candidates,participants};
 }
 case 'notifications':return {items:await rows('select id,message,read,created_at as "createdAt" from fantasy.notifications where user_id=$1 order by created_at desc limit 200',[userId])};
 case 'community':{
 const [profile]=await rows('select social_version from fantasy.profiles where user_id=$1',[userId]);if(!profile)throw Error('Profile unavailable');
 return {version:num(profile.social_version),items:await rows('select p.user_id as id,p.display_name as name,p.role,exists(select 1 from fantasy.follows f where f.actor_id=$1 and f.target_id=p.user_id) as following,exists(select 1 from fantasy.blocks b where b.actor_id=$1 and b.target_id=p.user_id) as blocked from fantasy.profiles p where p.user_id<>$1 and not exists(select 1 from fantasy.blocks b where b.actor_id=p.user_id and b.target_id=$1) order by p.display_name,p.user_id limit 200',[userId])};
 }
 case 'players':case 'lineups':case 'standings':{
 const teams=await rows('select id,name from fantasy.teams where owner_id=$1 order by name,id',[userId]);
 const teamId=selection.teamId??await resolveTeam(userId)??teams[0]?.id;
 if(!teamId)return {teams,team:null,items:[]};
 const [t]=await rows('select t.id,t.name,t.balance,t.version,t.league_id,l.budget,l.max_roster,l.lineup_size from fantasy.teams t join fantasy.leagues l on l.id=t.league_id where t.id=$1 and t.owner_id=$2',[teamId,userId]);if(!t)throw Error('Team unavailable');
 if(path==='standings'){const competitors=await rows('select id,name from fantasy.teams where league_id=$1 order by id',[t.league_id]);const rounds=await rows('select id,number from fantasy.rounds where league_id=$1 order by number,id',[t.league_id]);const scores=await rows('select s.team_id as "teamId",s.round_id as "roundId",s.points from fantasy.team_scores s join fantasy.teams t on t.id=s.team_id join fantasy.rounds r on r.id=s.round_id where t.league_id=$1 and r.league_id=$1 order by r.number,t.id',[t.league_id]);return {teams,team:{id:t.id,name:t.name},...buildStandings(competitors,rounds,scores,t.id)}}
 const roster=await rows('select p.id,p.display_name as name,r.purchase_price as price from fantasy.roster r join fantasy.players p on p.id=r.player_id where r.team_id=$1 order by p.display_name',[t.id]);
 const data={teams,version:num(t.version),team:{id:t.id,name:t.name,balance:num(t.balance),roster:roster.map(p=>({...p,price:num(p.price)}))},rules:{budget:num(t.budget),maxRoster:num(t.max_roster),lineupSize:num(t.lineup_size)},names:Object.fromEntries(roster.map(p=>[p.id,p.name]))};
 if(path==='lineups'){data.rounds=await rows('select id,number,locks_at as "locksAt",locks_at>clock_timestamp() as open from fantasy.rounds where league_id=$1 order by number,id',[t.league_id]);const round=selection.roundId?data.rounds.find(r=>r.id===selection.roundId):data.rounds.find(r=>r.open)??data.rounds.at(-1);if(selection.roundId&&!round)throw Error('Round unavailable');data.team.roundId=round?.id??null;data.roundOpen=round?.open===true;data.lineup=null;if(round){const members=await rows('select m.player_id as id,m.starter,m.captain from fantasy.lineups l join fantasy.lineup_members m on m.lineup_id=l.id where l.team_id=$1 and l.round_id=$2 order by m.player_id',[t.id,round.id]);if(members.length)data.lineup={starters:members.filter(m=>m.starter).map(m=>m.id),reserves:members.filter(m=>!m.starter).map(m=>m.id),captain:members.find(m=>m.captain)?.id??null}}}
 if(path==='players')data.players=(await rows('select p.id,p.display_name as name,p.price from fantasy.players p where (p.active and exists(select 1 from fantasy.league_championships c where c.league_id=$1 and c.championship_id=p.championship_id)) or exists(select 1 from fantasy.roster r where r.team_id=$2 and r.player_id=p.id) order by p.display_name,p.id',[t.league_id,t.id])).map(p=>({...p,price:num(p.price)}));
 return data;
 }
 default:throw Error('Unknown read route');
 }
 };
}
