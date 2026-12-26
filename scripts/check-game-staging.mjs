import { pathToFileURL } from 'node:url';

// Read-only check of the game service. No credentials, registration or test
// accounts are required. The CLI has no fallback to the club's live URL.
export async function checkGameStaging(origin) {
  const url = URL.parse(origin);
  if (!url || url.origin !== origin || url.username || url.password ||
      !(url.protocol === 'https:' || (url.protocol === 'http:' && url.hostname === '127.0.0.1'))) {
    throw new Error('Provide a staging HTTPS origin or an HTTP loopback origin');
  }
  async function get(path, status, type) {
    const response = await fetch(origin + path, {
      method: 'GET', redirect: 'error', credentials: 'omit', cache: 'no-store',
      signal: AbortSignal.timeout(10000),
    });
    if (response.status !== status || !response.headers.get('content-type')?.includes(type) ||
        response.headers.has('set-cookie')) throw new Error('Unexpected response for ' + path);
    return response;
  }
  const health = await get('/healthz', 200, 'application/json');
  if ((await health.json()).ok !== true) throw new Error('The database is unavailable');
  const page = await get('/fantasy/account.html', 200, 'text/html');
  const html = await page.text();
  if (!html.includes('name="fantasy-api" content="/api/fantasy"') ||
      !/name="treputium-turnstile" content="[A-Za-z0-9_-]+"/.test(html) ||
      !page.headers.get('content-security-policy')?.includes('https://challenges.cloudflare.com') ||
      !page.headers.get('cache-control')?.includes('no-store')) {
    throw new Error('Public sign-in is disabled or incorrectly configured');
  }
  const script = await get('/fantasy/public-account.mjs', 200, 'javascript');
  const css = await get('/fantasy/service.css', 200, 'text/css');
  if (!(await script.text()).includes('createSessionClient') ||
      !(await css.text()).includes('#public-auth')) throw new Error('Account assets are missing');
  const teams = await get('/api/fantasy/teams', 401, 'application/json');
  if (!teams.headers.get('cache-control')?.includes('no-store')) throw new Error('Missing private API cache policy');
  await teams.body?.cancel();
  return { database: true, accountPage: true, assets: true, anonymousTeamsStatus: teams.status };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    console.log(JSON.stringify(await checkGameStaging(process.env.GAME_STAGING_ORIGIN)));
  } catch (error) {
    console.error('Staging check failed.', error instanceof TypeError ? 'Check the origin and connectivity.' : error.message);
    process.exitCode = 1;
  }
}
