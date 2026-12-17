export function createScheduledMatchAdapters({registryQuery,profileQuery}){
 if(typeof registryQuery!=='function'||typeof profileQuery!=='function')throw Error('REGISTRY_ADAPTER_REQUIRED');
 return Object.freeze({
 async listOpponents(actor){
 const r=await profileQuery("select b.user_id as id,b.display_name as name from fantasy.profiles b where b.user_id<>$1 and exists(select 1 from fantasy.follows f where f.actor_id=$1 and f.target_id=b.user_id) and exists(select 1 from fantasy.follows f where f.actor_id=b.user_id and f.target_id=$1) and not exists(select 1 from fantasy.blocks x where (x.actor_id=$1 and x.target_id=b.user_id) or (x.actor_id=b.user_id and x.target_id=$1)) order by b.display_name,b.user_id limit 100",[actor]);
 return r.rows;
 },
 async listFixtures(now){
 const r=await registryQuery("select m.id,m.kickoff,h.name as home,a.name as away from public.sport_match_registry m join public.sport_seasons s on s.id=m.season_id join public.sport_competitions c on c.id=s.competition_id join public.sport_clubs h on h.id=m.home_club_id join public.sport_clubs a on a.id=m.away_club_id where m.status='scheduled' and m.kickoff>$1 and m.kickoff<=$2 and c.verified and c.format='xv' and h.verified and a.verified order by m.kickoff,m.id limit 100",[new Date(now).toISOString(),new Date(now+604800000).toISOString()]);
 return r.rows;
 },
 async eligiblePublicOpponent(actor,opponent){
 const r=await profileQuery("select exists(select 1 from fantasy.profiles a join fantasy.profiles b on b.user_id=$2 where a.user_id=$1 and a.user_id<>b.user_id and not exists(select 1 from fantasy.blocks x where (x.actor_id=$1 and x.target_id=$2) or (x.actor_id=$2 and x.target_id=$1))) as ok",[actor,opponent]);return r?.rows?.[0]?.ok===true;
 },
 async eligibleOpponent(actor,opponent){
  const r=await profileQuery("select exists(select 1 from fantasy.profiles a join fantasy.profiles b on b.user_id=$2 where a.user_id=$1 and exists(select 1 from fantasy.follows f where f.actor_id=$1 and f.target_id=$2) and exists(select 1 from fantasy.follows f where f.actor_id=$2 and f.target_id=$1) and not exists(select 1 from fantasy.blocks x where (x.actor_id=$1 and x.target_id=$2) or (x.actor_id=$2 and x.target_id=$1))) as ok",[actor,opponent]);return r?.rows?.[0]?.ok===true;
 },
 async loadFixture(id){
  const r=await registryQuery("select m.id,m.status,m.kickoff,m.source_uri as \"sourceUri\",m.home_club_id as \"homeClubId\",m.away_club_id as \"awayClubId\",coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'clubId',l.club_id,'number',l.shirt_number,'starter',l.starter,'verified',p.verified,'eligible',p.fantasy_eligible) order by l.club_id,l.shirt_number) from public.sport_match_lineups l join public.sport_player_registry p on p.id=l.player_id where l.match_id=m.id),'[]'::jsonb) as players from public.sport_match_registry m join public.sport_seasons s on s.id=m.season_id join public.sport_competitions c on c.id=s.competition_id join public.sport_clubs h on h.id=m.home_club_id join public.sport_clubs a on a.id=m.away_club_id where m.id=$1 and c.verified and c.format='xv' and h.verified and a.verified",[id]);
  const f=r?.rows?.[0];if(!f||!Array.isArray(f.players)||f.players.some(p=>![f.homeClubId,f.awayClubId].includes(p.clubId)))return null;
  return {id:f.id,status:f.status,kickoff:new Date(f.kickoff).getTime(),sourceUri:f.sourceUri,home:{clubId:f.homeClubId,players:f.players.filter(p=>p.clubId===f.homeClubId)},away:{clubId:f.awayClubId,players:f.players.filter(p=>p.clubId===f.awayClubId)}};
 }
 });
}
