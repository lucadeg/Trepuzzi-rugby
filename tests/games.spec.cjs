const { test, expect } = require('@playwright/test');

const base = process.env.SITE_URL || 'http://127.0.0.1:8765/';
const button = (page, name) => page.getByRole('button', { name, exact: true });
const errors = new WeakMap();

test.use({ viewport: { width: 375, height: 812 }, hasTouch: true, locale: 'it-IT' });
test.beforeEach(async ({ page }) => {
  const failures = [];
  errors.set(page, failures);
  page.on('pageerror', e => failures.push(e.message));
  page.on('response', r => {
    if (r.url().startsWith(base) && r.status() >= 400) failures.push(r.status() + ' ' + r.url());
  });
});
test.afterEach(async ({ page }) => expect(errors.get(page)).toEqual([]));

async function open(page, path) {
  const response = await page.goto(base + path, { waitUntil: 'domcontentloaded' });
  expect(response.ok()).toBeTruthy();
  const consent = page.locator('#tzc-n');
  if (await consent.isVisible()) await consent.click();
}
async function fits(page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
}

test('the game hub launches playable games on touch and desktop', async ({ page }) => {
  await open(page, 'treputium/');
  for (const width of [320, 375, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 840 });
    await fits(page);
  }
  for (const [label, path, selector] of [
    ['Turbo Rugby', 'arcade/turbo/', '#go'],
    ['Fantasy Rugby', 'arcade/fantasy/', '#tname'],
    ['Rugby Academy', 'academy/', '#stage button']
  ]) {
    const link = page.locator('.modes').getByRole('link', { name: label });
    expect(await link.evaluate(a => a.href)).toBe(base + path);
    await link.click();
    await expect(page.locator(selector).first()).toBeVisible();
    await page.goBack();
  }
});

test('legacy Pages links do not lead to an unconfigured service', async ({ page }) => {
  for (const [from, to] of [
    ['fantasy/#mercato', 'arcade/fantasy/'],
    ['fantasy/turbo.html', 'arcade/turbo/'],
    ['fantasy/account.html', 'treputium/']
  ]) {
    await page.goto(base + from);
    await expect.poll(() => page.url().split('#')[0]).toBe(base + to);
  }
});

test('manual selection removes the exact player and keeps the remaining roster affordable', async ({ page }) => {
  await open(page, 'arcade/fantasy/');
  await button(page, 'Completa automaticamente').tap();
  const slots = page.locator('.slot.full');
  const before = await slots.locator('strong').allTextContents();
  expect(before).toHaveLength(15);
  await slots.first().getByRole('button').tap();
  expect(await slots.locator('strong').allTextContents()).toEqual(before.slice(1));
  await button(page, 'Completa automaticamente').tap();
  await expect(page.locator('#cap')).toBeFocused();
  await expect(page.locator('#cap')).toBeInViewport();
  await button(page, 'Svuota').tap();
  await page.locator('.pl button:enabled').first().tap();
  await button(page, 'Completa automaticamente').tap();
  await expect(slots).toHaveCount(15);
});

test('Fantasy plays ten rounds with a captain, transfers, reload, table and restart', async ({ page }) => {
  await open(page, 'arcade/fantasy/');
  await page.locator('#tname').fill('XV' + 'x'.repeat(28));
  await button(page, 'Completa automaticamente').tap();
  await page.locator('#cap').selectOption({ index: 1 });
  await button(page, 'Inizia la stagione').tap();
  await button(page, 'Gioca la giornata 1').tap();
  await expect(page.locator('tbody tr')).toHaveCount(3);
  await page.reload();
  await expect(page.locator('#vt')).toHaveText('XV' + 'x'.repeat(28));
  await button(page, 'Rosa e trasferimenti').tap();
  await page.locator('button[aria-label^="Sostituisci"]').first().tap();
  await page.locator('button[aria-label^="Acquista"]:enabled').first().tap();
  await expect(page.getByText(/trasferimenti rimasti 1/)).toBeVisible();
  await button(page, 'Giornata').tap();
  for (let round = 2; round <= 10; round++) {
    await button(page, 'Gioca la giornata ' + round).tap();
    await expect(page.locator('caption')).toContainText('giornata ' + round + ' ');
  }
  await expect(button(page, 'Nuova stagione')).toBeVisible();
  await button(page, 'Classifica').tap();
  await expect(page.locator('tbody tr')).toHaveCount(6);
  await fits(page);
  await button(page, 'Giornata').tap();
  page.once('dialog', d => d.accept());
  await button(page, 'Nuova stagione').tap();
  await expect(page.locator('#fmsg')).toContainText('0/15');
  await button(page, 'Partita rapida').tap();
  await expect(button(page, 'Gioca la giornata 1')).toBeVisible();
});

