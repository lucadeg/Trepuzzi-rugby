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
