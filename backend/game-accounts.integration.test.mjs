import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { accountFixture } from '../tests/game-account-fixture.mjs';
import { checkGameStaging } from '../scripts/check-game-staging.mjs';

function api(origin, session = {}) {
  const headers = session.cookie ? { cookie: session.cookie } : {};
  // Force a new connection so the restart test never reuses a stale socket.
  const request = (path, options) => fetch(origin + '/api/fantasy/' + path, {
    ...options, redirect: 'error', signal: AbortSignal.timeout(10000),
    headers: { connection: 'close', ...headers, ...options?.headers },
  });
  return {
    get: path => request(path),
    post: (path, body, extra) => request(path, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin, ...extra },
      body: JSON.stringify(body),
    }),
  };
}

test('default startup keeps registration and password sign-in closed', async t => {
  const f = await accountFixture({ enabled: false });
  t.after(() => f.close());
  for (const invalid of [undefined, 'http://example.test', f.origin + '/fantasy/', f.origin + '?query']) {
    await assert.rejects(checkGameStaging(invalid), /staging HTTPS origin/);
  }
  await assert.rejects(checkGameStaging(f.origin), /sign-in is disabled/);
  const page = await fetch(f.origin + '/fantasy/account.html');
  assert.equal(page.status, 200);
  assert.doesNotMatch(await page.text(), /name="treputium-turnstile"/);
  assert.doesNotMatch(page.headers.get('content-security-policy'), /challenges.cloudflare.com/);
  for (const [path, destination] of [
    ['/area-riservata/academy/', '/academy/'],
    ['/fantasy/turbo.html', '/arcade/turbo/'],
  ]) {
    const response = await fetch(f.origin + path, { redirect: 'manual' });
    assert.equal(response.status, 302);
    assert.equal(response.headers.get('location'), destination);
  }
  for (const route of ['auth/register', 'auth/password']) {
    assert.equal((await api(f.origin).post(route, {})).status, 503);
  }
  assert.deepEqual(f.calls, []);
});

test('the account server shares one attempt budget across all three sign-in routes', async t => {
  const f = await accountFixture({ attempts: 2 });
  t.after(() => f.close());
  const client = api(f.origin);
  const body = { email: f.members[0].email, password: f.members[0].password, captchaToken: f.captchaToken };
  assert.equal((await client.post('auth/password', body, { origin: 'https://other.example.test' })).status, 403);
  assert.equal((await client.post('auth/register', { ...body, captchaToken: '' })).status, 400);
  assert.equal((await client.post('auth/login', {})).status, 400);
  assert.equal((await client.post('auth/password', body)).status, 429);
  assert.deepEqual(f.calls, []);
});

