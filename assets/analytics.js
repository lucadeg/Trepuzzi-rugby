/* Statistiche di visita anonime e senza cookie: nessun IP, nessun dato personale. Rispetta Do Not Track / Global Privacy Control. */
(()=>{try{
if(navigator.doNotTrack==='1'||navigator.globalPrivacyControl)return;
const h=location.hostname;if(h==='localhost'||h==='127.0.0.1'||/\/admin\//.test(location.pathname))return;
const SB='https://lsyuurxsxyyonjhkcuxe.supabase.co',KEY='sb_publishable_ZOh89MQy_VGH2Dd7WKyNdA__6DMrTP4';
let sid;try{sid=sessionStorage.getItem('tz-sid');if(!sid){sid=[...crypto.getRandomValues(new Uint8Array(12))].map(b=>(b%36).toString(36)).join('');sessionStorage.setItem('tz-sid',sid)}}catch{sid=Math.random().toString(36).slice(2,14).padEnd(12,'0')}
let ref=null;try{if(document.referrer){const u=new URL(document.referrer);if(u.hostname!==h)ref=u.hostname.slice(0,100)}}catch{}
const w=innerWidth,device=w<700?'mobile':w<1100?'tablet':'desktop';
const path=location.pathname.replace(/[^A-Za-z0-9/_.~%-]/g,'').slice(0,200)||'/';
fetch(SB+'/rest/v1/page_views',{method:'POST',keepalive:true,headers:{apikey:KEY,'Content-Type':'application/json',Prefer:'return=minimal'},body:JSON.stringify({session_id:sid,path:path.startsWith('/')?path:'/'+path,referrer_host:ref,device})}).catch(()=>{})
}catch{}})();
