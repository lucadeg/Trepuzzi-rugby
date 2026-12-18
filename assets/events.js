'use strict';(()=>{
const SB='https://lsyuurxsxyyonjhkcuxe.supabase.co',KEY='sb_publishable_ZOh89MQy_VGH2Dd7WKyNdA__6DMrTP4';
const list=document.getElementById('ev-list'),status=document.getElementById('ev-status');if(!list)return;
const fmt=new Intl.DateTimeFormat('it-IT',{weekday:'long',day:'numeric',month:'long',year:'numeric',hour:'2-digit',minute:'2-digit'});
const ics=ev=>{const d=new Date(ev.starts_at),z=x=>x.toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,''),esc=t=>String(t||'').replace(/\\/g,'\\\\').replace(/[,;]/g,m=>'\\'+m).replace(/\r?\n/g,'\\n');
return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Trepuzzi Rugby//Eventi//IT','BEGIN:VEVENT','UID:'+ev.id+'@trepuzzi-rugby','DTSTAMP:'+z(new Date()),'DTSTART:'+z(d),'DURATION:PT2H','SUMMARY:'+esc(ev.title),'DESCRIPTION:'+esc(ev.description),'END:VEVENT','END:VCALENDAR'].join('\r\n')};
async function load(){
  try{
    const ctl=new AbortController(),to=setTimeout(()=>ctl.abort(),4000);
    const r=await fetch(SB+'/rest/v1/events?select=id,title,starts_at,description&published=eq.true&starts_at=gte.'+encodeURIComponent(new Date(Date.now()-3600e3).toISOString())+'&order=starts_at.asc&limit=30',{headers:{apikey:KEY},signal:ctl.signal});
    clearTimeout(to);if(!r.ok)throw 0;const rows=await r.json();
    if(!Array.isArray(rows)||!rows.length){status.textContent='Nessun evento in programma al momento: segui i canali ufficiali per gli aggiornamenti.';return}
    list.replaceChildren();const ld=[];
    for(const ev of rows){
      const a=document.createElement('article'),h=document.createElement('h3'),t=document.createElement('p'),b=document.createElement('button');
      h.textContent=ev.title;t.textContent=fmt.format(new Date(ev.starts_at));
      b.type='button';b.textContent='Aggiungi al calendario';b.setAttribute('aria-label','Aggiungi al calendario: '+ev.title);
      b.onclick=()=>{const u=URL.createObjectURL(new Blob([ics(ev)],{type:'text/calendar'})),l=document.createElement('a');l.href=u;l.download='evento-trepuzzi.ics';document.body.append(l);l.click();l.remove();setTimeout(()=>URL.revokeObjectURL(u),1000)};
      a.append(h,t);if(ev.description){const d=document.createElement('p');d.textContent=ev.description;a.append(d)}a.append(b);list.append(a);
      ld.push({'@type':'Event',name:ev.title,startDate:ev.starts_at,description:ev.description||undefined,eventAttendanceMode:'https://schema.org/OfflineEventAttendanceMode',organizer:{'@type':'SportsOrganization',name:'Salento XV Trepuzzi Rugby ASD'}});
    }
    const s=document.createElement('script');s.type='application/ld+json';s.textContent=JSON.stringify({'@context':'https://schema.org','@graph':ld});document.head.append(s);
    status.textContent=rows.length+' eventi in programma';
  }catch{status.textContent=''}
}
load();
})();
