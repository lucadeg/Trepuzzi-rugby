/* Rugby Academy pubblica: tutto lato client, nessun server, nessun premio.
   Progressi solo in localStorage (con try/catch). Non importa i moduli "fantasy/academy-*". */
(function () {
  'use strict';
  var KEY = 'trepuzzi.academy.v1';
  var SRC = document.currentScript && document.currentScript.src;
  var CLOUD = window.academyCloud || null; // area riservata tesserati: progressi sull'account
  var D = null;
  var $ = function (id) { return document.getElementById(id); };

  /* ---------- utilità ---------- */
  function el(tag, attrs, kids) {
    var n = document.createElement(tag);
    for (var k in attrs || {}) {
      if (k === 'text') n.textContent = attrs[k];
      else if (k === 'class') n.className = attrs[k];
      else if (k.slice(0, 2) === 'on') n.addEventListener(k.slice(2), attrs[k]);
      else n.setAttribute(k, attrs[k]);
    }
    (kids || []).forEach(function (c) { if (c) n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return n;
  }
  function hash(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function rng(seed) { return function () { seed |= 0; seed = seed + 0x6D2B79F5 | 0; var t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function shuffle(a, r) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(r() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function today() { var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function dayNum(s) { return Math.floor(Date.parse(s + 'T00:00:00Z') / 864e5); }

  /* ---------- progressi ---------- */
  var S = { xp: 0, ans: 0, ok: 0, streak: 0, last: '', best: { surv: 0, time: 0 }, badges: {}, laws: {}, daily: '', scen: {} };
  function storageWarning() {
    if ($('academy-save-warning')) return;
    $('stats').after(el('p', { id:'academy-save-warning', role:'status', 'class':'note',
      'data-i18n':'games.unsaved', text:'Progress cannot be saved on this device.' }));
  }
  function load() {
    let record;
    try { record = CLOUD ? CLOUD.initial : JSON.parse(localStorage.getItem(KEY) || 'null'); }
    catch { storageWarning(); return; }
    if (!record || typeof record !== 'object') return;
    const count = v => Number.isSafeInteger(v) && v >= 0;
    for (const key of ['xp', 'ans', 'ok', 'streak']) if (count(record[key])) S[key] = record[key];
    S.ok = Math.min(S.ans, S.ok);
    if (!CLOUD) for (const key of ['train','daily']) {
      if (record.practice?.[key]) checkpoints.set(key, record.practice[key]);
    }
    for (const key of ['surv', 'time']) if (count(record.best?.[key])) S.best[key] = record.best[key];
    for (const key of ['last', 'daily']) if (typeof record[key] === 'string') S[key] = record[key];
    for (const key of ['badges', 'laws', 'scen']) {
      const value = record[key];
      if (value && typeof value === 'object' && !Array.isArray(value)) S[key] = value;
    }
  }
  function save() {
    if (CLOUD) { CLOUD.push(S); return; }
    try {
      localStorage.setItem(KEY, JSON.stringify({ ...S, practice:Object.fromEntries(checkpoints) }));
      $('academy-save-warning')?.remove();
    } catch { storageWarning(); }
  }
  function level() { return Math.floor(Math.sqrt(S.xp / 40)) + 1; }
  var BADGES = [
    ['first', 'Primo fischio', function () { return S.ans >= 1; }],
    ['c50', '50 risposte', function () { return S.ans >= 50; }],
    ['c200', '200 risposte', function () { return S.ans >= 200; }],
    ['acc', 'Precisione 80% (min. 40)', function () { return S.ans >= 40 && S.ok / S.ans >= 0.8; }],
    ['str3', 'Serie di 3 giorni', function () { return S.streak >= 3; }],
    ['daily', 'Sfida del giorno', function () { return !!S.daily; }],
    ['surv', 'Sopravvivenza: 15', function () { return S.best.surv >= 15; }],
    ['time', 'Contro il tempo: 12', function () { return S.best.time >= 12; }],
    ['scen', 'Arbitro: 15 scenari', function () { return Object.keys(S.scen).length >= 15; }],
    ['laws', 'Tutte le 21 Laws', function () { return Object.keys(S.laws).length >= 21; }]
  ];
  function checkBadges() { BADGES.forEach(function (b) { if (!S.badges[b[0]] && b[2]()) S.badges[b[0]] = 1; }); }
  function touchStreak() {
    var t = today();
    if (S.last === t) return;
    S.streak = (S.last && dayNum(t) - dayNum(S.last) === 1) ? S.streak + 1 : 1;
    S.last = t;
  }
  function record(q, good) {
    S.ans++; if (good) { S.ok++; S.xp += 10; } else S.xp += 2;
    S.laws[q.law] = 1; touchStreak(); checkBadges(); save(); renderStats();
  }
  function renderStats() {
    var n = level(), base = 40 * (n - 1) * (n - 1), next = 40 * n * n;
    var box = $('stats'); box.textContent = '';
    function st(v, l) { return el('div', { 'class': 'stat' }, [el('b', { text: String(v) }), el('span', { text: l })]); }
    var lv = st('Liv. ' + n, S.xp + ' XP');
    var b = el('div', { 'class': 'bar', role: 'progressbar', 'aria-label': 'Avanzamento al livello successivo', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(Math.round((S.xp - base) / (next - base) * 100)) }, [el('i', { style: 'width:' + Math.round((S.xp - base) / (next - base) * 100) + '%' })]);
    lv.appendChild(b); box.appendChild(lv);
    box.appendChild(st(S.ans ? Math.round(S.ok / S.ans * 100) + '%' : '–', 'Precisione (' + S.ans + ' risposte)'));
    box.appendChild(st(S.streak + ' g', 'Serie giornaliera'));
  }

  /* ---------- quiz engine ---------- */
  function prep(q, seed) { // mescola le opzioni in modo deterministico
    var idx = shuffle([0, 1, 2, 3], rng(hash(q.id + seed)));
    return { q: q, opts: idx.map(function (i) { return q.o[i]; }), c: idx.indexOf(q.c) };
  }
  function lawTitle(n) { return D.laws[n - 1].title; }
  function stage() { return $('stage'); }
  function focusStage() { stage().focus({ preventScroll: false }); }

  function askQuestion(p, opts) { // opts: onDone(good), idx, total, extra
    var q = p.q, box = el('div');
    box.appendChild(el('div', { 'class': 'hud' }, [el('span', { text: opts.hud }), el('span', { text: 'Legge ' + q.law + ' · ' + lawTitle(q.law) })]));
    if (q.u) box.appendChild(el('span', { 'class': 'tag up', text: 'Novità 2026' }));
    box.appendChild(el('p', { 'class': 'q', id: 'qtext', text: q.q }));
    var ul = el('ul', { 'class': 'opts', role: 'list' }), btns = [];
    var fb = el('div', { 'aria-live': 'polite' });
    let answered = false;
    let restore;
    p.opts.forEach(function (t, i) {
      var b = el('button', { type: 'button', text: t });
      function answer(restored) {
        if (answered || !box.isConnected) return;
        // A backgrounded tab may miss its timer tick. Reject late input before
        // changing either the timed result or the player's general progress.
        if (!restored && opts.expired?.()) return;
        answered = true;
        btns.forEach(function (x, j) { x.disabled = true; if (j === p.c) x.classList.add('ok'); });
        var good = i === p.c; if (!good) b.classList.add('ko');
        if (!restored) {
          opts.onAnswer?.(good, i);
          record(q, good);
        }
        var f = el('div', { 'class': 'fb ' + (good ? 'ok' : 'ko') }, [el('b', { text: good ? 'Esatto!' : 'Non proprio.' }), el('span', { text: q.e })]);
        var src = el('p', {}, [el('a', { href: q.s, rel: 'noopener', target: '_blank', text: 'Fonte World Rugby' + (q.cl ? ' (' + q.cl + ')' : '') })]);
        f.appendChild(src); fb.appendChild(f);
        var nx = el('button', { 'class': 'btn go', type: 'button', text: opts.last ? 'Vedi il risultato' : 'Avanti' });
        nx.addEventListener('click', function () { opts.onDone(good); });
        if (opts.manualNext !== false) { fb.appendChild(el('div', { 'class': 'row' }, [nx])); nx.focus(); }
      }
      b.addEventListener('click', () => answer(false));
      if (opts.previous === i) restore = () => answer(true);
      btns.push(b); ul.appendChild(el('li', {}, [b]));
    });
    box.appendChild(ul); box.appendChild(fb);
    var s = stage(); s.textContent = ''; s.appendChild(box);
    const question = $('qtext');
    question.tabIndex = -1;
    if (restore) restore(); else question.focus();
    return { btns: btns };
  }

  // Persist one small checkpoint per public quiz mode. Only IDs and option
  // indexes are retained. The official questions are read from the catalogue.
  const checkpoints = new Map();
  function checkpoint(mode) {
    const saved = checkpoints.get(mode);
    if (!saved || typeof saved.seed !== 'string' || !/^\d{1,16}$/.test(saved.seed) ||
        !Array.isArray(saved.ids) || !saved.ids.length || saved.ids.length > 10 ||
        new Set(saved.ids).size !== saved.ids.length || !Array.isArray(saved.answers) ||
        !Number.isInteger(saved.index) || saved.index < 0 || saved.index >= saved.ids.length ||
        ![saved.index, saved.index+1].includes(saved.answers.length) ||
        saved.answers.some(n => !Number.isInteger(n) || n < 0 || n > 3) ||
        (mode === 'daily' && saved.day !== today())) return null;
    const ids = new Map(D.questions.map(q => [q.id,q]));
    const list = saved.ids.map(id => ids.get(id));
    if (list.some(q => !q)) return null;
    if (mode === 'daily') {
      const expected = shuffle(D.questions, rng(hash('daily'+saved.day))).slice(0,10);
      if (list.length !== expected.length || list.some((q,i) => q !== expected[i])) return null;
    }
    return { list, saved };
  }
  function offerResume(title) {
    const current = checkpoint(cur);
    if (!current) return;
    const {list,saved} = current;
    const resume = el('button', { type:'button', 'class':'btn go', id:'resume-quiz',
      'data-i18n':'games.resume', text:'Resume', onclick:() => runSet(title,list,saved) });
    stage().appendChild(el('div', { 'class':'row checkpoint' }, [
      resume, el('strong',{text:(saved.index+1) + ' / ' + list.length})
    ]));
  }
  function runSet(title, list, previous, review = false) {
    const mode = cur;
    const set = previous || {
      seed:String(Date.now()), day:today(), ids:list.map(q => q.id), answers:[], index:0
    };
    const persist = !CLOUD && !review && (mode === 'train' || mode === 'daily');
    if (persist) { checkpoints.set(mode,set); save(); }
    function next() {
      if (set.index >= list.length) return finish();
      const i = set.index;
      askQuestion(prep(list[i], set.seed), {
        hud: title + ' · ' + (i + 1) + ' / ' + list.length,
        last: i === list.length - 1, previous:set.answers[i],
        onAnswer: (_, choice) => { set.answers[i] = choice; },
        onDone: () => {
          set.index++;
          if (persist && set.index < list.length) save();
          next();
        }
      });
    }
    function finish() {
      const mistakes = list.filter((q,i) => prep(q,set.seed).c !== set.answers[i]);
      const good = list.length - mistakes.length;
      if (persist) checkpoints.delete(mode);
      if (!review && mode === 'daily' && set.day === today() && S.daily !== set.day) {
        S.daily = set.day;
        S.xp += 20 + good * 2;
        checkBadges(); renderStats(); save();
      } else if (persist) save();
      result(title, good + ' / ' + list.length, good >= list.length * 0.8 ? 'Ottimo lavoro!' : good >= list.length * 0.5 ? 'Buon allenamento: rivedi le spiegazioni.' : 'Continua ad allenarti: le spiegazioni ti aiutano.');
      if (mistakes.length) {
        stage().querySelector('.result .row').appendChild(el('button', {
          type:'button', 'class':'btn alt', id:'review-errors', 'data-i18n':'academy.review',
          text:'Review mistakes', onclick:() => runSet(title,mistakes,null,true)
        }));
      }
    }
    next();
  }
  function result(title, big, msg, again) {
    var s = stage(); s.textContent = '';
    s.appendChild(el('div', { 'class': 'result' }, [el('h2', { text: title }), el('div', { 'class': 'big', text: big }), el('p', { text: msg }),
      el('div', { 'class': 'row', style: 'justify-content:center' }, [el('button', { 'class': 'btn go', type: 'button', text: 'Nuova sessione', onclick: function () { show(cur); } })])]));
    focusStage();
  }
  function pick(n, filter, r) { return shuffle(D.questions.filter(filter), r).slice(0, n); }

  /* ---------- modalità ---------- */
  var cur = 'train';
  var MODES = {
    learn: ['Impara', learn],
    train: ['Allenamento', train],
    daily: ['Sfida del giorno', daily],
    surv: ['Sopravvivenza', survival],
    time: ['Contro il tempo', timed],
    scen: ['Scenari arbitrali', scenarios],
    prog: ['Progressi', progress]
  };
  function tabs() {
    var nav = $('tabs'); nav.textContent = '';
    Object.keys(MODES).forEach(function (k) {
      var b = el('button', { type: 'button', 'aria-pressed': String(k === cur), text: MODES[k][0] });
      b.addEventListener('click', function () { show(k); });
      nav.appendChild(b);
    });
  }
  function show(k) { stopTimer(); cur = k; tabs(); MODES[k][1](); try { history.replaceState(null, '', '#' + k); } catch (e) { /* ignora */ } }

  function train() {
    var s = stage(); s.textContent = '';
    s.appendChild(el('h2', { text: 'Allenamento' }));
    s.appendChild(el('p', { text: '10 domande con spiegazione immediata e fonte. Scegli il livello e la Law.' }));
    offerResume('Allenamento');
    var lv = el('select', { id: 'lv' }, [el('option', { value: '0', text: 'Tutti i livelli' })].concat(D.levels.map(function (n, i) { return el('option', { value: String(i + 1), text: (i + 1) + '. ' + n }); })));
    var lw = el('select', { id: 'lw' }, [el('option', { value: '0', text: 'Tutte le Laws' })].concat(D.laws.map(function (l) { return el('option', { value: String(l.n), text: l.n + '. ' + l.title }); })));
    s.appendChild(el('label', { 'for': 'lv', text: 'Livello' })); s.appendChild(lv);
    s.appendChild(el('label', { 'for': 'lw', text: 'Law' })); s.appendChild(lw);
    s.appendChild(el('div', { 'class': 'row' }, [el('button', { 'class': 'btn go', type: 'button', text: 'Inizia', onclick: function () {
      var L = +lv.value, W = +lw.value;
      var list = pick(10, function (q) { return (!L || q.level === L) && (!W || q.law === W); }, rng(Date.now()));
      if (!list.length) { s.appendChild(el('p', { text: 'Nessuna domanda per questa combinazione: cambia filtro.' })); return; }
      runSet('Allenamento', list);
    } })]));
  }

  function daily() {
    var t = today(), s = stage(); s.textContent = '';
    s.appendChild(el('h2', { text: 'Sfida del giorno' }));
    s.appendChild(el('p', { text: 'Le stesse 10 domande per tutti, ogni giorno. Data: ' + t + '.' }));
    offerResume('Sfida del giorno');
    if (S.daily === t) s.appendChild(el('p', { text: 'Sfida di oggi già completata: torna domani per la prossima!' }));
    s.appendChild(el('div', { 'class': 'row' }, [el('button', { 'class': 'btn go', type: 'button', text: S.daily === t ? 'Rigioca (nessun bonus)' : 'Inizia', onclick: function () {
      var list = shuffle(D.questions, rng(hash('daily' + t))).slice(0, 10);
      runSet('Sfida del giorno', list);
    } })]));
  }

  function survival() {
    var s = stage(); s.textContent = '';
    s.appendChild(el('h2', { text: 'Sopravvivenza' }));
    s.appendChild(el('p', { text: 'Hai 3 vite: ogni errore ne toglie una. Quante risposte esatte di fila riesci a dare?' }));
    s.appendChild(el('p', { text: 'Record: ' + S.best.surv }));
    s.appendChild(el('div', { 'class': 'row' }, [el('button', { 'class': 'btn go', type: 'button', text: 'Inizia', onclick: function () {
      var order = shuffle(D.questions, rng(Date.now())), i = 0, lives = 3, score = 0, seed = String(Date.now());
      (function next() {
        if (i >= order.length || lives <= 0) return end();
        askQuestion(prep(order[i], seed), { hud: 'Vite: ' + lives + ' · Punti: ' + score, onDone: function (g) { if (g) score++; else lives--; i++; next(); } });
      })();
      function end() {
        if (score > S.best.surv) S.best.surv = score; checkBadges(); save();
        result('Sopravvivenza', String(score), 'Record: ' + S.best.surv + '.');
      }
    } })]));
  }

  var timer = null;
  function stopTimer() { if (timer) { clearInterval(timer); timer = null; } }
  function timed() {
    var s = stage(); s.textContent = '';
    s.appendChild(el('h2', { text: 'Contro il tempo' }));
    s.appendChild(el('p', { text: '60 secondi: più risposte esatte che puoi. Il tempo scorre anche durante la lettura della spiegazione, quindi vai avanti subito.' }));
    s.appendChild(el('p', { text: 'Record: ' + S.best.time }));
    s.appendChild(el('div', { 'class': 'row' }, [el('button', { 'class': 'btn go', type: 'button', text: 'Inizia', onclick: function () {
      var order = shuffle(D.questions, rng(Date.now())), i = 0, score = 0, left = 60, seed = String(Date.now()), over = false;
      var clock = el('span', { text: 'Tempo: 60 s' });
      const deadline = Date.now() + 60000;
      timer = setInterval(function () {
        left = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
        clock.textContent = 'Tempo: ' + left + ' s';
        if (!left) end();
      }, 250);
      function next() {
        if (over) return;
        if (i >= order.length || Date.now() >= deadline) return end();
        askQuestion(prep(order[i], seed), {
          hud: 'Punti: ' + score,
          expired: function () {
            if (Date.now() < deadline) return false;
            end();
            return true;
          },
          onAnswer: function (good) {
            if (good) score++;
            h.textContent = 'Punti: ' + score;
          },
          onDone: function () { i++; next(); }
        });
        const h = stage().querySelector('.hud span');
        h.parentNode.insertBefore(clock, h.nextSibling);
      }
      function end() {
        if (over) return;
        over = true;
        stopTimer();
        if (score > S.best.time) S.best.time = score; checkBadges(); save();
        result('Contro il tempo', String(score), 'Tempo scaduto! Record: ' + S.best.time + '.');
      }
      next();
    } })]));
  }

  function scenarios() {
    var s = stage(); s.textContent = '';
    s.appendChild(el('h2', { text: 'Scenari arbitrali' }));
    s.appendChild(el('p', { text: 'Sei tu l’arbitro: guarda la lavagna e prendi la decisione.' }));
    var ul = el('ul', { 'class': 'laws', role: 'list' });
    D.scenarios.forEach(function (sc, n) {
      var done = S.scen[sc.id] ? ' ✓' : '';
      ul.appendChild(el('li', {}, [el('button', { type: 'button', onclick: function () { playScenario(n); } }, ['Scenario ' + (n + 1) + done, el('small', { text: lessonOf(sc.lesson).title })])]));
    });
    s.appendChild(ul);
  }
  function lessonOf(id) { return D.lessons.filter(function (l) { return l.id === id; })[0]; }
  function playScenario(n) {
    var sc = D.scenarios[n], les = lessonOf(sc.lesson), st = les.stages[Math.min(sc.step, les.stages.length - 1)];
    var q = { id: sc.id, level: 4, law: les.law, q: sc.prompt, o: sc.options, c: sc.correct, e: sc.explanation, s: D.laws[les.law - 1].url };
    var p = prep(q, 'scen'), s = stage(); s.textContent = '';
    s.appendChild(el('h2', { text: 'Scenario ' + (n + 1) + ': ' + les.title }));
    s.appendChild(pitch(st, true));
    var wrap = el('div'); s.appendChild(wrap);
    var ul = el('ul', { 'class': 'opts', role: 'list' }), btns = [], fb = el('div', { 'aria-live': 'polite' });
    wrap.appendChild(el('p', { 'class': 'q', text: sc.prompt }));
    p.opts.forEach(function (t, i) {
      var b = el('button', { type: 'button', text: t });
      b.addEventListener('click', function () {
        btns.forEach(function (x, j) { x.disabled = true; if (j === p.c) x.classList.add('ok'); });
        var good = i === p.c; if (!good) b.classList.add('ko'); else S.scen[sc.id] = 1;
        record(q, good);
        fb.appendChild(el('div', { 'class': 'fb ' + (good ? 'ok' : 'ko') }, [el('b', { text: good ? 'Decisione corretta!' : 'Decisione sbagliata.' }), el('span', { text: sc.explanation })]));
        var more = n + 1 < D.scenarios.length;
        fb.appendChild(el('div', { 'class': 'row' }, [el('button', { 'class': 'btn go', type: 'button', text: more ? 'Prossimo scenario' : 'Torna agli scenari', onclick: function () { if (more) playScenario(n + 1); else scenarios(); } })]));
      });
      btns.push(b); ul.appendChild(el('li', {}, [b]));
    });
    wrap.appendChild(ul); wrap.appendChild(fb); focusStage();
  }

  /* ---------- lavagna SVG (renderer proprio) ---------- */
  function pitch(st, quiz) {
    var NS = 'http://www.w3.org/2000/svg', X = 6.4, Y = 4.2;
    function n(t, a) { var e = document.createElementNS(NS, t); for (var k in a) e.setAttribute(k, a[k]); return e; }
    var svg = n('svg', { 'class': 'pitch', viewBox: '0 0 640 420', role: 'img', 'aria-label': quiz ? 'Lavagna dello scenario' : st.title + '. ' + st.description });
    var defs = n('defs', {}), m = n('marker', { id: 'ah', markerWidth: 8, markerHeight: 8, refX: 6, refY: 4, orient: 'auto' });
    m.appendChild(n('path', { d: 'M0,0 L8,4 L0,8 z', fill: '#ffda35' })); defs.appendChild(m); svg.appendChild(defs);
    st.lines.forEach(function (l) {
      var c = l.kind === 'goal' ? '#fff' : l.kind === 'half' ? '#ffffff99' : l.kind === 'mark' ? '#ffffff66' : '#ffda35';
      var a = { x1: l.x1 * X, y1: l.y1 * Y, x2: l.x2 * X, y2: l.y2 * Y, stroke: c, 'stroke-width': l.kind === 'goal' ? 3 : 2 };
      if (l.kind === 'mark') a['stroke-dasharray'] = '8 6';
      if (l.kind === 'bind') a['stroke-width'] = 4;
      if (l.kind === 'arrow') { a['marker-end'] = 'url(#ah)'; a['stroke-width'] = 3; }
      svg.appendChild(n('line', a));
    });
    st.players.forEach(function (p) {
      var g = n('g', {});
      g.appendChild(n('circle', { cx: p.x * X, cy: p.y * Y, r: 11, fill: p.team === 'A' ? '#b3202b' : '#1f4fa8', stroke: '#fff', 'stroke-width': 2 }));
      var t = n('text', { x: p.x * X, y: p.y * Y + 4, 'text-anchor': 'middle', fill: '#fff', 'font-size': 11, 'font-weight': 700 }); t.textContent = p.label; g.appendChild(t);
      svg.appendChild(g);
    });
    if (st.ball) svg.appendChild(n('ellipse', { cx: st.ball.x * X, cy: st.ball.y * Y, rx: 9, ry: 6, fill: '#c8873a', stroke: '#fff', 'stroke-width': 1.5 }));
    var w = el('figure', { style: 'margin:0 0 1rem' }, [svg, quiz ? null : el('figcaption', { 'class': 'note', text: st.title + ': ' + st.description })]);
    return w;
  }

  function learn() {
    var s = stage(); s.textContent = '';
    s.appendChild(el('h2', { text: 'Impara' }));
    s.appendChild(el('p', { text: 'Scegli una Law: trovi i concetti chiave tratti dalle spiegazioni, le lezioni illustrate quando disponibili e il link al testo ufficiale.' }));
    var ul = el('ul', { 'class': 'laws', role: 'list' });
    D.laws.forEach(function (l) {
      var cnt = D.questions.filter(function (q) { return q.law === l.n; }).length;
      ul.appendChild(el('li', {}, [el('button', { type: 'button', onclick: function () { lawPage(l.n); } }, ['Law ' + l.n + ' · ' + l.title, el('small', { text: cnt + ' domande' + (S.laws[l.n] ? ' · avviata' : '') })])]));
    });
    s.appendChild(ul);
  }
  function lawPage(n) {
    var l = D.laws[n - 1], s = stage(); s.textContent = '';
    s.appendChild(el('p', {}, [el('button', { 'class': 'btn alt', type: 'button', text: '← Tutte le Laws', onclick: learn })]));
    s.appendChild(el('h2', { text: 'Law ' + n + ': ' + l.title }));
    s.appendChild(el('p', {}, [el('a', { href: l.url, rel: 'noopener', target: '_blank', text: 'Testo ufficiale World Rugby' })]));
    D.lessons.filter(function (x) { return x.law === n; }).forEach(function (les) {
      s.appendChild(el('h3', { text: 'Lezione: ' + les.title }));
      les.stages.forEach(function (st) { s.appendChild(pitch(st)); });
    });
    s.appendChild(el('h3', { text: 'Concetti chiave' }));
    var ul = el('ul'), qs = D.questions.filter(function (q) { return q.law === n; }).slice().sort(function (a, b) { return a.level - b.level; });
    qs.slice(0, 12).forEach(function (q) {
      ul.appendChild(el('li', {}, [q.u ? el('span', { 'class': 'tag up', text: 'Novità 2026' }) : null, q.e]));
    });
    s.appendChild(ul);
    s.appendChild(el('div', { 'class': 'row' }, [el('button', { 'class': 'btn go', type: 'button', text: 'Allenati su questa Law', onclick: function () { runSet('Law ' + n, pick(10, function (q) { return q.law === n; }, rng(Date.now()))); } })]));
    focusStage();
  }

  function progress() {
    var s = stage(); s.textContent = '';
    s.appendChild(el('h2', { text: 'Progressi' }));
    s.appendChild(el('p', { text: 'Livello ' + level() + ' · ' + S.xp + ' XP · ' + S.ans + ' risposte (' + S.ok + ' esatte) · Laws toccate: ' + Object.keys(S.laws).length + '/21.' }));
    var ul = el('ul', { 'class': 'badges', role: 'list' });
    BADGES.forEach(function (b) { ul.appendChild(el('li', { 'class': S.badges[b[0]] ? 'on' : '', text: (S.badges[b[0]] ? '★ ' : '☆ ') + b[1] })); });
    s.appendChild(ul);
    if (!$('academy-save-warning')) s.appendChild(el('p', { 'class': 'note', text: CLOUD ? 'I progressi sono salvati sul tuo account di tesserato.' : 'I progressi sono salvati solo su questo browser. Nessun dato viene inviato ai nostri server.' }));
    s.appendChild(el('div', { 'class': 'row' }, [el('button', { 'class': 'btn alt', type: 'button', text: 'Azzera i progressi', onclick: function () {
      if (!confirm('Vuoi davvero azzerare XP, badge e record?')) return;
      S = { xp: 0, ans: 0, ok: 0, streak: 0, last: '', best: { surv: 0, time: 0 }, badges: {}, laws: {}, daily: '', scen: {} };
      checkpoints.clear();
      if (CLOUD) save(); else try { localStorage.removeItem(KEY); } catch { storageWarning(); }
      renderStats(); progress();
    } })]));
  }

  /* ---------- avvio ---------- */
  load();
  fetch(SRC ? new URL('../data/academy.json', SRC).href : '../data/academy.json').then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).then(function (d) {
    D = d; renderStats();
    var h = (location.hash || '').slice(1);
    show(Object.hasOwn(MODES, h) ? h : 'train');
    window.addEventListener('hashchange', function () { var k = (location.hash || '').slice(1); if (Object.hasOwn(MODES, k) && k !== cur) show(k); });
  }).catch(function () {
    stage().replaceChildren(el('p', { role: 'alert', text: 'Impossibile caricare i quiz.' }),
      el('button', { type: 'button', 'class': 'btn go', 'data-i18n': 'academy.retry', text: 'Riprova', onclick: () => location.reload() }));
  });
})();
