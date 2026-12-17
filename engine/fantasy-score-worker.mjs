import {persistRoundProjection} from './fantasy-score-persistence.mjs';
export async function runScoreBatch(db,{limit=10}={}){
 if(!Number.isInteger(limit)||limit<1||limit>100)throw Error('INVALID_BATCH_LIMIT');
 const {rows}=await db.query('select * from fantasy_private.pending_score_rounds($1::integer)',[limit]);
 const outcomes=[];
 for(const row of rows){
  try{
   const result=await persistRoundProjection(db,row.round_id);
   const ack=await db.query('select fantasy_private.ack_score_round($1::uuid,$2::bigint,$3::text) as acknowledged',[row.round_id,row.generation,result.sourceDigest]);
   outcomes.push({roundId:row.round_id,status:ack.rows[0].acknowledged?'processed':'pending',revision:result.revision});
  }catch(error){outcomes.push({roundId:row.round_id,status:'failed',code:error.code||'PROJECTION_FAILED'});}
 }
 return outcomes;
}
