/* Feed pubblico sola lettura per partite live/risultati/calendario di rugby internazionale.
   Usa gli endpoint pubblici ESPN Rugby Scoreboard (CORS=*, nessuna API key, nessun segreto).
   Nessuna scommessa, solo consultazione e lancio rapido in Turbo Arcade / Simulatore. */
(function (root) {
  'use strict';

  var BASE_URL = 'https://site.api.espn.com/apis/site/v2/sports/rugby/';

  var FEEDS = [
    { id: 'six-nations', leagueId: '180659', name: 'Sei Nazioni', short: '6 Nazioni' },
    { id: 'urc', leagueId: '270557', name: 'United Rugby Championship', short: 'URC' },
    { id: 'champions-cup', leagueId: '271937', name: 'Champions Cup', short: 'Champions Cup' },
    { id: 'top14', leagueId: '270559', name: 'Top 14 Francia', short: 'Top 14' },
    { id: 'premiership', leagueId: '267979', name: 'Gallagher Premiership', short: 'Premiership' },
    { id: 'rugby-championship', leagueId: '244293', name: 'The Rugby Championship', short: 'TRC' },
    { id: 'super-rugby', leagueId: '242041', name: 'Super Rugby Pacific', short: 'Super Rugby' },
    { id: 'world-cup', leagueId: '164205', name: 'Rugby World Cup', short: 'World Cup' }
  ];

  function feedById(id) {
    for (var i = 0; i < FEEDS.length; i++) if (FEEDS[i].id === id) return FEEDS[i];
    return null;
  }

  function cleanText(v, max) {
    return String(v == null ? '' : v).replace(/[\r\n<>]/g, '').trim().slice(0, max || 60);
  }

  function parseScore(v) {
    if (v === '' || v == null) return null;
    var n = Number(v);
    return Number.isSafeInteger(n) && n >= 0 ? n : null;
  }

  function parseScoreboard(data, feed) {
    var events = data && Array.isArray(data.events) ? data.events : [];
    var leagueName = cleanText(data && data.leagues && data.leagues[0] && data.leagues[0].name, 60) || (feed && feed.name) || 'Rugby';
    var out = [];
    events.forEach(function (ev) {
      if (!ev || !Array.isArray(ev.competitions) || !ev.competitions[0]) return;
      var comp = ev.competitions[0];
      var competitors = Array.isArray(comp.competitors) ? comp.competitors : [];
      var home = competitors.filter(function (c) { return c && c.homeAway === 'home'; })[0] || competitors[0];
      var away = competitors.filter(function (c) { return c && c.homeAway === 'away'; })[0] || competitors[1];
      if (!home || !away || !home.team || !away.team) return;

      var st = ev.status && ev.status.type ? ev.status.type : {};
      var rawState = String(st.state || 'pre');
      var state = rawState === 'in' || rawState === 'post' ? rawState : 'pre';
      var statusText = cleanText(st.shortDetail || st.detail || st.description || (state === 'post' ? 'FT' : state === 'in' ? 'LIVE' : 'Programmata'), 32);
      var dateStr = typeof ev.date === 'string' && !Number.isNaN(Date.parse(ev.date)) ? ev.date : '';

      out.push({
        id: cleanText(ev.id || (home.team.id + '-' + away.team.id), 40),
        feedId: feed ? feed.id : '',
        league: leagueName,
        leagueShort: feed ? feed.short : leagueName,
        date: dateStr,
        state: state,
        statusText: statusText,
        clock: state === 'in' ? cleanText(ev.status && ev.status.displayClock, 16) : '',
        venue: cleanText(comp.venue && comp.venue.fullName, 70),
        home: {
          name: cleanText(home.team.displayName || home.team.name, 50),
          short: cleanText(home.team.abbreviation || home.team.shortDisplayName || home.team.displayName, 14)
        },
        away: {
          name: cleanText(away.team.displayName || away.team.name, 50),
          short: cleanText(away.team.abbreviation || away.team.shortDisplayName || away.team.displayName, 14)
        },
        homeScore: parseScore(home.score),
        awayScore: parseScore(away.score),
        source: 'espn-public'
      });
    });
    return out;
  }

  function fetchLeague(feedId, fetchImpl) {
    var feed = feedById(feedId);
    if (!feed) return Promise.resolve({ feed: null, matches: [], ok: false, error: 'Lega non trovata' });
    var fn = fetchImpl || (typeof fetch === 'function' ? fetch : null);
    if (!fn) return Promise.resolve({ feed: feed, matches: [], ok: false, error: 'fetch non disponibile' });
    var url = BASE_URL + feed.leagueId + '/scoreboard';
    var opts = {};
    if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
      opts.signal = AbortSignal.timeout(7000);
    }
    return fn(url, opts)
      .then(function (res) {
        if (!res || !res.ok) throw new Error('HTTP ' + (res ? res.status : 0));
        return res.json();
      })
      .then(function (data) {
        return { feed: feed, matches: parseScoreboard(data, feed), ok: true, fetchedAt: new Date().toISOString() };
      })
      .catch(function (err) {
        return { feed: feed, matches: [], ok: false, error: cleanText(err && err.message ? err.message : 'rete non disponibile', 80) };
      });
  }

  function fetchAll(fetchImpl, ids) {
    var list = Array.isArray(ids) && ids.length ? ids : FEEDS.map(function (f) { return f.id; });
    return Promise.all(list.map(function (id) { return fetchLeague(id, fetchImpl); })).then(function (results) {
      var matches = [];
      var okCount = 0;
      results.forEach(function (r) {
        if (r.ok) okCount++;
        r.matches.forEach(function (m) { matches.push(m); });
      });
      var rank = { in: 0, pre: 1, post: 2 };
      matches.sort(function (a, b) {
        if (rank[a.state] !== rank[b.state]) return rank[a.state] - rank[b.state];
        var ta = a.date ? Date.parse(a.date) : 0;
        var tb = b.date ? Date.parse(b.date) : 0;
        return a.state === 'post' ? tb - ta : ta - tb;
      });
      return { results: results, matches: matches, okCount: okCount, totalCount: results.length, fetchedAt: new Date().toISOString() };
    });
  }

  var api = {
    BASE_URL: BASE_URL,
    FEEDS: FEEDS,
    feedById: feedById,
    parseScoreboard: parseScoreboard,
    fetchLeague: fetchLeague,
    fetchAll: fetchAll
  };

  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.LiveFeed = api;
})(typeof window !== 'undefined' ? window : globalThis);
