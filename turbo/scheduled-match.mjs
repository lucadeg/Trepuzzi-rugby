import {randomBytes} from 'node:crypto';
import {initializeMatch} from './match.mjs';
import {createSnapshot,restoreSnapshot} from './snapshot.mjs';
import {XV,validatePositions} from './positions.mjs';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function roster(side){
 if(!side||!uuid.test(side.clubId??'')||!Array.isArray(side.players)||side.players.length<15||side.players.length>23)throw Error('ROSTER_UNAVAILABLE');
 const players=[...side.players].sort((a,b)=>a.number-b.number);
 if(new Set(players.map(p=>p.id)).size!==players.length||new Set(players.map(p=>p.number)).size!==players.length||players.some(p=>!uuid.test(p.id??'')||p.verified!==true||p.eligible!==true||!Number.isInteger(p.number)||p.number<1||p.number>23||p.starter!==(p.number<=15)))throw Error('ROSTER_UNAVAILABLE');
 const active=players.filter(p=>p.starter);if(active.length!==15||active.some((p,i)=>p.number!==i+1))throw Error('ROSTER_UNAVAILABLE');
 return {players,active,bench:players.filter(p=>!p.starter)};
}
export class ScheduledMatchService{
 constructor(store,{loadFixture,eligibleOpponent,listFixtures,listOpponents,clock=Date.now,entropy=()=>randomBytes(24).toString('hex')}={}){
  if(typeof loadFixture!=='function'||typeof eligibleOpponent!=='function')throw Error('SCHEDULED_MATCH_ADAPTER_REQUIRED');
  this.listFixtures=listFixtures;this.listOpponents=listOpponents;this.store=store;this.loadFixture=loadFixture;this.eligibleOpponent=eligibleOpponent;this.clock=clock;this.entropy=entropy;
 }
 async options(actor){
 if(!uuid.test(actor)||typeof this.listFixtures!=='function'||typeof this.listOpponents!=='function')throw Error('OPTIONS_UNAVAILABLE');
 const [candidates,opponents]=await Promise.all([this.listFixtures(this.clock()),this.listOpponents(actor)]);
 const fixtures=[];
 for(const item of candidates){const f=await this.loadFixture(item.id);try{if(!f||f.status!=='scheduled'||f.kickoff<=this.clock()||f.kickoff>this.clock()+604800000||!f.sourceUri?.startsWith('https://'))continue;const h=roster(f.home),a=roster(f.away);if(f.home.clubId===f.away.clubId||new Set([...h.players,...a.players].map(p=>p.id)).size!==h.players.length+a.players.length)continue;fixtures.push({id:f.id,kickoff:f.kickoff,home:item.home,away:item.away})}catch(e){if(e.message!=='ROSTER_UNAVAILABLE')throw e}}
 return {fixtures,opponents};
 }
 async create(actor,{fixtureId,opponentId,side,requestId}){
  if(![actor,fixtureId,opponentId,requestId].every(v=>uuid.test(v??''))||actor===opponentId||!['home','away'].includes(side))throw Error('INVALID_REQUEST');
  const existing=this.store.findChallenge(actor,requestId);
  if(existing){if(existing.fixtureId!==fixtureId||existing.opponentId!==opponentId||existing.side!==side)throw Error('REQUEST_CONFLICT');return {matchId:existing.matchId,replayed:true}}
  if(await this.eligibleOpponent(actor,opponentId)!==true)throw Error('FORBIDDEN');
  const prepared=await this.prepare(actor,{fixtureId,opponentId,side,requestId});
  return this.store.createChallenge(prepared);
 }
 async prepare(actor,{fixtureId,opponentId,side,requestId}){
  if(![actor,fixtureId,opponentId,requestId].every(v=>uuid.test(v??''))||actor===opponentId||!['home','away'].includes(side))throw Error('INVALID_REQUEST');
  const fixture=await this.loadFixture(fixtureId);
  const now=this.clock();
  if(!fixture||fixture.id!==fixtureId||fixture.status!=='scheduled'||!Number.isSafeInteger(fixture.kickoff)||fixture.kickoff<=now||fixture.kickoff>now+7*86400000||typeof fixture.sourceUri!=='string'||!fixture.sourceUri.startsWith('https://'))throw Error('FIXTURE_UNAVAILABLE');
  const home=roster(fixture.home),away=roster(fixture.away);
  if(fixture.home.clubId===fixture.away.clubId||new Set([...home.players,...away.players].map(p=>p.id)).size!==home.players.length+away.players.length)throw Error('ROSTER_UNAVAILABLE');
  const id=this.entropy();if(!/^[a-f0-9]{48}$/.test(id))throw Error('INVALID_MATCH_ID');
  const state=initializeMatch({matchId:id,participants:[actor,opponentId],start:fixture.kickoff,end:fixture.kickoff+4800000});
  state.fixtureId=fixtureId;state.sourceUri=fixture.sourceUri;
  for(const [owner,r] of [[actor,side==='home'?home:away],[opponentId,side==='home'?away:home]]){
   const teamId=JSON.stringify([owner,'team']),targetId=p=>JSON.stringify([owner,'player',p.id]);
   state.targets[teamId]={ownerId:owner,kind:'team'};
   for(const p of r.players){const roles=p.starter?[XV[p.number-1]]:[];state.targets[targetId(p)]={ownerId:owner,kind:'player',teamId,providerPlayerId:p.id,roles,frontRow:roles.some(v=>XV.slice(0,3).includes(v))}}
   const active=r.active.map(targetId),profiles=Object.fromEntries(active.map(id=>[id,state.targets[id]]));validatePositions(active,profiles);
   state.rosters[owner]={active,bench:r.bench.map(targetId),eligible:r.players.map(targetId),captainId:null,reserveCardId:null};
  }
  return {actor,requestId,fixtureId,opponentId,side,matchId:id,snapshot:createSnapshot(state)};
 }
}
