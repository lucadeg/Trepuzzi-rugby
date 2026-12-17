const {test,expect}=require('@playwright/test');
const AxeBuilder=require('@axe-core/playwright').default;
const http=require('node:http');
const fs=require('node:fs/promises');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
let server,base,questions;
test.beforeAll(async()=>{
 questions=(await import('../fantasy/academy-bank.mjs')).QUESTIONS;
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
 await expect(page.locator('.academy-levels article')).toHaveCount(5);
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
