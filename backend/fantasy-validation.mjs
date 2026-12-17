const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);
const shape=(x,keys)=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const int=(x,min,max)=>Number.isSafeInteger(x)&&x>=min&&x<=max;
const ids=x=>Array.isArray(x)&&x.length<=1000&&x.every(uuid)&&new Set(x.map(v=>v.toLowerCase())).size===x.length;
const name=x=>typeof x==='string'&&x.trim()===x&&x.length>=3&&x.length<=80;
const events=['try','conversion','penalty','dropGoal','yellowCard','redCard','tackle','assist'];
export function validPayload(op,p){
 switch(op){
 case 'draft.configure':return shape(p,['leagueId','teams','rounds','seconds'])&&uuid(p.leagueId)&&ids(p.teams)&&p.teams.length>=2&&p.teams.length<=64&&int(p.rounds,1,1000)&&int(p.seconds,15,3600);
 case 'draft.pick':return shape(p,['leagueId','teamId','playerId'])&&uuid(p.leagueId)&&uuid(p.teamId)&&uuid(p.playerId);
 case 'buy':case 'sell':return shape(p,['teamId','playerId'])&&uuid(p.teamId)&&uuid(p.playerId);
 case 'lineup.save':return shape(p,['teamId','roundId','starters','reserves','captain'])&&uuid(p.teamId)&&uuid(p.roundId)&&ids(p.starters)&&ids(p.reserves)&&ids([...p.starters,...p.reserves])&&uuid(p.captain)&&p.starters.includes(p.captain);
 case 'knockout.configure':return shape(p,['leagueId','seeds','dates','tieBreak'])&&uuid(p.leagueId)&&ids(p.seeds)&&p.seeds.length>=2&&p.seeds.length<=64&&['manual','higher-seed'].includes(p.tieBreak)&&Array.isArray(p.dates)&&p.dates.length===Math.ceil(Math.log2(p.seeds.length))&&p.dates.every((d,i)=>typeof d==='string'&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString()===d&&(i===0||d>p.dates[i-1]));
 case 'h2h.rounds':return shape(p,['leagueId','dates'])&&uuid(p.leagueId)&&Array.isArray(p.dates)&&p.dates.length>=1&&p.dates.length<=63&&p.dates.every((d,i)=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString()===d&&(i===0||d>p.dates[i-1]));
 case 'h2h.configure':return shape(p,['leagueId','win','draw','loss'])&&uuid(p.leagueId)&&[p.win,p.draw,p.loss].every(v=>int(v,0,100))&&p.win>p.draw&&p.draw>=p.loss;
 case 'invite.issue':return shape(p,['leagueId','inviteeId','days'])&&uuid(p.leagueId)&&uuid(p.inviteeId)&&int(p.days,1,30);
 case 'invite.revoke':return shape(p,['leagueId','inviteeId'])&&uuid(p.leagueId)&&uuid(p.inviteeId);
 case 'league.join':return shape(p,['leagueId','name'])&&uuid(p.leagueId)&&name(p.name);
 case 'league.create':return shape(p,['name','mode','championships','rules','maxTeams','weights'])&&name(p.name)&&['classic','draft','head-to-head','season','knockout','weekly','private'].includes(p.mode)&&ids(p.championships)&&p.championships.length>0&&shape(p.rules,['budget','maxRoster','lineupSize'])&&int(p.rules.budget,0,Number.MAX_SAFE_INTEGER)&&int(p.rules.maxRoster,1,1000)&&int(p.rules.lineupSize,1,p.rules.maxRoster)&&int(p.maxTeams,2,1000)&&shape(p.weights,events)&&events.every(k=>int(p.weights[k],-1000,1000));
 case 'community.follow':case 'community.unfollow':case 'community.block':case 'community.unblock':return shape(p,['profileId'])&&uuid(p.profileId);
 case 'community.report':return shape(p,['profileId','reason'])&&uuid(p.profileId)&&['spam','abuse','impersonation'].includes(p.reason);
 default:return false;
 }
}
