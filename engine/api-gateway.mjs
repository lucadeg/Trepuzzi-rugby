import {normalizeApiError} from './api-errors.mjs';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const key=/^[A-Za-z0-9:_-]{1,128}$/;
const schemas={purchase:{tournamentId:uuid,playerId:uuid,eventKey:key},activateCard:{inventoryId:uuid,lineupId:uuid,playerId:uuid,eventKey:key}};
const reply=(status,code)=>({status,body:{code}});
export function createGateway({verifyToken,commands}){
 if(typeof verifyToken!=='function'||!commands)throw new TypeError('INVALID_GATEWAY_CONFIG');
 return async function dispatch({authorization,command,body}={}){
  if(typeof authorization!=='string'||!/^Bearer [^\s]{1,8192}$/.test(authorization))return reply(401,'UNAUTHENTICATED');
  let identity;
  try{identity=await verifyToken(authorization.slice(7));}catch{return reply(503,'AUTH_UNAVAILABLE');}
  if(typeof identity?.id!=='string'||!uuid.test(identity.id))return reply(401,'UNAUTHENTICATED');
  if(!Object.hasOwn(schemas,command)||!Object.hasOwn(commands,command)||typeof commands[command]!=='function')return reply(404,'UNKNOWN_COMMAND');
  const schema=schemas[command];
  if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).length!==Object.keys(schema).length||!Object.entries(schema).every(([k,r])=>Object.hasOwn(body,k)&&typeof body[k]==='string'&&r.test(body[k])))return reply(400,'INVALID_INPUT');
  const input=Object.fromEntries(Object.keys(schema).map(k=>[k,body[k]]));
  try{return {status:200,body:{data:await commands[command]({...input,userId:identity.id})}};}
  catch(error){const e=normalizeApiError(error);return reply(e.status,e.code);}
 };
}
