export const categories=Object.freeze(['fantasy','turbo','academy','community']);
export const FREE_MATCHES=10;
export const plans=Object.freeze([...categories,'all-access'].flatMap(category=>['month','year'].map(interval=>Object.freeze({slug:'treputium-'+category+'-'+interval,category,interval,currency:'EUR',priceCents:category==='all-access'?(interval==='month'?2999:28790):(interval==='month'?999:9590)}))));
export function entitlement(category,subscriptions,now=Date.now()){
 if(!categories.includes(category)||!Array.isArray(subscriptions)||!Number.isFinite(now))return false;
 return subscriptions.some(s=>s?.status==='active'&&typeof s.periodEnd==='string'&&Date.parse(s.periodEnd)>now&&plans.some(p=>p.slug===s.slug&&(p.category===category||p.category==='all-access')));
}
