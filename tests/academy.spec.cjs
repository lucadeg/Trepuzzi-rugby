const {test,expect}=require('@playwright/test');
const AxeBuilder=require('@axe-core/playwright').default;
const http=require('node:http');
const fs=require('node:fs/promises');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
let server,base,questions;
test.beforeAll(async()=>{
 questions=(await import('../fantasy/academy-catalog.mjs')).QUESTIONS;
 server=http.createServer(async(req,res)=>{
  try{
   const url=new URL(req.url,'http://127.0.0.1');
   const pathname=decodeURIComponent(url.pathname);
   const name=path.resolve(root,'.'+pathname);
   if(!name.startsWith(root+path.sep)||!['/fantasy/','/assets/'].some(p=>pathname.startsWith(p))){res.writeHead(404).end();return}
   const file=pathname.endsWith('/')?path.join(name,'index.html'):name;
   const ext=path.extname(file);const types={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml'};
   const body=await fs.readFile(file);res.writeHead(200,{'Content-Type':types[ext]||'application/octet-stream'}).end(body);
  }catch{res.writeHead(404).end()}
 });
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve)});
 base='http://127.0.0.1:'+server.address().port+'/fantasy/';
});
test.afterAll(async()=>{if(server){server.closeAllConnections();await new Promise(resolve=>server.close(resolve))}});
async function open(page){await page.goto(base+'#academy');await expect(page.getByRole('heading',{name:'Rugby Academy',exact:true}).last()).toBeVisible()}
for(const width of [320,390,1280])test('Academy responsive and navigation '+width,async({page})=>{
 await page.setViewportSize({width,height:900});await open(page);
 await expect(page.locator('.academy-level-cards article')).toHaveCount(5);
 await expect(page.getByRole('link',{name:'Rugby Academy'})).toHaveAttribute('aria-current','page');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBeTruthy();
 await page.getByRole('button',{name:'Studia e inizia'}).click();
 await expect(page.locator('.academy-choices button')).toHaveCount(4);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBeTruthy();
});
test('correct answers unlock level 2 and persist across reload',async({page})=>{
 await open(page);await expect(page.getByRole('button',{name:'Completa il livello precedente'})).toHaveCount(4);
 await page.getByRole('button',{name:'Studia e inizia'}).click();
 for(let i=1;i<=20;i++){
  const prompt=await page.locator('.academy > p').first().textContent();
  const q=questions.find(q=>q.question===prompt);expect(q).toBeTruthy();
  await page.locator('.academy-choices').getByRole('button',{name:q.options[q.correct],exact:true}).click();
  await expect(page.getByRole('heading',{name:'Risposta corretta'})).toBeVisible();
  await expect(page.locator('.academy-choices button:disabled')).toHaveCount(4);
  await page.getByRole('button',{name:i===20?'Risultato':'Prossima domanda',exact:true}).click();
 }
 await expect(page.getByRole('heading',{name:'Livello superato'})).toBeVisible();
 await expect(page.getByText('20/20 · 100%',{exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Torna ai livelli',exact:true}).click();
 await expect(page.getByRole('button',{name:'Studia e inizia'})).toHaveCount(2);
 await page.reload();await expect(page.getByRole('button',{name:'Studia e inizia'})).toHaveCount(2);
});
test('wrong answer explains mistake and supports keyboard focus',async({page})=>{
 await open(page);await page.getByRole('button',{name:'Studia e inizia'}).click();
 const prompt=await page.locator('.academy > p').first().textContent();
 const q=questions.find(q=>q.question===prompt);expect(q).toBeTruthy();
 const wrong=q.options.find((_,i)=>i!==q.correct);
 await page.locator('.academy-choices').getByRole('button',{name:wrong,exact:true}).focus();await page.keyboard.press('Enter');
 await expect(page.getByRole('heading',{name:'Risposta errata'})).toBeVisible();
 await expect(page.getByRole('link',{name:'Consulta la fonte ufficiale'})).toHaveAttribute('href',q.source);
 await expect(page.getByRole('heading',{name:/Domanda 1\/20/})).toBeFocused();
});
test('Academy accessibility home and active quiz',async({page})=>{
 await open(page);
 const audit=async()=>expect((await new AxeBuilder({page}).include('.academy').withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze()).violations).toEqual([]);
 await audit();await page.getByRole('button',{name:'Studia e inizia'}).click();await audit();
});

test('daily challenge has five questions and local result',async({page})=>{
 await open(page);
 await page.getByRole('button',{name:'Avvia quiz giornaliero'}).click();
 for(let i=1;i<=5;i++){
  const prompt=await page.locator('.academy > p').first().textContent();
  const q=questions.find(q=>q.question===prompt);expect(q).toBeTruthy();
  await page.locator('.academy-choices').getByRole('button',{name:q.options[q.correct],exact:true}).click();
  await page.getByRole('button',{name:i===5?'Risultato':'Prossima domanda',exact:true}).click();
 }
 await expect(page.getByRole('heading',{name:'Allenamento completato'})).toBeVisible();
 await expect(page.getByText('5/5 · 100%',{exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Torna ai livelli',exact:true}).click();
 await expect(page.getByRole('button',{name:'Studia e inizia'})).toHaveCount(1);
 await page.reload();await expect(page.getByText('Miglior risultato locale: 5/5',{exact:true})).toBeVisible();
});
test('adaptive review uses real errors from daily training',async({page})=>{
 await open(page);await expect(page.getByRole('button',{name:'Avvia ripasso adattivo'})).toBeDisabled();
 await page.getByRole('button',{name:'Avvia quiz giornaliero'}).click();
 for(let i=1;i<=5;i++){
  const prompt=await page.locator('.academy > p').first().textContent();
  const q=questions.find(q=>q.question===prompt);expect(q).toBeTruthy();
  const wrong=q.options.find((_,index)=>index!==q.correct);
  await page.locator('.academy-choices').getByRole('button',{name:wrong,exact:true}).click();
  await page.getByRole('button',{name:i===5?'Risultato':'Prossima domanda',exact:true}).click();
 }
 await page.getByRole('button',{name:'Torna ai livelli',exact:true}).click();
 await expect(page.getByText('5 quesiti da ripassare.',{exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Avvia ripasso adattivo'}).click();
 await expect(page.getByRole('heading',{name:'Ripasso adattivo · Domanda 1/5'})).toBeVisible();
});
test('weekly challenge and topic statistics',async({page})=>{
 await open(page);
 await page.getByRole('button',{name:'Avvia challenge settimanale'}).click();
 await expect(page.getByRole('heading',{name:'Challenge settimanale · Domanda 1/15'})).toBeVisible();
 await page.getByRole('button',{name:'Abbandona allenamento'}).click();
 await page.getByRole('button',{name:'Statistiche per argomento'}).click();
 await expect(page.getByRole('heading',{name:'Statistiche di allenamento'})).toBeVisible();
 await expect(page.getByText('0/100 quesiti affrontati nei livelli accessibili · 0 da ripassare.',{exact:true})).toBeVisible();
});

test('visual lessons support step navigation and accessible diagrams',async({page})=>{
 await open(page);await page.getByRole('button',{name:'Formazione visiva',exact:true}).click();
 await expect(page.getByRole('button',{name:/Apri lezione:/})).toHaveCount(9);
 await page.getByRole('button',{name:'Apri lezione: Ruck e linee di fuorigioco'}).click();
 await expect(page.getByRole('img',{name:/Ruck e linee di fuorigioco/})).toBeVisible();
 await expect(page.getByRole('button',{name:'Fase precedente'})).toBeDisabled();
 await page.getByRole('button',{name:'Fase successiva'}).click();
 await expect(page.getByText('Fase 2/2',{exact:true})).toBeVisible();
 await expect(page.getByRole('button',{name:'Fase successiva'})).toBeDisabled();
 await page.getByRole('button',{name:'Tutte le lezioni'}).click();await expect(page.getByRole('heading',{name:'Formazione visiva'})).toBeVisible();
});
test('referee simulation scores all fifteen decisions and does not unlock levels',async({page})=>{
 const {SCENARIOS}=await import('../fantasy/academy-visual-data.mjs');
 await open(page);await page.getByRole('button',{name:'Simulatore arbitrale',exact:true}).click();
 for(let i=1;i<=15;i++){
  const prompt=await page.locator('.academy > p').last().textContent();
  const s=SCENARIOS.find(s=>s.prompt===prompt);expect(s).toBeTruthy();
  await page.locator('.academy-choices').getByRole('button',{name:s.options[s.correct],exact:true}).click();
  await expect(page.getByRole('heading',{name:'Decisione corretta',exact:true})).toBeVisible();
  await page.getByRole('button',{name:i===15?'Risultato':'Prossimo caso',exact:true}).click();
 }
 await expect(page.getByText('15/15 decisioni corrette',{exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Torna ai livelli',exact:true}).click();
 await expect(page.getByRole('button',{name:'Studia e inizia'})).toHaveCount(1);
});
test('visual lesson fits mobile viewport and passes automated accessibility audit',async({page})=>{
 await page.setViewportSize({width:320,height:780});await open(page);
 await page.getByRole('button',{name:'Formazione visiva',exact:true}).click();
 await page.getByRole('button',{name:'Apri lezione: Il terreno di gioco'}).click();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBeTruthy();
 const result=await new AxeBuilder({page}).include('.academy').withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze();
 expect(result.violations).toEqual([]);
});

test('achievement dashboard starts empty and goal persists after reload',async({page})=>{
 await open(page);await page.getByRole('button',{name:'Badge e obiettivi',exact:true}).click();
 await expect(page.locator('.academy-badge-grid article')).toHaveCount(14);
 await expect(page.locator('.academy-badge.earned')).toHaveCount(0);
 await page.getByLabel('Giorni di allenamento desiderati').selectOption('7');
 await page.getByRole('button',{name:'Salva obiettivo'}).click();
 await expect(page.locator('.academy').getByRole('status')).toHaveText('Obiettivo salvato nel browser.');
 await page.reload();await page.getByRole('button',{name:'Badge e obiettivi',exact:true}).click();
 await expect(page.getByLabel('Giorni di allenamento desiderati')).toHaveValue('7');
});
test('daily completion grants badge and one unique study day',async({page})=>{
 await open(page);
 for(let run=0;run<2;run++){
  await page.getByRole('button',{name:'Avvia quiz giornaliero'}).click();
  for(let i=1;i<=5;i++){
   const prompt=await page.locator('.academy > p').first().textContent();
   const q=questions.find(q=>q.question===prompt);expect(q).toBeTruthy();
   await page.locator('.academy-choices').getByRole('button',{name:q.options[q.correct],exact:true}).click();
   await page.getByRole('button',{name:i===5?'Risultato':'Prossima domanda',exact:true}).click();
  }
  await page.getByRole('button',{name:'Torna ai livelli',exact:true}).click();
 }
 await page.getByRole('button',{name:'Badge e obiettivi',exact:true}).click();
 await expect(page.locator('.academy-badge.earned').filter({has:page.getByRole('heading',{name:'Sfida del giorno',exact:true})})).toHaveCount(1);
 await expect(page.locator('.academy-goal')).toContainText('1/3 giorni di allenamento');
});
test('visual badge counts visited stages once',async({page})=>{
 await open(page);await page.getByRole('button',{name:'Formazione visiva',exact:true}).click();
 await page.getByRole('button',{name:'Apri lezione: Il terreno di gioco'}).click();
 await page.getByRole('button',{name:'Fase successiva'}).click();
 await page.getByRole('button',{name:'Fase precedente'}).click();
 await page.getByRole('button',{name:'Tutte le lezioni'}).click();
 await page.getByRole('button',{name:'Torna ai livelli',exact:true}).click();
 await page.getByRole('button',{name:'Badge e obiettivi',exact:true}).click();
 await expect(page.locator('.academy-badge').filter({has:page.getByRole('heading',{name:'Lettore del gioco',exact:true})})).toContainText('2/18');
});
test('badge dashboard fits mobile and passes automated accessibility audit',async({page})=>{
 await page.setViewportSize({width:320,height:780});await open(page);
 await page.getByRole('button',{name:'Badge e obiettivi',exact:true}).click();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBeTruthy();
 const result=await new AxeBuilder({page}).include('.academy').withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze();
 expect(result.violations).toEqual([]);
});
