import {normalizeApiError} from './api-errors.mjs';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const key=/^[A-Za-z0-9:_-]{1,128}$/;
const validPicks=p=>Array.isArray(p)&&p.length===15&&p.every(x=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===3&&Object.hasOwn(x,'player_id')&&typeof x.player_id==='string'&&uuid.test(x.player_id)&&Object.hasOwn(x,'slot')&&Number.isInteger(x.slot)&&x.slot>=1&&x.slot<=15&&Object.hasOwn(x,'captain')&&typeof x.captain==='boolean')&&new Set(p.map(x=>x.player_id.toLowerCase())).size===15&&new Set(p.map(x=>x.slot)).size===15&&p.filter(x=>x.captain).length===1;
const expectedPrice=v=>Number.isSafeInteger(v)&&v>=1&&v<=100000000;
const schemas={receipt:{command:v=>['purchase','submitLineup'].includes(v),eventKey:key,payload:v=>!!v&&typeof v==='object'&&!Array.isArray(v)},submitLineup:{roundId:uuid,picks:validPicks,eventKey:key},purchase:{tournamentId:uuid,playerId:uuid,eventKey:key,expectedPrice},activateCard:{inventoryId:uuid,lineupId:uuid,playerId:uuid,eventKey:key}};
const reply=(status,code)=>({status,body:{code}});
export function createGateway({verifyToken,commands,consumeQuota=async()=>true,legacyPurchase=false}){
 if(typeof verifyToken!=='function'||!commands)throw new TypeError('INVALID_GATEWAY_CONFIG');
 return async function dispatch({authorization,command,body}={}){
  if(typeof authorization!=='string'||!/^Bearer [^\s]{1,8192}$/.test(authorization))return reply(401,'UNAUTHENTICATED');
  let identity;
  try{identity=await verifyToken(authorization.slice(7));}catch{return reply(503,'AUTH_UNAVAILABLE');}
  if(typeof identity?.id!=='string'||!uuid.test(identity.id))return reply(401,'UNAUTHENTICATED');
  if(!Object.hasOwn(schemas,command)||!Object.hasOwn(commands,command)||typeof commands[command]!=='function')return reply(404,'UNKNOWN_COMMAND');
  try{const allowed=await consumeQuota(identity.id,command);if(allowed===false)return reply(429,'RATE_LIMITED');if(allowed!==true)return reply(503,'QUOTA_UNAVAILABLE');}catch{return reply(503,'QUOTA_UNAVAILABLE');}
  const schema=command==='purchase'&&legacyPurchase?{tournamentId:uuid,playerId:uuid,eventKey:key}:schemas[command];
  if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).length!==Object.keys(schema).length||!Object.entries(schema).every(([k,r])=>Object.hasOwn(body,k)&&(typeof r==='function'?r(body[k]):typeof body[k]==='string'&&r.test(body[k]))))return reply(400,'INVALID_INPUT');
  const input=Object.fromEntries(Object.keys(schema).map(k=>[k,body[k]]));
  if(command==='receipt'){const expected=schemas[input.command];const fields=Object.entries(expected).filter(([k])=>k!=='eventKey');if(Object.keys(input.payload).length!==fields.length||!fields.every(([k,r])=>Object.hasOwn(input.payload,k)&&(typeof r==='function'?r(input.payload[k]):typeof input.payload[k]==='string'&&r.test(input.payload[k]))))return reply(400,'INVALID_INPUT');}
  try{return {status:200,body:{data:await commands[command]({...input,userId:identity.id})}};}
  catch(error){const e=normalizeApiError(error);return reply(e.status,e.code);}
 };
}
