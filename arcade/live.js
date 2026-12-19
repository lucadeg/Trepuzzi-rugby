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
    customMatch: null,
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
      ul.appendChild(li);
    });
  }

  function compName(id) {
    var c = C.COMPETITIONS.filter(function (x) { return x.id === id; })[0];
    return c ? c.shortName : 'Sfida libera';
  }

  function turboHref(home, away, compId) {
    var lvl = C.suggestedDifficulty(home, away);
    var params = new URLSearchParams({
      home: home.short,
      away: away.short,
      comp: compName(compId),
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
      $('matchup-info').textContent = '';
      return;
    }
    err.hidden = true;
    $('btn-sim').disabled = false;
    var lvl = C.suggestedDifficulty(home, away);
    var compId = home.comp === away.comp ? home.comp : state.comp;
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

  function finishSimulation() {
    stopTimer();
    var sim = state.sim;
    if (!sim) return;
    $('live-clock').textContent = '80’ / 80’ · Finale';
    $('live-fill').style.width = '100%';
    $('live-meter').setAttribute('aria-label', 'Partita conclusa: 80 minuti su 80');
    $('lb-home-score').textContent = String(sim.score.home);
    $('lb-away-score').textContent = String(sim.score.away);
    $('btn-pause').disabled = true;
    $('btn-skip').disabled = true;
    renderStats(sim);
    var shareUrl = new URL('./', location.href);
    shareUrl.hash = 'sim=' + sim.home.id + '.' + sim.away.id + '.' + sim.seed;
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
      comp: compName(state.comp),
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
    $('btn-live-turbo').href = turboHref(home, away, home.comp === away.comp ? home.comp : state.comp);

    var delay = Number($('sel-speed').value);
    if (delay === 0) {
      sim.timeline.forEach(appendEvent);
      state.cursor = sim.timeline.length;
      finishSimulation();
    } else {
      tick();
      state.timer = setInterval(tick, delay);
    }
    $('live-panel').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  $('sel-home').addEventListener('change', function () { state.homeId = this.value; updateMatchupInfo(); });
  $('sel-away').addEventListener('change', function () { state.awayId = this.value; updateMatchupInfo(); });
  $('btn-sim').addEventListener('click', startSimulation);
  $('btn-rerun').addEventListener('click', startSimulation);
  $('btn-pause').addEventListener('click', function () {
    state.paused = !state.paused;
    this.textContent = state.paused ? 'Riprendi' : 'Pausa';
  });
  $('btn-skip').addEventListener('click', function () {
    if (!state.sim) return;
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
  var reqHome = C.teamById(qp.get('home')), reqAway = C.teamById(qp.get('away'));
  if (reqHome && reqAway && reqHome.id !== reqAway.id) { state.homeId = reqHome.id; state.awayId = reqAway.id; }

  renderTabs();
  renderMatches();
  updateSelectors();
  renderHistory();

  // Carica tutti i 6 gironi nazionali Serie B (60 squadre) e lo stato delle formazioni ufficiali
  fetch('../../data/serie-b-gironi.json')
    .then(function (res) { return res.ok ? res.json() : null; })
    .then(function (data) {
      if (!data || !Array.isArray(data.teams)) return;
      C.registerTeams(data.teams);
      updateSelectors(true);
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
    filtered.slice(0, 18).forEach(function (m) {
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
              var th = { id: 'live-' + m.id + '-h', comp: 'major', name: m.home.name, short: m.home.short, color: '#b3202b', pack: 84, backs: 84, defense: 83, kicking: 82, discipline: 79 };
              var ta = { id: 'live-' + m.id + '-a', comp: 'major', name: m.away.name, short: m.away.short, color: '#1b4f8a', pack: 84, backs: 84, defense: 83, kicking: 82, discipline: 79 };
              startSimulation(null, { home: th, away: ta });
            }
          })
        ])
      ]);
      ul.appendChild(card);
    });
  }

  function loadPublicLive() {
    if (!LF || !$('pl-status')) return;
    $('pl-status').textContent = 'Aggiornamento…';
    LF.fetchAll().then(function (res) {
      state.plMatches = res.matches;
      var hhmm = new Date(res.fetchedAt).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
      $('pl-status').textContent = res.okCount > 0
        ? (res.matches.length + ' partite · ' + res.okCount + '/' + res.totalCount + ' feed · ' + hhmm)
        : 'Feed live non raggiungibile';
      renderPublicTabs();
      renderPublicList();
    }).catch(function () {
      $('pl-status').textContent = 'Feed live non raggiungibile';
    });
  }

  if ($('btn-pl-refresh')) {
    $('btn-pl-refresh').addEventListener('click', loadPublicLive);
  }
  if ($('pl-auto')) {
    $('pl-auto').addEventListener('change', function () {
      if (state.plTimer) { clearInterval(state.plTimer); state.plTimer = null; }
      if (this.checked) state.plTimer = setInterval(loadPublicLive, 60000);
    });
  }
  renderPublicTabs();
  loadPublicLive();

  var simMatch = /^#sim=([a-z0-9-]+)\.([a-z0-9-]+)\.(\d{1,10})$/.exec(location.hash);
  if (simMatch) {
    var sh = C.teamById(simMatch[1]), sa = C.teamById(simMatch[2]);
    if (sh && sa && sh.id !== sa.id) {
      state.homeId = sh.id;
      state.awayId = sa.id;
      updateSelectors();
      $('sel-speed').value = '0';
      startSimulation(Number(simMatch[3]));
    }
  }
})();
