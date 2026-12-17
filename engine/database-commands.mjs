export function createDatabaseCommands(db){
 if(typeof db?.query!=='function')throw new TypeError('INVALID_DATABASE_CLIENT');
 return Object.freeze({
  async purchase({tournamentId,userId,playerId,eventKey}){
   const result=await db.query('select fantasy_private.purchase_player($1::uuid,$2::uuid,$3::uuid,$4::text) as balance',[tournamentId,userId,playerId,eventKey]);
   const balance=Number(result.rows?.[0]?.balance);
   if(result.rows?.length!==1||result.rows[0].balance==null||!Number.isSafeInteger(balance)||balance<0)throw Error('INVALID_DATABASE_RESULT');
   return {balance};
  },
  async submitLineup({roundId,userId,picks}){
   const result=await db.query('select fantasy_private.submit_lineup($1::uuid,$2::uuid,$3::jsonb) as id',[roundId,userId,JSON.stringify(picks)]);
   const id=result.rows?.[0]?.id;
   if(result.rows?.length!==1||typeof id!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id))throw Error('INVALID_DATABASE_RESULT');
   return {id};
  }
 });
}
