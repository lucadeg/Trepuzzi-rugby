const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function createIdempotentCommands(db){
 if(typeof db?.query!=='function')throw new TypeError('INVALID_DATABASE_CLIENT');
 async function execute(userId,command,eventKey,payload){
  if(typeof eventKey!=='string'||!/^[A-Za-z0-9:_-]{1,128}$/.test(eventKey))throw Error('INVALID_EVENT_KEY');
  if(command==='purchase'&&(!Number.isSafeInteger(payload.expectedPrice)||payload.expectedPrice<1||payload.expectedPrice>100000000))throw Error('INVALID_EXPECTED_PRICE');
  const sql=command==='purchase'?'select fantasy_private.execute_quoted_purchase($1::uuid,$2::text,$3::text,$4::jsonb) as response':'select fantasy_private.execute_request($1::uuid,$2::text,$3::text,$4::jsonb) as response';
  const r=await db.query(sql,[userId,command,eventKey,JSON.stringify(payload)]);
  const data=r.rows?.[0]?.response;
  if(r.rows?.length!==1||!data||typeof data!=='object')throw Error('INVALID_DATABASE_RESULT');
  if(command==='purchase'&&Number.isSafeInteger(data.balance)&&data.balance>=0)return {balance:data.balance};
  if(command==='submitLineup'&&typeof data.id==='string'&&uuid.test(data.id))return {id:data.id};
  throw Error('INVALID_DATABASE_RESULT');
 }
 async function receipt({userId,command,eventKey,payload}){
  if(typeof userId!=='string'||!uuid.test(userId)||!['purchase','submitLineup'].includes(command)||typeof eventKey!=='string'||!/^[A-Za-z0-9:_-]{1,128}$/.test(eventKey)||!payload||typeof payload!=='object'||Array.isArray(payload))throw Error('INVALID_INPUT');
  const r=await db.query('select payload = $4::jsonb as matches, case when payload = $4::jsonb then response else null end as response from fantasy_private.request_receipts where user_id=$1::uuid and command=$2::text and request_key=$3::text',[userId,command,eventKey,JSON.stringify(payload)]);
  if(!Array.isArray(r.rows)||r.rows.length>1)throw Error('INVALID_DATABASE_RESULT');
  if(!r.rows.length)return {status:'NOT_FOUND'};
  const row=r.rows[0];
  if(row.matches===false)return {status:'PAYLOAD_MISMATCH'};
  if(row.matches!==true)throw Error('INVALID_DATABASE_RESULT');
  const data=row.response;
  if(data===null)return {status:'UNAVAILABLE'};
  if(command==='purchase'&&Number.isSafeInteger(data?.balance)&&data.balance>=0)return {status:'COMMITTED',data:{balance:data.balance}};
  if(command==='submitLineup'&&typeof data?.id==='string'&&uuid.test(data.id))return {status:'COMMITTED',data:{id:data.id}};
  throw Error('INVALID_DATABASE_RESULT');
 } return Object.freeze({
  receipt,
  purchase:({userId,eventKey,tournamentId,playerId,expectedPrice})=>execute(userId,'purchase',eventKey,{tournamentId,playerId,expectedPrice}),
  submitLineup:({userId,eventKey,roundId,picks})=>execute(userId,'submitLineup',eventKey,{roundId,picks})
 });
}
