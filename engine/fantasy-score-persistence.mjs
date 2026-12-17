import {projectRound} from './fantasy-round-projection.mjs';
export async function persistRoundProjection(db,roundId){
 const input=(await db.query('select fantasy_private.round_projection_input($1::uuid) as data',[roundId])).rows[0].data;
 const projection=projectRound(input);
 const revision=(await db.query('select fantasy_private.store_round_projection($1::uuid,$2::jsonb,$3::text,$4::jsonb)::text as revision',[roundId,JSON.stringify(input),projection.sourceDigest,JSON.stringify(projection.results)])).rows[0].revision;
 return {roundId,revision,sourceDigest:projection.sourceDigest};
}
