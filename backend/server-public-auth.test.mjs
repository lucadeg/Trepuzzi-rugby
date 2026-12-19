import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { readConfig, start } from './server.mjs';

const settings = {
  PUBLIC_ORIGIN: 'https://game.example.test',
  SUPABASE_URL: 'https://identity.example.test',
  DATABASE_URL: 'postgres://localhost/unused',
  SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_' + randomBytes(16).toString('hex'),
  SESSION_SECRET: randomBytes(48).toString('base64')
};

test('public sign-in is opt-in and refuses an incomplete provider before startup', async () => {
  const enabled = { ...settings, PUBLIC_AUTH_ENABLED: 'on', TURNSTILE_SITE_KEY: 'test-site' };
  assert.equal(readConfig(settings).publicAuthEnabled, false);
  assert.equal(readConfig({ ...enabled, PUBLIC_AUTH_ENABLED: 'off' }).publicAuthEnabled, false);
  assert.equal(readConfig(enabled).publicAuthEnabled, true);
  for (const key of [undefined, '', 'not a site key', 'x'.repeat(101)]) {
    assert.throws(() => readConfig({ ...enabled, TURNSTILE_SITE_KEY: key }), /TURNSTILE_SITE_KEY/);
  }
  for (const value of ['0', '-1', 'Infinity', '1.2', 'invalid']) {
    assert.throws(() => readConfig({ ...enabled, LOGIN_PER_MINUTE: value }), /LOGIN_PER_MINUTE/);
  }
  await assert.rejects(start({ ...enabled, SUPABASE_PUBLISHABLE_KEY: 'wrong-kind' }), /PROVIDER/);
  await assert.rejects(start({ ...enabled, SUPABASE_URL: 'http://identity.example.test' }), /PROVIDER/);
});