test('Turbo retains the exact hand and score after reload and finishes all 18 turns', async ({ page }) => {
  await open(page, 'arcade/turbo/');
  await page.locator('#lvl').selectOption('difficile');
  await page.locator('#go').focus();
  await page.keyboard.press('Enter');
  for (let turn = 1; turn <= 18; turn++) {
    await expect(page.locator('#turn')).toHaveText('Turno ' + turn + '/18');
    if (turn <= 2) await page.locator('#boost').check();
    if (turn === 3) await expect(page.locator('#boost')).toBeDisabled();
    if (turn === 7) {
      const current = await page.locator('#game').innerText();
      await page.reload();
      await button(page, 'Riprendi partita').tap();
      expect(await page.locator('#game').innerText()).toBe(current);
    }
    await page.locator('#hand button').nth(turn % 3).tap();
  }
  await expect(page.locator('#end .big')).toHaveText(/^\d+ – \d+$/);
  await expect(page.locator('#end')).toContainText('Fischio finale');
  await button(page, 'Rivincita').tap();
  await expect(page.locator('#turn')).toHaveText('Turno 1/18');
  await expect(page.locator('#log li')).toHaveCount(0);
  await fits(page);
});

test('Academy runs a complete training set, opens a scenario and saves progress', async ({ page }) => {
  await open(page, 'academy/');
  await page.locator('#stage button').first().tap();
  for (let i = 1; i <= 10; i++) {
    await expect(page.locator('.opts button')).toHaveCount(4);
    await page.locator('.opts button').first().tap();
    await expect(page.locator('.opts button:disabled')).toHaveCount(4);
    await page.locator('#stage .btn.go').tap();
  }
  await expect(page.locator('.result .big')).toHaveText(/^\d+ \/ 10$/);
  await page.reload();
  await expect(page.locator('#stats')).toContainText('10 risposte');
  await button(page, 'Scenari arbitrali').tap();
  await page.locator('#stage .laws button').first().tap();
  await page.locator('.opts button').first().tap();
  await expect(page.locator('.fb')).toBeVisible();
  await fits(page);
});

test('corrupt local progress cannot block a fresh game', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('trepuzzi.fantasy.v1', JSON.stringify({ draft: { ids: [] }, league: { teams: [] } }));
    localStorage.setItem('trepuzzi.turbo.match.v1', JSON.stringify({ moves: 'invalid' }));
    localStorage.setItem('trepuzzi.academy.v1', JSON.stringify({ best: null, laws: null }));
  });
  await open(page, 'arcade/fantasy/');
  await expect(button(page, 'Partita rapida')).toBeEnabled();
  await open(page, 'arcade/turbo/');
  await expect(page.locator('#go')).toBeEnabled();
  await open(page, 'academy/#surv');
  await expect(button(page, 'Inizia')).toBeEnabled();
  await button(page, 'Inizia').tap();
  await expect(page.locator('.opts button')).toHaveCount(4);
});

test('a timed answer counts before pressing Next and the clock stops after expiry', async ({ page }) => {
  const data = await (await page.request.get(base + 'data/academy.json')).json();
  await page.clock.install();
  await open(page, 'academy/#time');
  await button(page, 'Inizia').tap();
  const prompt = await page.locator('#qtext').innerText();
  const question = data.questions.find(q => q.q === prompt);
  expect(question).toBeDefined();
  await button(page, question.o[question.c]).tap();
  await expect(page.locator('.hud')).toContainText('Punti: 1');
  await page.clock.fastForward(61000);
  await expect(page.locator('.result .big')).toHaveText('1');
  await button(page, 'Nuova sessione').tap();
  await expect(button(page, 'Inizia')).toBeEnabled();
});

