import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const LF = createRequire(import.meta.url)('./live-feed.js');

const sampleResponse = {
  leagues: [{ name: 'United Rugby Championship' }],
  events: [
    {
      id: '604080',
      date: '2026-12-18T19:45Z',
      status: { displayClock: '', type: { state: 'post', shortDetail: 'FT' } },
      competitions: [{
        venue: { fullName: 'Affidea Stadium' },
        competitors: [
          { homeAway: 'home', score: '50', team: { id: '1', displayName: 'Ulster', abbreviation: 'ULS' } },
          { homeAway: 'away', score: '14', team: { id: '2', displayName: 'Ospreys', abbreviation: 'OSP' } }
        ]
      }]
    },
    {
      id: '604081',
      date: '2026-12-19T13:30Z',
      status: { displayClock: "42'", type: { state: 'in', shortDetail: "42'" } },
      competitions: [{
        competitors: [
          { homeAway: 'home', score: '17', team: { id: '3', displayName: 'Benetton', abbreviation: 'BEN' } },
          { homeAway: 'away', score: '12', team: { id: '4', displayName: 'Zebre', abbreviation: 'ZEB' } }
        ]
      }]
    },
    {
      id: 'bad-event',
      competitions: [{ competitors: [] }]
    }
  ]
};

test('parseScoreboard normalizes live/final/scheduled events and skips invalid rows', () => {
  const feed = LF.feedById('urc');
  const rows = LF.parseScoreboard(sampleResponse, feed);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].state, 'post');
  assert.equal(rows[0].home.short, 'ULS');
  assert.equal(rows[0].homeScore, 50);
  assert.equal(rows[0].awayScore, 14);
  assert.equal(rows[0].venue, 'Affidea Stadium');
  assert.equal(rows[1].state, 'in');
  assert.equal(rows[1].clock, "42'");
});

test('fetchAll handles mixed success and failure and orders LIVE before FT', async () => {
  const fakeFetch = async url => {
    if (url.includes('/270557/')) return { ok: true, json: async () => sampleResponse };
    throw new Error('offline');
  };
  const res = await LF.fetchAll(fakeFetch, ['urc', 'six-nations']);
  assert.equal(res.okCount, 1);
  assert.equal(res.totalCount, 2);
  assert.equal(res.matches.length, 2);
  assert.equal(res.matches[0].state, 'in');
  assert.equal(res.matches[1].state, 'post');
});
