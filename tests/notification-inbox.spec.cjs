const {test,expect}=require('@playwright/test');
const AxeBuilder=require('@axe-core/playwright').default;
const base=process.env.SITE_URL;
for(const width of [320,360,390,768,1024,1280,1920,2560,3840])test('inbox responsive '+width,async({page})=>{
 await page.setViewportSize({width,height:900});await page.goto(base+'/area-riservata/notifiche/');
 await expect(page.locator('#private')).toBeHidden();await expect(page.locator('#login')).toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});
test('inbox accessibility',async({page})=>{await page.goto(base+'/area-riservata/notifiche/');expect((await new AxeBuilder({page}).analyze()).violations).toEqual([]);});
test('authenticated inbox and logout',async({page})=>{
 await page.route('https://lsyuurxsxyyonjhkcuxe.supabase.co/**',async route=>{
 const u=new URL(route.request().url());let data=[];
 if(u.pathname.includes('/token'))data={access_token:'fixture-token'};
 else if(u.pathname.endsWith('/notification_unread_count'))data=1;
 else if(u.pathname.endsWith('/platform_notifications'))data=[{id:'00000000-0000-4000-8000-000000000001',category:'fantasy',message_code:'LINEUP_SUBMITTED',created_at:'2026-12-01T10:00:00Z',read_at:null}];
 await route.fulfill({json:data});
 });
 await page.goto(base+'/area-riservata/notifiche/');await page.locator('#email').fill('fixture@example.invalid');await page.locator('#password').fill('fixture-password');await page.locator('#login button').click();
 await expect(page.locator('#private')).toBeVisible();await expect(page.locator('#items')).toContainText('Formazione confermata');await expect(page.locator('#count')).toContainText('1 non lette');await page.locator('#logout').click();await expect(page.locator('#private')).toBeHidden();await expect(page.locator('#items')).toBeEmpty();
});

async function openInbox(page){
 await page.goto(base+'/area-riservata/notifiche/');
 await page.locator('#email').fill('fixture@example.invalid');
 await page.locator('#password').fill('fixture-password');
 await page.locator('#login button').click();
 await expect(page.locator('#private')).toBeVisible();
}
test('expired session clears private data',async({page})=>{
 let expired=false;
 await page.route('https://lsyuurxsxyyonjhkcuxe.supabase.co/**',async route=>{
 const p=new URL(route.request().url()).pathname;
 if(expired){await route.fulfill({status:401,json:{message:'expired'}});return;}
 await route.fulfill({json:p.includes('/token')?{access_token:'fixture-token'}:p.endsWith('/notification_unread_count')?1:[]});
 });
 await openInbox(page);expired=true;await page.locator('#refresh').click();
 await expect(page.locator('#private')).toBeHidden();
 await expect(page.locator('#items')).toBeEmpty();
 await expect(page.locator('#status')).toContainText('Sessione scaduta');
 await expect(page.locator('#login')).toBeVisible();
});
test('poll refreshes count and stops on logout',async({page})=>{
 await page.clock.install();let countCalls=0;
 await page.route('https://lsyuurxsxyyonjhkcuxe.supabase.co/**',async route=>{
 const p=new URL(route.request().url()).pathname;
 await route.fulfill({json:p.includes('/token')?{access_token:'fixture-token'}:p.endsWith('/notification_unread_count')?++countCalls:[]});
 });
 await openInbox(page);
 await expect(page.locator('#count')).toContainText('1 non lette');
 await page.clock.fastForward(31000);
 await expect(page.locator('#count')).toContainText('2 non lette');
 await page.locator('#logout').click();
 await page.clock.fastForward(62000);
 expect(countCalls).toBe(2);await expect(page.locator('#private')).toBeHidden();
});
test('network failure leaves authenticated inbox available for retry',async({page})=>{
 let fail=false;
 await page.route('https://lsyuurxsxyyonjhkcuxe.supabase.co/**',async route=>{
 const p=new URL(route.request().url()).pathname;
 if(fail){await route.abort('failed');return;}
 await route.fulfill({json:p.includes('/token')?{access_token:'fixture-token'}:p.endsWith('/notification_unread_count')?0:[]});
 });
 await openInbox(page);fail=true;await page.locator('#refresh').click();
 await expect(page.locator('#status')).toContainText('Operazione non riuscita');
 await expect(page.locator('#private')).toBeVisible();
 fail=false;await page.locator('#refresh').click();
 await expect(page.locator('#status')).toContainText('Aggiornato');
});