test('a guest faces the invited Fantasy lineup twice without replacing a personal season', async ({ page, browser }) => {
  await open(page, 'arcade/fantasy/');
  await page.locator('#tname').fill('Personal team');
  await button(page, 'Partita rapida').tap();
  await button(page, 'Gioca la giornata 1').tap();
  await page.locator('.challenge summary').tap();
  const url = await page.locator('.challenge input').inputValue();
  expect(url).toMatch(/#sfida=f1\./);
  expect(url).not.toContain('Personal');
  const guest = await browser.newPage({ viewport: { width: 375, height: 812 } });
  try {
    await guest.goto(url);
    await guest.locator('#tzc-n').click();
    await expect(guest.locator('.friendly-note')).toContainText('XV ospite');
    await guest.locator('.skip-link').focus();
    await guest.keyboard.press('Enter');
    await expect(guest.locator('main')).toBeFocused();
    expect(guest.url()).toBe(url);
    await button(guest, 'Partita rapida').click();
    for (let r = 1; r <= 6; r++) {
      await button(guest, 'Gioca la giornata ' + r).click();
      if (r === 1 || r === 6) await expect(guest.locator('tbody tr.me')).toContainText('XV ospite');
      if (r === 3) await guest.reload();
    }
    await guest.getByText('Torna al gioco in solitaria').click();
    await expect(button(guest, 'Partita rapida')).toBeVisible();
  } finally { await guest.close(); }
  await page.goto(url);
  await expect(button(page, 'Partita rapida')).toBeVisible();
  await page.getByText('Torna al gioco in solitaria').click();
  await expect(page.locator('#vt')).toHaveText('Personal team');
  await expect(button(page, 'Gioca la giornata 2')).toBeVisible();
});

test('an invited Turbo player gets the same opening hand and verifiable target', async ({ page, browser }) => {
  await open(page, 'arcade/turbo/');
  await page.locator('#go').tap();
  const hand = await page.locator('#hand').innerText();
  async function play(p) {
    for (let turn = 0; turn < 18; turn++) {
      if (turn === 4) await p.locator('#boost').check();
      await p.locator('#hand button').nth(turn % 3).click();
    }
  }
  await play(page);
  await page.locator('.challenge summary').tap();
  const link = await page.locator('.challenge input').inputValue();
  expect(link).toMatch(/#sfida=t1\./);
  const guest = await browser.newPage({ viewport: { width: 375, height: 812 } });
  try {
    await guest.goto(link);
    await guest.locator('#tzc-n').click();
    await expect(guest.locator('#lvl')).toBeDisabled();
    await guest.locator('#go').click();
    expect(await guest.locator('#hand').innerText()).toBe(hand);
    await play(guest);
    await expect(guest.locator('#challenge-result')).toContainText('Sfida pareggiata');
    expect(await guest.locator('#end .big').innerText()).toBe(await page.locator('#end .big').innerText());
    await guest.goto(base + 'arcade/turbo/#sfida=t1.1.facile.555555555555555555');
    await expect(guest.locator('.friendly-note')).toContainText('non valido');
    await expect(guest.locator('#lvl')).toBeEnabled();
  } finally { await guest.close(); }
});

test('play continues when the browser disallows persistent storage', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get() { throw new DOMException('Storage is disabled', 'SecurityError'); }
    });
  });
  await open(page, 'arcade/fantasy/');
  await button(page, 'Partita rapida').click();
  await button(page, 'Gioca la giornata 1').click();
  await expect(page.locator('#storage-note')).toBeVisible();
  await expect(button(page, 'Gioca la giornata 2')).toBeEnabled();
  await open(page, 'arcade/turbo/');
  await page.locator('#go').click();
  await page.locator('#hand button').first().click();
  await expect(page.locator('#turn')).toHaveText('Turno 2/18');
  await expect(page.locator('#storage-note')).toBeVisible();
});

test('Match Center simulates Serie B and Six Nations matches and launches Turbo with context', async ({ page }) => {
  await open(page, 'arcade/live/');
  await fits(page);
  await expect(page.locator('#match-list .match-card').first()).toBeVisible();
  await page.locator('#sel-speed').selectOption('0');
  await page.locator('#btn-sim').tap();
  await expect(page.locator('#live-clock')).toContainText('80');
  await expect(page.locator('#live-stats table')).toBeVisible();
  await expect(page.locator('#history-panel')).toBeVisible();
  await button(page, 'Sei Nazioni').tap();
  await expect(page.locator('#match-list')).toContainText('Italia vs Francia');
  await page.locator('#match-list .match-card').first().getByRole('link', { name: 'Gioca in Turbo' }).tap();
  await expect(page.locator('#match-ctx')).toContainText('ITA vs FRA');
  await button(page, 'Calcio d’inizio').tap();
  await expect(page.locator('#sy')).toContainText('ITA');
  await expect(page.locator('#sc')).toContainText('FRA');
});

