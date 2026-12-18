/* Applica i testi/immagini modificati dall'area admin (tabella site_content). Senza rete resta il contenuto statico. */
(()=>{const SB='https://lsyuurxsxyyonjhkcuxe.supabase.co',KEY='sb_publishable_ZOh89MQy_VGH2Dd7WKyNdA__6DMrTP4';
const nodes=document.querySelectorAll('[data-cms],[data-cms-img]');if(!nodes.length)return;
const ctl=new AbortController(),to=setTimeout(()=>ctl.abort(),3000);
fetch(SB+'/rest/v1/site_content?select=key,value',{headers:{apikey:KEY},signal:ctl.signal}).then(r=>r.ok?r.json():[]).catch(()=>[]).then(rows=>{clearTimeout(to);if(!Array.isArray(rows))return;const m=new Map(rows.map(r=>[r.key,r.value]));
for(const n of nodes){const t=n.dataset.cms,i=n.dataset.cmsImg;
if(t&&m.has(t)&&typeof m.get(t)==='string'&&m.get(t).trim())n.textContent=m.get(t);
if(i&&m.has(i)&&/^https:\/\//.test(m.get(i)||'')){n.src=m.get(i);n.removeAttribute('srcset')}}})})();
