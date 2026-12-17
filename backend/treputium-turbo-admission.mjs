export function createTurboAdmissionAdapter({query}){
 if(typeof query!=='function')throw Error('QUERY_REQUIRED');
 const value=async(sql,args)=>(await query(sql,args))?.rows?.[0]?.value;
 return Object.freeze({
  async admit(actor,category,id){const r=await value('select treputium.admit_match($1::uuid,$2::text,$3::text) as value',[actor,category,id]);if(typeof r?.allowed!=='boolean')throw Error('INVALID_ADMISSION_RECEIPT');return r},
  async hasAdmission(actor,category,id){const r=await value('select treputium.has_admission($1::uuid,$2::text,$3::text) as value',[actor,category,id]);if(typeof r!=='boolean')throw Error('INVALID_ADMISSION_RECEIPT');return r}
 });
}