test('public live feed renders live matches and launches Turbo safely', async ({ page }) => {
  await page.route('https://site.api.espn.com/**', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({
      leagues: [{ name: 'United Rugby Championship' }],
      events: [{
        id: '9001',
        date: '2026-12-19T13:00Z',
        status: { displayClock: "35'", type: { state: 'in', shortDetail: "35'" } },
        competitions: [{
          venue: { fullName: 'Stadio Monigo' },
          competitors: [
            { homeAway: 'home', score: '14', team: { id: '1', displayName: 'Benetton', abbreviation: 'BEN' } },
            { homeAway: 'away', score: '10', team: { id: '2', displayName: 'Zebre', abbreviation: 'ZEB' } }
          ]
        }]
      }]
    })
  }));
  await open(page, 'arcade/live/');
  await expect(page.locator('#pl-list')).toContainText('Benetton 14–10 Zebre');
  await expect(page.locator('#pl-list .live-now').first()).toContainText('LIVE');
  await page.locator('#pl-list .match-card').first().getByRole('link', { name: 'Gioca in Turbo' }).tap();
  await expect(page.locator('#match-ctx')).toContainText('BEN vs ZEB');
});

test.describe('game continuity', () => {
  test('Turbo can resume at kick-off and remembers the original teams on a different URL', async ({page}) => {
    await open(page, 'arcade/turbo/?home=ITA&away=FRA&comp=Six&lvl=difficile');
    await page.locator('#go').click();
    const hand = await page.locator('#hand').innerText();
    await page.reload();
    await expect(page.locator('#resume')).toBeVisible();
    await page.locator('#resume').click();
    expect(await page.locator('#hand').innerText()).toBe(hand);
    await page.locator('#hand button').first().click();
    await open(page, 'arcade/turbo/?home=ENG&away=WAL');
    await expect(page.locator('#resume-info')).toContainText('ITA');
    await page.locator('#resume').click();
    await expect(page.locator('#sy')).toContainText('ITA');
    await expect(page.locator('#sc')).toContainText('FRA');
    await expect(page.locator('#turn')).toHaveText('Turno 2/18');
    await fits(page);
  });

  test('Turbo replays all 18 decisions without changing the saved record', async ({page}) => {
    await open(page, 'arcade/turbo/');
    await page.locator('#go').click();
    for (let i=0; i<18; i++) await page.locator('#hand button').nth(i%3).click();
    const final = await page.locator('#end .big').innerText();
    const record = () => page.evaluate(() => JSON.parse(localStorage.getItem('trepuzzi.turbo.v1')).played);
    expect(await record()).toBe(1);
    await page.locator('#end .turn-replay summary').click();
    const step = page.locator('#replay-step');
    await step.press('Home');
    await expect(page.locator('#replay-score')).toHaveText('0 – 0');
    await step.press('ArrowRight');
    await expect(page.locator('#replay-index')).toHaveText('1 / 18');
    await step.press('End');
    await expect(page.locator('#replay-score')).toHaveText(final);
    await page.reload();
    await page.locator('#setup .turn-replay summary').click();
    await expect(page.locator('#replay-score')).toHaveText(final);
    expect(await record()).toBe(1);
    await fits(page);
  });

  test('Fantasy reports a two-leg result, restores the calendar and keeps the original scores', async ({page}) => {
    await open(page, 'arcade/fantasy/');
    await button(page, 'Partita rapida').click();
    await page.locator('.challenge summary').click();
    const url = await page.locator('.challenge input').inputValue();
    await page.goto(url);
    await button(page, 'Partita rapida').click();
    for (let n=1; n<=6; n++) await button(page, 'Gioca la giornata ' + n).click();
    await page.reload();
    const result = page.locator('#friendly-result');
    await expect(result).toHaveAttribute('data-outcome','draw');
    const actual = await page.evaluate(() => {
      const lg = JSON.parse(sessionStorage.getItem('trepuzzi.fantasy.v1.friendly')).state.league;
      return lg.history[0].scores[0] + lg.history[5].scores[0];
    });
    await expect(result).toContainText(actual + ' – ' + actual);
    await page.locator('#season-schedule summary').click();
    await expect(page.locator('#season-schedule li')).toHaveCount(10);
    await expect(page.locator('#season-schedule li[aria-current]')).toHaveText(/7/);
    await fits(page);
  });

  test('Academy restores feedback without scoring twice and offers only mistakes for review', async ({page}) => {
    const {questions} = await (await page.request.get(base+'data/academy.json')).json();
    await open(page, 'academy/');
    await button(page, 'Inizia').click();
    let first;
    for (let i=0; i<10; i++) {
      const prompt = await page.locator('#qtext').innerText();
      const q = questions.find(q=>q.q === prompt);
      await button(page, q.o[i === 0 ? (q.c + 1)%4 : q.c]).click();
      if (i===0) {
        first = prompt;
        await page.reload();
        await page.locator('#resume-quiz').click();
        await expect(page.locator('#qtext')).toHaveText(first);
        await expect(page.locator('.opts button:disabled')).toHaveCount(4);
        await expect(page.locator('#stats')).toContainText('1 risposte');
      }
      await page.locator('#stage .btn.go').click();
    }
    await expect(page.locator('.result .big')).toHaveText('9 / 10');
    await page.locator('#review-errors').click();
    await expect(page.locator('#qtext')).toHaveText(first);
    const q = questions.find(q=>q.q === first);
    await button(page, q.o[q.c]).click();
    await page.locator('#stage .btn.go').click();
    await expect(page.locator('.result .big')).toHaveText('1 / 1');
    await expect(page.locator('#review-errors')).toHaveCount(0);
    await fits(page);
  });

  test('Academy ignores a late answer even before the next timer callback', async ({page}) => {
    await page.clock.install();
    await open(page, 'academy/#time');
    await button(page, 'Inizia').click();
    const before = await page.locator('#stats').innerText();
    await page.evaluate(() => {
      const deadline = Date.now()+60001;
      Date.now = () => deadline;
      document.querySelector('.opts button').click();
    });
    await expect(page.locator('.result .big')).toHaveText('0');
    expect(await page.locator('#stats').innerText()).toBe(before);
  });

  test('Match Center can share a public feed simulation even if the feed is offline on replay', async ({page}) => {
    let offline=false;
    await page.route('https://site.api.espn.com/**',r=>offline ? r.abort() : r.fulfill({ json:{
      events:r.request().url().includes('270557') ? [{
        id:'9382', status:{type:{state:'post'}}, competitions:[{competitors:[
          {homeAway:'home',team:{displayName:'Benetton', abbreviation:'BEN'}},
          {homeAway:'away',team:{displayName:'Zebre', abbreviation:'ZEB'}}
        ]}]
      }] : []
    }}));
    await open(page,'arcade/live/');
    await page.locator('#sel-speed').selectOption('0');
    await page.locator('#pl-list button').first().click();
    const score = await page.locator('.live-board').innerText();
    const events = await page.locator('#live-log').innerText();
    const url = await page.locator('#live-stats input').inputValue();
    offline=true;
    await page.goto('about:blank');
    await page.goto(url);
    await expect(page.locator('#live-stats table')).toBeVisible();
    expect(await page.locator('.live-board').innerText()).toBe(score);
    expect(await page.locator('#live-log').innerText()).toBe(events);
    await expect(page.locator('#hist-list li')).toHaveCount(1);
    await page.locator('#btn-rerun').click();
    await expect(page.locator('#lb-home-name')).toHaveText('Benetton');
    await expect(page.locator('#btn-live-turbo')).toHaveAttribute('href',/comp=URC/);
    await fits(page);
  });

  test('Match Center restores an asynchronous Serie B team and changes speed during play', async ({page}) => {
    await page.route('https://site.api.espn.com/**',r=>r.abort());
    await open(page,'arcade/live/#sim=biella-cad.cus-milano.123');
    await expect(page.locator('#live-stats table')).toBeVisible();
    const names = await page.locator('#lb-home-name,#lb-away-name').allTextContents();
    await page.locator('#sel-speed').selectOption('650');
    await page.locator('#btn-rerun').click();
    await page.locator('#btn-pause').click();
    await page.locator('#sel-speed').selectOption('0');
    await expect(page.locator('#btn-skip')).toBeDisabled();
    expect(await page.locator('#lb-home-name,#lb-away-name').allTextContents()).toEqual(names);
    await expect(page.locator('#hist-list li')).toHaveCount(2);
    await page.locator('#sel-away').selectOption('biella-cad');
    await expect(page.locator('#btn-sim')).toBeDisabled();
    await expect(page.locator('#btn-turbo')).toBeHidden();
  });
});
