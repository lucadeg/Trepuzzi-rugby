import test from 'node:test';
import { chromium, expect } from '@playwright/test';
import { AxeBuilder } from '@axe-core/playwright';
import { accountFixture } from './game-account-fixture.mjs';

test('register, sign in, reload, play and sign out using the account service', { timeout: 180000 }, async t => {
  const f = await accountFixture({ academy: true, turbo: true });
  t.after(() => f.close());
  const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL, timeout: 60000 });
  const errors = [];
  try {
    const context = await browser.newContext({ viewport: { width: 375, height: 812 }, locale: 'it-IT' });
    const page = await context.newPage();
    page.setDefaultTimeout(7500);
    page.on('pageerror', error => errors.push(error.message));
    // The test supplies only the widget callback. The application still posts
    // to the real loopback server and uses its HttpOnly session cookies.
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin === f.origin) return route.continue();
      if (url.href === 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit') {
        return route.fulfill({
          contentType: 'application/javascript',
          body: `window.turnstile = {
            ready: fn => fn(),
            render: (selector, options) => {
              const el = document.createElement('button');
              el.type = 'button';
              el.textContent = 'Test verification';
              el.onclick = () => options.callback(${JSON.stringify(f.captchaToken)});
              document.querySelector(selector).append(el);
              return 'test';
            },
            reset() {}
          };`,
        });
      }
      errors.push('Unexpected request outside the test service');
      return route.abort();
    });
    const user = f.members[0];
    await page.goto(f.origin + '/fantasy/account.html');
    const form = page.locator('#public-auth');
    const tools = page.locator('#account-tools');
    await expect(form).toBeVisible();
    for (const width of [320, 375, 768, 1440]) {
      await page.setViewportSize({ width, height: 812 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    }
    await page.setViewportSize({ width: 375, height: 812 });
    const audit = async () => {
      const report = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
      expect(report.violations.map(v => v.id)).toEqual([]);
    };
    await audit();
    const verify = page.getByRole('button', { name: 'Test verification' });
    await expect(page.locator('html')).toHaveAttribute('lang', 'it');
    await page.locator('#mode').click();
    await expect(page.locator('#password')).toHaveAttribute('autocomplete', 'new-password');
    await audit();
    await page.locator('#email').fill(f.members[2].email);
    await page.locator('#password').fill(f.members[2].password);
    await page.locator('#submit').click();
    await expect(page.locator('#privacy:invalid')).toBeVisible();
    await page.locator('#privacy').check();
    await page.locator('#submit').click();
    await expect(page.locator('#account-status')).toHaveAttribute('data-i18n', 'account.verify');
    expect(f.calls).toEqual([]);
    await verify.click();
    await page.locator('#submit').press('Enter');
    await expect(page.locator('#account-status')).toHaveAttribute('data-i18n', 'account.sent');
    await expect(page.locator('#password')).toHaveAttribute('autocomplete', 'current-password');
    expect(f.calls).toEqual(['/auth/v1/signup']);
    expect((await page.request.get(f.origin + '/api/fantasy/teams')).status()).toBe(401);
    await page.locator('#email').fill(user.email);
    await page.locator('#password').fill(user.password);
    await verify.click();
    await page.locator('button[value="login"]').press('Enter');
    await expect(tools).toBeVisible();
    await expect(form).toBeHidden();
    expect(await page.locator('#password').inputValue() === '').toBe(true);
    expect(await page.evaluate(() => document.cookie.includes('__Host-fantasy'))).toBe(false);
    await page.reload();
    await expect(tools).toBeVisible();
    await expect(verify).toHaveCount(0);
    await audit();
    await tools.getByRole('link', { name: 'Fantasy' }).click();
    await expect(page.locator('#logout')).toBeVisible();
    await page.locator('a[href="#leghe"]').first().click();
    await expect(page.locator('#content')).toContainText('Test Championship');
    await page.goto(f.origin + '/fantasy/account.html');
    await tools.locator('[data-service="academy"]').click();
    const modules = page.locator('#academy-content .academy-levels article');
    await expect(modules).toHaveCount(5);
    await expect(page.locator('#academy-content > section > button')).toHaveCount(2);
    await expect(modules.nth(1).locator('button')).toBeDisabled();
    await modules.first().locator('button').click();
    await expect(page.locator('#academy-content .academy-choices button').first()).toBeVisible();
    await page.goto(f.origin + '/fantasy/account.html');
    await tools.locator('[data-service="turbo"]').click();
    await page.locator('#match-id').fill('training');
    await page.locator('#match-form button').click();
    await expect(page.locator('#match-view')).toBeVisible();
    await page.goto(f.origin + '/fantasy/account.html');
    await page.locator('#logout').click();
    await expect(form).toBeVisible();
    await expect(tools).toBeHidden();
    expect((await page.request.get(f.origin + '/api/fantasy/teams')).status()).toBe(401);
    expect(errors).toEqual([]);
  } finally { await browser.close(); }
});
