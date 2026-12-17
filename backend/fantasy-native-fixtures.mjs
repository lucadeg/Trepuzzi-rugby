import {randomUUID as uuid} from 'node:crypto';
export function createNativeFixtures(client){
 const q=(sql,args=[])=>client.query(sql,args);
 return async function prepare(kind){
 if(!['double-pick','pick-timeout','lineup-scoring','join-configure','social-block','market-lineup'].includes(kind))throw Error('unknown fixture');
 const identity=(await q('select current_database() as db')).rows[0];
 if(!/^fantasy_qa_[a-z0-9_]+$/.test(identity.db))throw Error('QA database required');
 await q('begin');
 try{
 const users=[uuid(),uuid(),uuid()];
 for(const u of users){await q('insert into auth.users(id) values($1)',[u]);await q("insert into fantasy.profiles(user_id,display_name,role) values($1,'QA User','fan')",[u]);}
 const [user,b,joiner]=users;
 let f;
 if(kind==='social-block'){
 await q('insert into fantasy.follows(actor_id,target_id) values($1,$2),($2,$1)',[user,b]);
 f={a:user,b,versionA:0,versionB:0};
 }else{
 const league=uuid(),champ=uuid(),teams=[uuid(),uuid()],players=[uuid(),uuid(),uuid(),uuid()],team=teams[0],player=players[0],round=uuid();
 const draft=['double-pick','pick-timeout','join-configure'].includes(kind);
 await q("insert into fantasy.championships(id,name,season,source_url) values($1,$2,'2026','https://example.invalid')",[champ,'QA '+champ]);
 await q("insert into fantasy.leagues(id,owner_id,name,mode,budget,max_roster,lineup_size,max_teams,weights) values($1,$2,'QA League',$3,100,2,1,10,$4::jsonb)",[league,user,draft?'draft':'classic',JSON.stringify({try:5,conversion:2,penalty:3,dropGoal:3,yellowCard:-2,redCard:-5,tackle:1,assist:2})]);
 await q('insert into fantasy.league_championships values($1,$2)',[league,champ]);
 for(let i=0;i<2;i++)await q("insert into fantasy.teams(id,league_id,owner_id,name,balance) values($1,$2,$3,'QA Team',100)",[teams[i],league,users[i]]);
 for(let i=0;i<4;i++)await q("insert into fantasy.players(id,championship_id,display_name,source_key,price,active) values($1,$2,'QA Player',$3,$4,true)",[players[i],champ,uuid(),10+i]);
 f={league,team,user,player,teams,owner:user,joiner,rounds:2,version:0,nextPick:1,balance:100};
 if(draft&&kind!=='join-configure'){
 await q('select fantasy.configure_draft($1,$2,$3::uuid[],2,3600,0,$4,$5)',[user,league,teams,uuid(),'a'.repeat(64)]);
 if(kind==='pick-timeout')await q("update fantasy.draft_config set deadline=clock_timestamp()-interval '1 second' where league_id=$1",[league]);
 }else if(!draft){
 await q("insert into fantasy.rounds(id,league_id,number,locks_at) values($1,$2,1,clock_timestamp()+interval '1 day')",[round,league]);
 await q("select fantasy.market_mutate($1,$2,$3,'buy',0,$4,$5)",[user,team,player,uuid(),'a'.repeat(64)]);
 Object.assign(f,{round,starters:[player],reserves:[],captain:player,version:1,balance:90,price:10});
 if(kind==='lineup-scoring'){
 await q('select fantasy.save_lineup($1,$2,$3,$4::uuid[],$5::uuid[],$6,1,$7,$8)',[user,team,round,[player],[],player,uuid(),'a'.repeat(64)]);
 const fixture=uuid();
 await q("insert into fantasy.fixtures(id,round_id,source_key,starts_at) values($1,$2,$3,clock_timestamp())",[fixture,round,uuid()]);
 await q("insert into fantasy.sport_events(fixture_id,player_id,source_key,event_type,quantity) values($1,$2,$3,'try',2)",[fixture,player,uuid()]);
 await q("update fantasy.rounds set locks_at=clock_timestamp()-interval '1 second' where id=$1",[round]);
 f.version=2;f.expectedScores=teams.map(id=>({team_id:id,points:id===team?'10':'0'})).sort((a,b)=>a.team_id.localeCompare(b.team_id));
 }
 }
 }
 await q('commit');return f;
 }catch(e){await q('rollback');throw e;}
 };
}