test('two confirmed accounts join a league, keep separate teams after restart and log out independently', async t => {
  const f = await accountFixture({ academy: true, turbo: true });
  t.after(() => f.close());
  assert.deepEqual(await checkGameStaging(f.origin), {
    database: true, accountPage: true, assets: true, anonymousTeamsStatus: 401,
  });
  assert.deepEqual(f.calls, []);
  const anon = api(f.origin);
  const credentials = ({ email, password }) => ({ email, password, captchaToken: f.captchaToken });
  const account = await fetch(f.origin + '/fantasy/account.html');
  assert.equal(account.status, 200);
  assert.match(await account.text(), /name="treputium-turnstile" content="test-site"/);
  assert.match(account.headers.get('content-security-policy'), /https:\/\/challenges\.cloudflare\.com/);
  assert.equal((await anon.get('teams')).status, 401);
  const registration = await anon.post('auth/register', credentials(f.members[2]));
  assert.equal(registration.status, 202);
  assert.deepEqual(await registration.json(), { accepted: true });
  assert.equal(registration.headers.has('set-cookie'), false);
  const denied = await anon.post('auth/password', credentials(f.members[2]));
  assert.equal(denied.status, 401);
  assert.equal(denied.headers.has('set-cookie'), false);
  const rejected = await anon.post('auth/password', { ...credentials(f.members[0]), captchaToken: 'invalid' });
  assert.equal(rejected.status, 401);
  assert.equal(rejected.headers.has('set-cookie'), false);

  async function login(member) {
    const response = await anon.post('auth/password', credentials(member));
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { ok: true });
    const cookies = response.headers.getSetCookie();
    assert.equal(cookies.length, 2);
    assert.ok(cookies.every(value => value.startsWith('__Host-') && value.includes('Secure; HttpOnly; SameSite=Strict')));
    const client = api(f.origin, { cookie: cookies.map(c => c.split(';')[0]).join('; ') });
    const status = await client.get('teams');
    assert.equal(status.status, 200);
    const { items, csrf } = await status.json();
    assert.deepEqual(items, []);
    assert.ok(csrf);
    const auth = { 'x-csrf-token': csrf };
    return {
      ...client,
      submit: (path, body) => client.post(path, body, auth),
      command: (path, body, version, key = randomUUID()) => client.post(path, body, {
        ...auth, 'idempotency-key': key, 'if-match': '"' + version + '"',
      }),
      logout: () => client.post('auth/logout', {}, auth),
    };
  }
  const first = await login(f.members[0]);
  const second = await login(f.members[1]);
  const league = {
    name: 'Test League', mode: 'classic', championships: [f.championship],
    rules: { budget: 200, maxRoster: 20, lineupSize: 15 }, maxTeams: 10,
    weights: { try: 5, conversion: 2, penalty: 3, dropGoal: 3, yellowCard: -2, redCard: -5, tackle: 1, assist: 1 },
  };
  const created = await first.command('leagues/create', league, 0);
  assert.equal(created.status, 200);
  const { leagueId, version } = await created.json();
  const join = { leagueId, name: 'First XV' };
  const key = randomUUID();
  const joined = await first.command('leagues/join', join, version, key);
  assert.equal(joined.status, 200);
  const receipt = await joined.json();
  assert.ok(receipt.teamId);
  assert.deepEqual(await (await first.command('leagues/join', join, version, key)).json(), receipt);
  const other = await second.command('leagues/join', { leagueId, name: 'Second XV' }, receipt.version);
  assert.equal(other.status, 200);
  const otherTeam = (await other.json()).teamId;
  assert.ok(otherTeam && otherTeam !== receipt.teamId);
  assert.equal((await second.get('players?teamId=' + receipt.teamId)).status, 404);
  const match = 'turbo/matches/training';
  await t.test('Turbo checks ownership and does not charge a second admission on retry', async () => {
    assert.equal((await first.get('turbo/options')).status, 200);
    assert.equal((await first.get(match)).status, 403);
    assert.equal((await second.submit(match + '/join', {})).status, 403);
    for (let attempt = 0; attempt < 2; attempt++) {
      const admission = await first.submit(match + '/join', {});
      assert.equal(admission.status, 200);
      assert.deepEqual(await admission.json(), { admitted: true, remaining: 9, paid: false });
    }
    assert.equal((await first.get(match)).status, 200);
  });
  const academy = 'academy/v3/';
  await t.test('Academy keeps answers private, rejects a second actor and records one attempt on retry', async () => {
    const progress = await first.get(academy + 'progress');
    assert.equal(progress.status, 200);
    assert.deepEqual((await progress.json()).levels.map(l => l.active), [true, false, false, false, false]);
    const quiz = await first.submit(academy + 'start', { level: 1 });
    assert.equal(quiz.status, 200);
    const { questions, sessionId } = await quiz.json();
    assert.equal(questions.length, 20);
    assert.ok(questions.every(q => q.options.length === 4 && !('correct' in q) && !('explanation' in q)));
    const submission = { sessionId, answers: Array(20).fill(0) };
    assert.equal((await second.submit(academy + 'submit', submission)).status, 404);
    const sent = await first.submit(academy + 'submit', submission);
    assert.equal(sent.status, 200);
    const result = await sent.json();
    assert.ok(result.attemptId && result.maximum === 20);
    assert.deepEqual(await (await first.submit(academy + 'submit', submission)).json(), result);
  });
  await f.restart();
  await t.test('Turbo and Academy state persists on restart without leaking to another player', async () => {
    assert.equal((await first.get(match)).status, 200);
    assert.equal((await second.get(match)).status, 403);
    for (const [client, attempts] of [[first, 1], [second, 0]]) {
      const progress = await client.get(academy + 'progress');
      assert.equal(progress.status, 200);
      const { levels } = await progress.json();
      assert.equal(levels[0].attempts, attempts);
      assert.equal(levels[0].seen, attempts * 20);
    }
  });
  for (const [client, teamId] of [[first, receipt.teamId], [second, otherTeam]]) {
    const teams = await client.get('teams');
    assert.equal(teams.status, 200);
    assert.deepEqual((await teams.json()).items.map(team => team.id), [teamId]);
    const leagues = await client.get('leagues');
    assert.equal(leagues.status, 200);
    assert.equal((await leagues.json()).items.find(l => l.id === leagueId).participants, 2);
  }
  assert.equal((await first.post('auth/logout', {})).status, 403);
  assert.equal((await first.logout()).status, 200);
  assert.equal((await first.get('teams')).status, 401);
  assert.equal((await second.get('teams')).status, 200);
  assert.equal((await second.logout()).status, 200);
  assert.equal((await second.get('teams')).status, 401);
});
