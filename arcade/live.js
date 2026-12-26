(function () {
  'use strict';
  var C = window.MatchesCatalog;
  var LF = window.LiveFeed;
  var $ = function (id) { return document.getElementById(id); };
  var HIST_KEY = 'trepuzzi.sim.history.v1';

  var state = {
    comp: 'serie-b',
    homeId: 'trepuzzi',
    awayId: 'partenope',
    sim: null,
    cursor: 0,
    timer: null,
    paused: false,
    serieBFixtures: null,
    plFilter: 'all',
    plMatches: [],
    plTimer: null,
    pair: null,
    finished: false,
    visibleMatches: 18,
    fetching: false,
    lineups: {}
  };

  function el(tag, attrs, kids) {
    var node = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === 'text') node.textContent = attrs[k];
      else if (k === 'class') node.className = attrs[k];
      else if (k.slice(0, 2) === 'on') node.addEventListener(k.slice(2), attrs[k]);
      else node.setAttribute(k, attrs[k]);
    });
    (kids || []).forEach(function (kid) {
      if (kid) node.appendChild(typeof kid === 'string' ? document.createTextNode(kid) : kid);
    });
    return node;
  }

  function warnStorage() {
    $('storage-note').textContent = 'Salvataggio storico non disponibile in questo browser. Le simulazioni restano comunque giocabili.';
    $('storage-note').hidden = false;
  }

  function readHistory() {
    try {
      var raw = JSON.parse(localStorage.getItem(HIST_KEY) || '[]');
      return Array.isArray(raw) ? raw.filter(function (x) { return x && typeof x.home === 'string' && typeof x.away === 'string' && Number.isSafeInteger(x.hs) && Number.isSafeInteger(x.as); }).slice(0, 12) : [];
    } catch {
      warnStorage();
      return [];
    }
  }

  function saveHistory(entry) {
    try {
      var list = readHistory();
      if (list.some(item => item.replay === entry.replay)) return;
      list.unshift(entry);
      localStorage.setItem(HIST_KEY, JSON.stringify(list.slice(0, 12)));
    } catch {
      warnStorage();
    }
  }

  function renderHistory() {
    var list = readHistory();
    var panel = $('history-panel');
    var ul = $('hist-list');
    ul.replaceChildren();
    if (!list.length) { panel.hidden = true; return; }
    panel.hidden = false;
    list.forEach(function (item) {
      var li = el('li', { style: 'padding:.35rem 0;border-bottom:1px solid var(--line)' }, [
        el('strong', { text: item.home + ' ' + item.hs + '–' + item.as + ' ' + item.away }),
        ' · ' + (item.comp || 'Sfida libera') + ' (Simulazione)'
      ]);
      if (parseReplay(item.replay)) {
        li.appendChild(el('button', { type:'button', 'class':'btn alt', 'data-i18n':'games.replay',
          text:'Replay', onclick:() => openReplay(item.replay) }));
      }
      ul.appendChild(li);
    });
  }

  function compName(id) {
    var c = C.COMPETITIONS.filter(function (x) { return x.id === id; })[0];
    return c ? c.shortName : 'Sfida libera';
  }

  function turboHref(home, away, compId, title) {
    var lvl = C.suggestedDifficulty(home, away);
    var params = new URLSearchParams({
      home: home.short,
      away: away.short,
      comp: title || compName(compId),
      lvl: lvl
    });
    return '../turbo/?' + params.toString();
  }

  function updateSelectors(rebuild) {
    var h = $('sel-home'), a = $('sel-away');
    if (rebuild || !h.options.length) {
      h.replaceChildren();
      a.replaceChildren();
      C.COMPETITIONS.forEach(function (comp) {
        var gh = el('optgroup', { label: comp.name });
        var ga = el('optgroup', { label: comp.name });
        C.teamsByCompetition(comp.id).forEach(function (t) {
          var gTag = (comp.id === 'serie-b' && t.girone) ? ' [G' + t.girone + ']' : '';
          gh.appendChild(el('option', { value: t.id, text: t.name + gTag + ' (' + Math.round(C.overall(t)) + ')' }));
          ga.appendChild(el('option', { value: t.id, text: t.name + gTag + ' (' + Math.round(C.overall(t)) + ')' }));
        });
        h.appendChild(gh);
        a.appendChild(ga);
      });
    }
    h.value = state.homeId;
    a.value = state.awayId;
    updateMatchupInfo();
  }

  function renderLineupStatus(home, away) {
    var box = $('lineups-panel');
    if (!box) return;
    box.replaceChildren();
    var hasAny = home.comp === 'serie-b' || away.comp === 'serie-b';
    if (!hasAny) { box.hidden = true; return; }
    box.hidden = false;
    box.appendChild(el('strong', { text: 'Formazioni ufficiali Serie B (fonti pubbliche)' }));
    [home, away].forEach(function (team) {
      if (team.comp !== 'serie-b') return;
      var rec = state.lineups[team.id];
      var p = el('p', { 'class': 'note', style: 'margin:.35rem 0 0' });
      if (rec && rec.status === 'verified' && Array.isArray(rec.xv) && rec.xv.length === 15) {
        p.textContent = team.short + ': XV ufficiale pubblicato (' + rec.xv.map(function (x) { return x.number + ' ' + x.name; }).join(', ') + ').';
      } else {
        var label = rec && rec.status === 'manual_review' ? 'In verifica editoriale' : 'In attesa di pubblicazione sui canali ufficiali';
        p.append(document.createTextNode(team.short + ': ' + label));
        if (rec && rec.source && rec.source.indexOf('https://') === 0) {
          p.append(document.createTextNode(' · '), el('a', { href: rec.source, rel: 'noopener', target: '_blank', text: 'Fonte' }));
        }
      }
      box.appendChild(p);
    });
  }

  function updateMatchupInfo() {
    var home = C.teamById(state.homeId), away = C.teamById(state.awayId);
    var err = $('sim-error');
    if (!home || !away || home.id === away.id) {
      err.textContent = 'Seleziona due squadre diverse.';
      err.hidden = false;
      $('btn-sim').disabled = true;
      $('btn-turbo').hidden = true;
      $('lineups-panel').hidden = true;
      $('matchup-info').textContent = '';
      return;
    }
    err.hidden = true;
    $('btn-sim').disabled = false;
    $('btn-turbo').hidden = false;
    var lvl = C.suggestedDifficulty(home, away);
    var compId = home.comp === away.comp ? home.comp : null;
    $('matchup-info').textContent =
      home.short + ' (mischia ' + home.pack + ', trequarti ' + home.backs + ', difesa ' + home.defense + ') vs ' +
      away.short + ' (mischia ' + away.pack + ', trequarti ' + away.backs + ', difesa ' + away.defense + ') · ' +
      'Difficoltà consigliata in Turbo: ' + lvl + '.';
    $('btn-turbo').href = turboHref(home, away, compId);
    renderLineupStatus(home, away);
  }

  function renderTabs() {
    var nav = $('comp-tabs');
    nav.replaceChildren();
    C.COMPETITIONS.forEach(function (comp) {
      var b = el('button', {
        type: 'button',
        'class': 'btn' + (state.comp === comp.id ? ' go' : ' alt'),
        'aria-pressed': String(state.comp === comp.id),
        text: comp.name,
        onclick: function () {
          state.comp = comp.id;
          var list = C.matchesByCompetition(comp.id);
          if (list.length) {
            state.homeId = list[0].home;
            state.awayId = list[0].away;
          }
          renderTabs();
          renderMatches();
          updateSelectors();
        }
      });
      nav.appendChild(b);
    });
    var active = C.COMPETITIONS.filter(function (x) { return x.id === state.comp; })[0];
    $('comp-desc').textContent = active ? active.description + ' (Stagione ' + active.season + ')' : '';
  }

  function renderMatches() {
    var ul = $('match-list');
    ul.replaceChildren();
    var list = (state.comp === 'serie-b' && state.serieBFixtures && state.serieBFixtures.length)
      ? state.serieBFixtures.concat(C.matchesByCompetition('serie-b').filter(function (x) { return x.id === 'sb-derby' || x.id === 'sb-sic'; }))
      : C.matchesByCompetition(state.comp);
    list.forEach(function (m) {
      var home = C.teamById(m.home), away = C.teamById(m.away);
      if (!home || !away) return;
      var badge = m.officialScore
        ? el('span', { 'class': 'tag official', text: 'Ufficiale: ' + m.officialScore[0] + '–' + m.officialScore[1] })
        : el('span', { 'class': 'tag', text: 'Simulazione' });
      var card = el('li', { 'class': 'match-card' }, [
        el('div', { 'class': 'match-meta' }, [el('span', { text: m.label + ' · ' + m.date }), badge]),
        el('div', { 'class': 'match-teams', text: home.name + ' vs ' + away.name }),
        el('div', { 'class': 'row' }, [
          el('button', {
            type: 'button',
            'class': 'btn go',
            text: m.officialScore ? 'Simula rivincita' : 'Simula live',
            onclick: function () {
              state.homeId = home.id;
              state.awayId = away.id;
              updateSelectors();
              startSimulation();
            }
          }),
          el('a', { 'class': 'btn alt', href: turboHref(home, away, m.comp), text: 'Gioca in Turbo' })
        ])
      ]);
      ul.appendChild(card);
    });
  }

  function stopTimer() {
    if (state.timer) {
      clearInterval(state.timer);
      state.timer = null;
    }
  }

  function renderStats(sim) {
    var wrap = $('live-stats');
    wrap.replaceChildren();
    wrap.hidden = false;
    wrap.appendChild(el('h3', { text: 'Statistiche finali (simulazione)' }));
    var tb = el('table', {}, [
      el('caption', { 'class': 'note', text: sim.home.short + ' vs ' + sim.away.short + ' — 80 minuti' }),
      el('thead', {}, [el('tr', {}, [
        el('th', { scope: 'col', text: sim.home.short }),
        el('th', { scope: 'col', text: 'Voce' }),
        el('th', { scope: 'col', text: sim.away.short })
      ])])
    ]);
    var body = el('tbody');
    var rows = [
      ['Meta', sim.stats.home.tries, sim.stats.away.tries],
      ['Trasformazioni', sim.stats.home.conversions, sim.stats.away.conversions],
      ['Calci piazzati', sim.stats.home.penalties, sim.stats.away.penalties],
      ['Drop goal', sim.stats.home.drops, sim.stats.away.drops],
      ['Cartellini gialli', sim.stats.home.yellows, sim.stats.away.yellows],
      ['Possesso', sim.stats.home.possession + '%', sim.stats.away.possession + '%'],
      ['Territorio', sim.stats.home.territory + '%', sim.stats.away.territory + '%'],
      ['Palle recuperate', sim.stats.home.turnovers, sim.stats.away.turnovers]
    ];
    rows.forEach(function (r) {
      body.appendChild(el('tr', {}, [
        el('td', { text: String(r[1]) }),
        el('th', { scope: 'row', text: r[0] }),
        el('td', { text: String(r[2]) })
      ]));
    });
    tb.appendChild(body);
    wrap.appendChild(el('div', { 'class': 'table-scroll', role: 'region', 'aria-label': 'Statistiche finali', tabindex: '0' }, [tb]));
  }

  // External fixtures use the same neutral ratings on both sides. Store just the
  // public names and feed ID, so a replay needs neither a live feed nor a score.
  function feedPair(feedId, home, away) {
    const feed = LF?.feedById(feedId);
    if (!feed) return null;
    const valid = (value, limit) => typeof value === 'string' && value.trim().length &&
      value.length <= limit && !/[<>\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/.test(value);
    function side(team, id) {
      if (!valid(team?.name, 50) || !valid(team?.short,14)) return null;
      return { id, comp:'major', name:team.name, short:team.short, pack:84, backs:84,
        defense:83, kicking:82, discipline:79, color:id === 'feed-home' ? '#b3202b' : '#1b4f8a' };
    }
    const a = side(home,'feed-home'), b = side(away,'feed-away');
    return a && b && a.name !== b.name ? {home:a, away:b, feedId, title:feed.short} : null;
  }

  function replayKey(pair, seed) {
    const {home,away,feedId} = pair;
    if (!feedId) return '#sim=' + home.id + '.' + away.id + '.' + seed;
    return '#fixture1=' + encodeURIComponent(JSON.stringify([
      seed,feedId,home.name,home.short,away.name,away.short
    ]));
  }
  function parseReplay(fragment) {
    if (typeof fragment !== 'string' || fragment.length > 2000) return null;
    let seed, pair;
    const ids = /^#sim=([a-z0-9-]+)\.([a-z0-9-]+)\.(\d{1,10})$/.exec(fragment);
    if (ids) {
      const home = C.teamById(ids[1]), away = C.teamById(ids[2]);
      if (home && away && home.id !== away.id) pair = {home,away};
      seed = Number(ids[3]);
    } else if (fragment.startsWith('#fixture1=')) {
      try {
        const data = JSON.parse(decodeURIComponent(fragment.slice('#fixture1='.length)));
        if (!Array.isArray(data) || data.length !== 6) return null;
        seed = data[0];
        pair = feedPair(data[1], {name:data[2], short:data[3]}, {name:data[4], short:data[5]});
      } catch { return null; }
    }
    return pair && Number.isInteger(seed) && seed >= 0 && seed <= 0xffffffff ? {pair,seed} : null;
  }

  function openReplay(fragment) {
    const parsed = parseReplay(fragment);
    if (!parsed) return false;
    const {pair,seed} = parsed;
    if (!pair.feedId) {
      selectPair(pair.home,pair.away);
    }
    $('sel-speed').value = '0';
    startSimulation(seed,pair);
    return true;
  }
  function selectPair(home,away) {
    if (!home || !away || home.id === away.id) return;
    state.homeId = home.id;
    state.awayId = away.id;
    if (home.comp === away.comp && home.comp !== state.comp) {
      state.comp = home.comp;
      renderTabs();
      renderMatches();
    }
    updateSelectors();
  }

  function finishSimulation() {
    stopTimer();
    var sim = state.sim;
    if (!sim || state.finished) return;
    state.finished = true;
    $('btn-pause').textContent = 'Pausa';
    $('live-clock').textContent = '80’ / 80’ · Finale';
    $('live-fill').style.width = '100%';
    $('live-meter').setAttribute('aria-label', 'Partita conclusa: 80 minuti su 80');
    $('lb-home-score').textContent = String(sim.score.home);
    $('lb-away-score').textContent = String(sim.score.away);
    $('btn-pause').disabled = true;
    $('btn-skip').disabled = true;
    renderStats(sim);
    var shareUrl = new URL('./', location.href);
    shareUrl.hash = replayKey(state.pair, sim.seed);
    var shareBox = el('div', { 'class': 'row' }, [
      el('input', { type: 'url', readonly: 'readonly', 'aria-label': 'Link simulazione', value: shareUrl.href, style: 'flex:1;min-width:12rem;font:inherit;color:var(--ink);background:var(--bg);border:1px solid var(--line);border-radius:.5rem;padding:.5rem .7rem;min-height:44px' }),
      el('button', {
        type: 'button',
        'class': 'btn alt',
        text: 'Copia link simulazione',
        onclick: function () {
          var btn = this;
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(shareUrl.href).then(function () { btn.textContent = 'Link copiato'; }).catch(function () { btn.textContent = 'Copia manuale'; });
          } else { btn.textContent = 'Copia manuale'; }
        }
      })
    ]);
    $('live-stats').appendChild(shareBox);
    saveHistory({
      home: sim.home.short,
      away: sim.away.short,
      hs: sim.score.home,
      as: sim.score.away,
      comp: state.pair.title,
      replay: shareUrl.hash,
      at: new Date().toISOString()
    });
    renderHistory();
  }

  function appendEvent(ev) {
    $('live-clock').textContent = ev.minute + '’ / 80’';
    $('live-fill').style.width = Math.min(100, Math.round((ev.minute / 80) * 100)) + '%';
    $('live-meter').setAttribute('aria-label', 'Minuto ' + ev.minute + ' su 80');
    $('lb-home-score').textContent = String(ev.score.home);
    $('lb-away-score').textContent = String(ev.score.away);
    var li = el('li', { 'class': ev.kind === 'try' ? 'ev-try' : ev.kind === 'yellow' ? 'ev-card' : '' }, [
      el('strong', { text: ev.minute + '’ ' }),
      ev.text
    ]);
    $('live-log').prepend(li);
  }

  function tick() {
    if (state.paused || !state.sim) return;
    if (state.cursor >= state.sim.timeline.length) {
      finishSimulation();
      return;
    }
    appendEvent(state.sim.timeline[state.cursor++]);
    if (state.cursor >= state.sim.timeline.length) {
      finishSimulation();
    }
  }

  function startSimulation(forcedSeed, overrideTeams) {
    stopTimer();
    var home = overrideTeams ? overrideTeams.home : C.teamById(state.homeId);
    var away = overrideTeams ? overrideTeams.away : C.teamById(state.awayId);
    if (!home || !away || home.id === away.id) return;
    var seed = Number.isInteger(forcedSeed) && forcedSeed >= 0
      ? (forcedSeed >>> 0)
      : ((Date.now() ^ Math.floor(Math.random() * 4294967296)) >>> 0);
    var sim = C.simulateMatch(home, away, seed);
    state.pair = { home, away, feedId:overrideTeams?.feedId,
      title:overrideTeams?.title || compName(home.comp === away.comp ? home.comp : null) };
    state.finished = false;
    state.sim = sim;
    state.cursor = 0;
    state.paused = false;

    $('live-panel').hidden = false;
    $('live-stats').hidden = true;
    $('live-log').replaceChildren();
    $('lb-home-name').textContent = home.name;
    $('lb-away-name').textContent = away.name;
    $('lb-home-score').textContent = '0';
    $('lb-away-score').textContent = '0';
    $('live-clock').textContent = '0’ / 80’';
    $('live-fill').style.width = '0%';
    $('btn-pause').disabled = false;
    $('btn-pause').textContent = 'Pausa';
    $('btn-skip').disabled = false;
    $('btn-live-turbo').href = turboHref(home, away, null, state.pair.title);
    if (Number($('sel-speed').value)) tick();
    changeSpeed();
    $('lt').tabIndex = -1;
    $('lt').focus({preventScroll:true});
    $('live-panel').scrollIntoView({
      behavior:matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block:'start'
    });
  }

  function changeSpeed() {
    stopTimer();
    if (!state.sim || state.finished) return;
    const delay = Number($('sel-speed').value);
    if (!delay) {
      while (state.cursor < state.sim.timeline.length) appendEvent(state.sim.timeline[state.cursor++]);
      finishSimulation();
    } else if (!state.paused) {
      state.timer = setInterval(tick, delay);
    }
  }

  $('sel-speed').addEventListener('change', changeSpeed);
  $('sel-home').addEventListener('change', function () { state.homeId = this.value; updateMatchupInfo(); });
  $('sel-away').addEventListener('change', function () { state.awayId = this.value; updateMatchupInfo(); });
  $('btn-sim').addEventListener('click', () => startSimulation());
  $('btn-rerun').addEventListener('click', () => startSimulation(null, state.pair));
  $('btn-pause').addEventListener('click', function () {
    if (state.finished) return;
    state.paused = !state.paused;
    this.textContent = state.paused ? 'Riprendi' : 'Pausa';
    changeSpeed();
  });
  $('btn-skip').addEventListener('click', function () {
    if (!state.sim || state.finished) return;
    while (state.cursor < state.sim.timeline.length) appendEvent(state.sim.timeline[state.cursor++]);
    finishSimulation();
  });
  $('btn-clear-hist').addEventListener('click', function () {
    try { localStorage.removeItem(HIST_KEY); } catch { warnStorage(); }
    renderHistory();
  });

  // Parametri URL opzionali (?comp=six-nations&home=...&away=...) e replay (#sim=home.away.seed)
  var qp = new URLSearchParams(location.search);
  var reqComp = qp.get('comp');
  if (reqComp && C.COMPETITIONS.some(function (c) { return c.id === reqComp; })) state.comp = reqComp;
  if (reqComp) {
    const first = C.matchesByCompetition(state.comp)[0];
    if (first) { state.homeId = first.home; state.awayId = first.away; }
  }

  renderTabs();
  renderMatches();
  updateSelectors();
  renderHistory();

  // Carica tutti i 6 gironi nazionali Serie B (60 squadre) e lo stato delle formazioni ufficiali
  const extendedTeams = fetch('../../data/serie-b-gironi.json', {signal:AbortSignal.timeout(8000)})
    .then(function (res) { return res.ok ? res.json() : null; })
    .then(function (data) {
      if (!data || !Array.isArray(data.teams)) return;
      C.registerTeams(data.teams);
      updateSelectors(true);
      renderHistory();
    })
    .catch(function () { /* fallback silenzioso al Girone 6 integrato */ });

  fetch('../../data/serie-b-lineups.json')
    .then(function (res) { return res.ok ? res.json() : null; })
    .then(function (data) {
      if (!data || !data.lineups) return;
      state.lineups = data.lineups;
      updateMatchupInfo();
    })
    .catch(function () { /* fallback silenzioso */ });

  // Sincronizza automaticamente il calendario ufficiale Serie B Girone 6
  fetch('../../fixtures-2026-27.json')
    .then(function (res) { return res.ok ? res.json() : null; })
    .then(function (data) {
      if (!data) return;
      var merged = C.mergeOfficialFixtures(data);
      if (merged.length) {
        state.serieBFixtures = merged;
        if (state.comp === 'serie-b') renderMatches();
      }
    })
    .catch(function () { /* fallback silenzioso al catalogo integrato */ });

  function formatKickoff(iso) {
    if (!iso) return '';
    try {
      var d = new Date(iso);
      return d.toLocaleString('it-IT', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
    } catch { return iso.slice(0, 10); }
  }

  function renderPublicTabs() {
    var nav = $('pl-tabs');
    if (!nav || !LF) return;
    nav.replaceChildren();
    var opts = [{ id: 'all', short: 'Tutte (' + state.plMatches.length + ')' }].concat(
      LF.FEEDS.map(function (f) {
        var n = state.plMatches.filter(function (m) { return m.feedId === f.id; }).length;
        return { id: f.id, short: f.short + (n ? ' (' + n + ')' : '') };
      })
    );
    opts.forEach(function (opt) {
      nav.appendChild(el('button', {
        type: 'button',
        'class': 'btn' + (state.plFilter === opt.id ? ' go' : ' alt'),
        'aria-pressed': String(state.plFilter === opt.id),
        text: opt.short,
        onclick: function () {
          state.plFilter = opt.id;
          state.visibleMatches = 18;
          renderPublicTabs();
          renderPublicList();
        }
      }));
    });
  }

  function renderPublicList() {
    var ul = $('pl-list');
    if (!ul) return;
    ul.replaceChildren();
    var filtered = state.plFilter === 'all'
      ? state.plMatches
      : state.plMatches.filter(function (m) { return m.feedId === state.plFilter; });
    if (!filtered.length) {
      ul.appendChild(el('li', { 'class': 'note', text: 'Nessuna partita disponibile al momento per questo filtro.' }));
      return;
    }
    filtered.slice(0, state.visibleMatches).forEach(function (m) {
      var badgeCls = m.state === 'in' ? 'tag live-now' : m.state === 'post' ? 'tag official' : 'tag';
      var badgeText = m.state === 'in'
        ? ('LIVE ' + (m.clock || m.statusText))
        : m.state === 'post'
          ? ('Finale · ' + (m.homeScore != null ? m.homeScore : '–') + '–' + (m.awayScore != null ? m.awayScore : '–'))
          : (formatKickoff(m.date) || m.statusText);
      var scoreLine = m.state === 'pre'
        ? m.home.name + ' vs ' + m.away.name
        : m.home.name + ' ' + (m.homeScore != null ? m.homeScore : '–') + '–' + (m.awayScore != null ? m.awayScore : '–') + ' ' + m.away.name;
      var tParams = new URLSearchParams({ home: m.home.short, away: m.away.short, comp: m.leagueShort, lvl: 'normale' });
      var card = el('li', { 'class': 'match-card' }, [
        el('div', { 'class': 'match-meta' }, [el('span', { text: m.leagueShort }), el('span', { 'class': badgeCls, text: badgeText })]),
        el('div', { 'class': 'match-teams', text: scoreLine }),
        m.venue ? el('div', { 'class': 'note', text: m.venue }) : null,
        el('div', { 'class': 'row' }, [
          el('a', { 'class': 'btn go', href: '../turbo/?' + tParams.toString(), text: 'Gioca in Turbo' }),
          el('button', {
            type: 'button',
            'class': 'btn alt',
            text: 'Simula rivincita',
            onclick: function () {
              const pair = feedPair(m.feedId, m.home, m.away);
              if (pair) startSimulation(null, pair);
            }
          })
        ])
      ]);
      ul.appendChild(card);
    });
    if (filtered.length > state.visibleMatches) {
      ul.appendChild(el('li', {}, [el('button', { type:'button', 'class':'btn alt', 'data-i18n':'games.more',
        text:'Show more', onclick:() => {
          const index = state.visibleMatches;
          state.visibleMatches += 18;
          renderPublicList();
          const item = ul.children[index];
          item.tabIndex = -1;
          item.focus();
        }
      })]));
    }
  }

  function loadPublicLive() {
    if (!LF || !$('pl-status') || state.fetching) return;
    state.fetching = true;
    $('btn-pl-refresh').disabled = true;
    $('pl-status').removeAttribute('data-i18n');
    $('pl-status').textContent = 'Aggiornamento…';
    LF.fetchAll().then(function (res) {
      if (!res.okCount && state.plMatches.length) throw Error('No current scores');
      state.plMatches = res.matches;
      var hhmm = new Date(res.fetchedAt).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
      $('pl-status').textContent = res.okCount > 0
        ? (res.matches.length + ' partite · ' + res.okCount + '/' + res.totalCount + ' feed · ' + hhmm)
        : 'Feed live non raggiungibile';
      renderPublicTabs();
      renderPublicList();
    }).catch(function () {
      const status = $('pl-status');
      if (state.plMatches.length) {
        const label = el('span', { 'data-i18n':'games.stale', text:'Results may be out of date' });
        status.replaceChildren(label);
      } else status.textContent = 'Feed live non raggiungibile';
    }).finally(() => {
      state.fetching = false;
      $('btn-pl-refresh').disabled = false;
    });
  }

  if ($('btn-pl-refresh')) {
    $('btn-pl-refresh').addEventListener('click', loadPublicLive);
  }
  if ($('pl-auto')) {
    $('pl-auto').addEventListener('change', function () {
      if (state.plTimer) { clearInterval(state.plTimer); state.plTimer = null; }
      if (this.checked) state.plTimer = setInterval(() => { if (!document.hidden) loadPublicLive(); }, 60000);
    });
  }
  renderPublicTabs();
  loadPublicLive();

  // Give late-loading Serie B clubs one chance to resolve. A delayed request
  // must never replace a simulation that the player has already started.
  let selection = 0;
  for (const id of ['sel-home','sel-away','comp-tabs']) {
    $(id).addEventListener(id === 'comp-tabs' ? 'click' : 'change', () => selection++);
  }
  async function restoreMatch() {
    const fragment = location.hash;
    const sim = state.sim, choice = selection;
    if (/^#(?:sim|fixture1)=/.test(fragment)) {
      if (openReplay(fragment)) return;
      await extendedTeams;
      if (fragment !== location.hash || sim !== state.sim || choice !== selection) return;
      if (!openReplay(fragment)) {
        const error = $('sim-error');
        error.hidden = false;
        error.replaceChildren(el('span', { 'data-i18n':'games.invalid', text:'Replay unavailable' }));
      }
      return;
    }
    if (!qp.has('home') || !qp.has('away')) return;
    if (!C.teamById(qp.get('home')) || !C.teamById(qp.get('away'))) await extendedTeams;
    if (fragment === location.hash && sim === state.sim && choice === selection)
      selectPair(C.teamById(qp.get('home')),C.teamById(qp.get('away')));
  }
  restoreMatch();
  window.addEventListener('hashchange', restoreMatch);
})();
