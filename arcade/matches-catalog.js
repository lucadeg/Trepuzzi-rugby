/* Catalogo tornei e simulatore deterministico di partite di rugby (80').
   Nessun dato personale, nessuna scommessa, solo simulazioni interattive nel browser.
   Per la Serie B Girone 6 usa i club reali presenti in data/opponents-2026-27.json e fixtures-2026-27.json. */
(function (root) {
  'use strict';

  var COMPETITIONS = [
    {
      id: 'serie-b',
      name: 'Serie B · Girone 6',
      shortName: 'Serie B',
      season: '2026/27',
      description: 'Le squadre del girone del Salento XV Trepuzzi con calendario ufficiale e simulazioni libere.'
    },
    {
      id: 'serie-a-elite',
      name: 'Serie A Elite',
      shortName: 'Serie A Elite',
      season: '2026/27',
      description: 'Il massimo campionato italiano: scegli un big match o simula qualsiasi incrocio.'
    },
    {
      id: 'six-nations',
      name: 'Sei Nazioni',
      shortName: 'Sei Nazioni',
      season: '2027',
      description: 'Le sei nazionali storiche del rugby europeo con profili tattici distinti.'
    },
    {
      id: 'major',
      name: 'Altri tornei internazionali',
      shortName: 'Internazionali',
      season: '2026/27',
      description: 'Club di Champions Cup / URC e nazionali del Rugby Championship.'
    }
  ];

  // Valori tattici (1-100): mischia (pack), trequarti (backs), difesa (defense), calci (kicking), disciplina (discipline)
  var TEAMS = [
    // Serie B - Girone 6 (club reali da data/opponents-2026-27.json)
    { id: 'trepuzzi', comp: 'serie-b', name: 'Salento XV Trepuzzi', short: 'Trepuzzi', color: '#b3202b', pack: 56, backs: 58, defense: 54, kicking: 55, discipline: 68 },
    { id: 'partenope', comp: 'serie-b', name: 'Partenope Rugby', short: 'Partenope', color: '#1b4f8a', pack: 79, backs: 78, defense: 77, kicking: 74, discipline: 72 },
    { id: 'tigri-bari', comp: 'serie-b', name: 'Tigri Rugby Bari 1980', short: 'Tigri Bari', color: '#2b2b2b', pack: 75, backs: 73, defense: 72, kicking: 70, discipline: 70 },
    { id: 'san-gregorio', comp: 'serie-b', name: 'San Gregorio Catania', short: 'San Gregorio', color: '#1f6f4a', pack: 71, backs: 69, defense: 68, kicking: 67, discipline: 69 },
    { id: 'appia', comp: 'serie-b', name: 'Appia Rugby Puglia', short: 'Appia Puglia', color: '#1c5a8d', pack: 70, backs: 67, defense: 68, kicking: 65, discipline: 71 },
    { id: 'iv-circolo', comp: 'serie-b', name: 'IV Circolo Benevento', short: 'IV Circolo', color: '#28457a', pack: 69, backs: 66, defense: 67, kicking: 64, discipline: 68 },
    { id: 'us-benevento', comp: 'serie-b', name: 'US Rugby Benevento', short: 'US Benevento', color: '#26619c', pack: 67, backs: 66, defense: 65, kicking: 65, discipline: 69 },
    { id: 'palermo', comp: 'serie-b', name: 'Rugby Palermo', short: 'Palermo', color: '#d04a7d', pack: 65, backs: 64, defense: 63, kicking: 62, discipline: 67 },
    { id: 'xv-sud-est', comp: 'serie-b', name: 'XV Sud-Est Ragusa-Siracusa', short: 'XV Sud-Est', color: '#456a2c', pack: 66, backs: 64, defense: 64, kicking: 63, discipline: 70 },
    { id: 'messina', comp: 'serie-b', name: 'Messina Rugby 2016', short: 'Messina', color: '#b83227', pack: 68, backs: 67, defense: 65, kicking: 64, discipline: 68 },

    // Serie A Elite
    { id: 'petrarca', comp: 'serie-a-elite', name: 'Petrarca Padova', short: 'Petrarca', color: '#1d1d1d', pack: 86, backs: 84, defense: 85, kicking: 83, discipline: 80 },
    { id: 'rovigo', comp: 'serie-a-elite', name: 'Rugby Rovigo Delta', short: 'Rovigo', color: '#b31f24', pack: 87, backs: 82, defense: 84, kicking: 85, discipline: 79 },
    { id: 'valorugby', comp: 'serie-a-elite', name: 'Valorugby Emilia', short: 'Valorugby', color: '#7a121b', pack: 85, backs: 81, defense: 82, kicking: 80, discipline: 77 },
    { id: 'viadana', comp: 'serie-a-elite', name: 'Rugby Viadana 1970', short: 'Viadana', color: '#d4a62a', pack: 83, backs: 85, defense: 82, kicking: 82, discipline: 79 },
    { id: 'fiamme-oro', comp: 'serie-a-elite', name: 'Fiamme Oro Rugby', short: 'Fiamme Oro', color: '#8f1632', pack: 82, backs: 83, defense: 81, kicking: 80, discipline: 76 },
    { id: 'colorno', comp: 'serie-a-elite', name: 'Rugby Colorno', short: 'Colorno', color: '#b51e23', pack: 80, backs: 79, defense: 78, kicking: 78, discipline: 75 },
    { id: 'mogliano', comp: 'serie-a-elite', name: 'Mogliano Veneto', short: 'Mogliano', color: '#1c3e75', pack: 77, backs: 78, defense: 76, kicking: 76, discipline: 74 },
    { id: 'lyons', comp: 'serie-a-elite', name: 'Sitav Rugby Lyons', short: 'Lyons', color: '#2b2b2b', pack: 76, backs: 75, defense: 75, kicking: 74, discipline: 73 },

    // Sei Nazioni
    { id: 'italia', comp: 'six-nations', name: 'Italia', short: 'ITA', color: '#1b64c2', pack: 84, backs: 86, defense: 83, kicking: 84, discipline: 77 },
    { id: 'francia', comp: 'six-nations', name: 'Francia', short: 'FRA', color: '#16357a', pack: 93, backs: 95, defense: 91, kicking: 92, discipline: 79 },
    { id: 'irlanda', comp: 'six-nations', name: 'Irlanda', short: 'IRL', color: '#1c7c4a', pack: 94, backs: 92, defense: 94, kicking: 90, discipline: 86 },
    { id: 'inghilterra', comp: 'six-nations', name: 'Inghilterra', short: 'ENG', color: '#333b48', pack: 91, backs: 88, defense: 90, kicking: 91, discipline: 80 },
    { id: 'scozia', comp: 'six-nations', name: 'Scozia', short: 'SCO', color: '#1b2c5c', pack: 85, backs: 92, defense: 84, kicking: 88, discipline: 81 },
    { id: 'galles', comp: 'six-nations', name: 'Galles', short: 'WAL', color: '#a81e2c', pack: 84, backs: 82, defense: 83, kicking: 83, discipline: 78 },

    // Altri tornei importanti (URC / Champions Cup / Rugby Championship)
    { id: 'benetton', comp: 'major', name: 'Benetton Treviso', short: 'Benetton', color: '#157347', pack: 85, backs: 86, defense: 84, kicking: 83, discipline: 80 },
    { id: 'zebre', comp: 'major', name: 'Zebre Parma', short: 'Zebre', color: '#2b2b2b', pack: 79, backs: 82, defense: 77, kicking: 78, discipline: 73 },
    { id: 'leinster', comp: 'major', name: 'Leinster Rugby', short: 'Leinster', color: '#1246a0', pack: 94, backs: 93, defense: 94, kicking: 90, discipline: 85 },
    { id: 'toulouse', comp: 'major', name: 'Stade Toulousain', short: 'Toulouse', color: '#9e1920', pack: 95, backs: 96, defense: 92, kicking: 93, discipline: 82 },
    { id: 'all-blacks', comp: 'major', name: 'Nuova Zelanda', short: 'NZL', color: '#141414', pack: 94, backs: 96, defense: 93, kicking: 91, discipline: 81 },
    { id: 'springboks', comp: 'major', name: 'Sudafrica', short: 'RSA', color: '#125a34', pack: 97, backs: 92, defense: 96, kicking: 93, discipline: 83 },
    { id: 'argentina', comp: 'major', name: 'Argentina', short: 'ARG', color: '#3b8ec2', pack: 88, backs: 89, defense: 87, kicking: 86, discipline: 76 },
    { id: 'australia', comp: 'major', name: 'Australia', short: 'AUS', color: '#c48f13', pack: 86, backs: 88, defense: 84, kicking: 85, discipline: 78 }
  ];

  // Partite in evidenza / calendario (i punteggi ufficiali solo dove registrati in fixtures-2026-27.json)
  var MATCHES = [
    { id: 'sb-r1', comp: 'serie-b', label: 'Giornata 1', date: '2026-10-18', home: 'trepuzzi', away: 'iv-circolo', officialScore: [5, 60] },
    { id: 'sb-r2', comp: 'serie-b', label: 'Giornata 2', date: '2026-10-25', home: 'san-gregorio', away: 'trepuzzi', officialScore: [58, 21] },
    { id: 'sb-r4', comp: 'serie-b', label: 'Giornata 4', date: '2026-11-15', home: 'partenope', away: 'trepuzzi', officialScore: [157, 0] },
    { id: 'sb-r6', comp: 'serie-b', label: 'Giornata 6', date: '2026-12-06', home: 'appia', away: 'trepuzzi', officialScore: [72, 5] },
    { id: 'sb-r7', comp: 'serie-b', label: 'Giornata 7', date: '2026-12-13', home: 'trepuzzi', away: 'tigri-bari', officialScore: [0, 99] },
    { id: 'sb-r8', comp: 'serie-b', label: 'Giornata 8', date: '2027-01-17', home: 'xv-sud-est', away: 'trepuzzi', officialScore: null },
    { id: 'sb-r9', comp: 'serie-b', label: 'Giornata 9', date: '2027-01-24', home: 'trepuzzi', away: 'messina', officialScore: null },
    { id: 'sb-derby', comp: 'serie-b', label: 'Big match girone', date: '2026/27', home: 'partenope', away: 'tigri-bari', officialScore: null },
    { id: 'sb-sic', comp: 'serie-b', label: 'Derby siciliano', date: '2026/27', home: 'san-gregorio', away: 'messina', officialScore: null },

    { id: 'sa-1', comp: 'serie-a-elite', label: 'Big Match', date: '2026/27', home: 'petrarca', away: 'rovigo', officialScore: null },
    { id: 'sa-2', comp: 'serie-a-elite', label: 'Turno di campionato', date: '2026/27', home: 'valorugby', away: 'viadana', officialScore: null },
    { id: 'sa-3', comp: 'serie-a-elite', label: 'Turno di campionato', date: '2026/27', home: 'fiamme-oro', away: 'colorno', officialScore: null },
    { id: 'sa-4', comp: 'serie-a-elite', label: 'Sfida playoff', date: '2026/27', home: 'mogliano', away: 'lyons', officialScore: null },

    { id: 'sn-1', comp: 'six-nations', label: 'Sei Nazioni · Big Match', date: '2027', home: 'italia', away: 'francia', officialScore: null },
    { id: 'sn-2', comp: 'six-nations', label: 'Calcutta Cup', date: '2027', home: 'inghilterra', away: 'scozia', officialScore: null },
    { id: 'sn-3', comp: 'six-nations', label: 'Sei Nazioni', date: '2027', home: 'irlanda', away: 'galles', officialScore: null },
    { id: 'sn-4', comp: 'six-nations', label: 'Sei Nazioni', date: '2027', home: 'italia', away: 'scozia', officialScore: null },
    { id: 'sn-5', comp: 'six-nations', label: 'Sei Nazioni', date: '2027', home: 'francia', away: 'irlanda', officialScore: null },

    { id: 'mj-1', comp: 'major', label: 'Champions Cup', date: '2026/27', home: 'toulouse', away: 'leinster', officialScore: null },
    { id: 'mj-2', comp: 'major', label: 'Derby URC', date: '2026/27', home: 'benetton', away: 'zebre', officialScore: null },
    { id: 'mj-3', comp: 'major', label: 'Rugby Championship', date: '2026/27', home: 'springboks', away: 'all-blacks', officialScore: null },
    { id: 'mj-4', comp: 'major', label: 'Rugby Championship', date: '2026/27', home: 'argentina', away: 'australia', officialScore: null }
  ];

  function rng(seed) {
    var s = seed >>> 0 || 1;
    return function () {
      s = (s + 0x6D2B79F5) | 0;
      var t = Math.imul(s ^ s >>> 15, 1 | s);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  function overall(team) {
    if (!team) return 0;
    return Math.round((team.pack * 0.25 + team.backs * 0.25 + team.defense * 0.25 + team.kicking * 0.15 + team.discipline * 0.10) * 10) / 10;
  }

  function teamById(id) {
    for (var i = 0; i < TEAMS.length; i++) if (TEAMS[i].id === id) return TEAMS[i];
    return null;
  }

  function teamsByCompetition(compId) {
    return TEAMS.filter(function (t) { return !compId || t.comp === compId; });
  }

  function matchesByCompetition(compId) {
    return MATCHES.filter(function (m) { return !compId || m.comp === compId; });
  }

  var OPPONENT_ALIASES = {
    'partenope napoli': 'partenope',
    'partenope rugby': 'partenope',
    'tigri rugby bari': 'tigri-bari',
    'tigri rugby bari 1980': 'tigri-bari',
    'san gregorio catania': 'san-gregorio',
    'appia rugby puglia': 'appia',
    'iv circolo benevento': 'iv-circolo',
    'us rugby benevento': 'us-benevento',
    'rugby palermo': 'palermo',
    'xv sud-est ragusa-siracusa': 'xv-sud-est',
    'messina rugby': 'messina',
    'messina rugby 2016': 'messina',
    'salento xv trepuzzi': 'trepuzzi',
    'trepuzzi rugby': 'trepuzzi'
  };

  function resolveOpponentId(name) {
    var key = String(name || '').trim().toLowerCase();
    if (OPPONENT_ALIASES[key]) return OPPONENT_ALIASES[key];
    for (var i = 0; i < TEAMS.length; i++) {
      var t = TEAMS[i];
      if (t.comp === 'serie-b' && (t.name.toLowerCase().includes(key) || key.includes(t.short.toLowerCase()))) return t.id;
    }
    return null;
  }

  function mergeOfficialFixtures(data) {
    var list = data && Array.isArray(data.fixtures) ? data.fixtures : [];
    var mapped = [];
    list.forEach(function (fx) {
      if (!fx || !Number.isSafeInteger(fx.round)) return;
      var oppId = resolveOpponentId(fx.opponent);
      if (!oppId) return;
      var home = fx.home ? 'trepuzzi' : oppId;
      var away = fx.home ? oppId : 'trepuzzi';
      var official = null;
      if (Array.isArray(fx.score) && fx.score.length === 2 && Number.isSafeInteger(fx.score[0]) && Number.isSafeInteger(fx.score[1])) {
        official = fx.home ? [fx.score[0], fx.score[1]] : [fx.score[1], fx.score[0]];
      }
      mapped.push({
        id: 'sb-fx-' + fx.round,
        comp: 'serie-b',
        label: 'Giornata ' + fx.round + (fx.kickoff ? ' · ' + fx.kickoff : ''),
        date: typeof fx.date === 'string' ? fx.date : '2026/27',
        home: home,
        away: away,
        officialScore: official
      });
    });
    return mapped;
  }

  function registerTeams(extraTeams) {
    if (!Array.isArray(extraTeams)) return TEAMS.length;
    var existing = {};
    TEAMS.forEach(function (t) { existing[t.id] = true; });
    extraTeams.forEach(function (t) {
      if (!t || typeof t.id !== 'string' || typeof t.name !== 'string' || existing[t.id]) return;
      if (t.comp !== 'serie-b' && t.comp !== 'serie-a-elite' && t.comp !== 'six-nations' && t.comp !== 'major') return;
      TEAMS.push({
        id: t.id,
        comp: t.comp,
        girone: Number.isSafeInteger(t.girone) ? t.girone : null,
        name: t.name,
        short: t.short || t.name.slice(0, 14),
        color: t.color || '#555555',
        pack: Number.isFinite(t.pack) ? t.pack : 68,
        backs: Number.isFinite(t.backs) ? t.backs : 67,
        defense: Number.isFinite(t.defense) ? t.defense : 66,
        kicking: Number.isFinite(t.kicking) ? t.kicking : 65,
        discipline: Number.isFinite(t.discipline) ? t.discipline : 68
      });
      existing[t.id] = true;
    });
    return TEAMS.length;
  }

  function suggestedDifficulty(home, away) {
    var diff = overall(away) - overall(home);
    if (diff >= 10) return 'difficile';
    if (diff <= -8) return 'facile';
    return 'normale';
  }

  var TRY_TEXTS = [
    'meta di sfondamento dopo una serie di pick & go nei 5 metri',
    'gran break dei trequarti al largo e schiacciata in bandierina',
    'rolling maul irresistibile da touche avanzata',
    'intercetto a metà campo e fuga solitaria sotto i pali',
    'calcio a seguire raccolto al volo dal centro per la meta'
  ];

  function simulateMatch(home, away, seed) {
    if (!home || !away || home.id === away.id) throw new Error('Servono due squadre diverse');
    var r = rng(seed);
    var homeEdge = 3.5;
    var hAtk = (home.pack * 0.45 + home.backs * 0.55) + homeEdge;
    var aAtk = (away.pack * 0.45 + away.backs * 0.55);
    var hDef = home.defense + homeEdge * 0.6;
    var aDef = away.defense;

    var ratio = (hAtk - aDef + 100) / ((hAtk - aDef + 100) + (aAtk - hDef + 100));
    var possessionHome = Math.round(Math.max(32, Math.min(68, ratio * 100 + (r() - 0.5) * 8)));

    var score = { home: 0, away: 0 };
    var stats = {
      home: { tries: 0, conversions: 0, penalties: 0, drops: 0, yellows: 0, possession: possessionHome, territory: Math.max(30, Math.min(70, possessionHome + Math.round((r() - 0.5) * 10))), turnovers: 0 },
      away: { tries: 0, conversions: 0, penalties: 0, drops: 0, yellows: 0, possession: 100 - possessionHome, territory: 0, turnovers: 0 }
    };
    stats.away.territory = 100 - stats.home.territory;

    var events = [];
    var phases = 12 + Math.floor(r() * 8);
    var usedMins = {};
    function pickMin(idx) {
      var base = Math.max(1, Math.min(80, Math.round((idx + 0.5) * (80 / phases) + (r() - 0.5) * 5)));
      while (usedMins[base] && base < 80) base++;
      usedMins[base] = true;
      return base;
    }

    for (var i = 0; i < phases; i++) {
      var min = pickMin(i);
      var hProb = (hAtk - aDef + 32) / ((hAtk - aDef + 32) + (aAtk - hDef + 32));
      hProb = Math.max(0.18, Math.min(0.82, hProb));
      var side = r() < hProb ? 'home' : 'away';
      var team = side === 'home' ? home : away;
      var other = side === 'home' ? away : home;
      var roll = r();
      var adv = (side === 'home' ? hAtk - aDef : aAtk - hDef);
      var tryChance = Math.max(0.22, Math.min(0.56, 0.36 + adv * 0.006));

      if (roll < tryChance) {
        score[side] += 5;
        stats[side].tries++;
        var convChance = Math.max(0.45, Math.min(0.88, team.kicking / 110));
        var conv = r() < convChance;
        if (conv) {
          score[side] += 2;
          stats[side].conversions++;
        }
        var flavor = TRY_TEXTS[Math.floor(r() * TRY_TEXTS.length)];
        events.push({
          minute: min,
          side: side,
          kind: 'try',
          points: conv ? 7 : 5,
          score: { home: score.home, away: score.away },
          text: 'META ' + team.short + '! ' + flavor + (conv ? '. Trasformazione riuscita (+7).' : '. Trasformazione fuori (+5).')
        });
      } else if (roll < tryChance + 0.24) {
        var penChance = Math.max(0.52, Math.min(0.92, team.kicking / 105));
        if (r() < penChance) {
          score[side] += 3;
          stats[side].penalties++;
          events.push({
            minute: min,
            side: side,
            kind: 'penalty',
            points: 3,
            score: { home: score.home, away: score.away },
            text: 'Calcio piazzato ' + team.short + ' tra i pali (+3).'
          });
        } else {
          stats[side === 'home' ? 'away' : 'home'].turnovers++;
          events.push({
            minute: min,
            side: side,
            kind: 'miss',
            points: 0,
            score: { home: score.home, away: score.away },
            text: 'Calcio piazzato di ' + team.short + ' largo: si riparte dai 22.'
          });
        }
      } else if (roll < tryChance + 0.28) {
        score[side] += 3;
        stats[side].drops++;
        events.push({
          minute: min,
          side: side,
          kind: 'drop',
          points: 3,
          score: { home: score.home, away: score.away },
          text: 'Drop goal di ' + team.short + ' da fuori area (+3)!'
        });
      } else if (roll < tryChance + 0.34 && stats[side === 'home' ? 'away' : 'home'].yellows < 2) {
        var cardSide = side === 'home' ? 'away' : 'home';
        stats[cardSide].yellows++;
        events.push({
          minute: min,
          side: cardSide,
          kind: 'yellow',
          points: 0,
          score: { home: score.home, away: score.away },
          text: 'Cartellino giallo per ' + other.short + ': 10 minuti in inferiorità numerica.'
        });
      } else {
        stats[side].turnovers++;
        events.push({
          minute: min,
          side: side,
          kind: 'turnover',
          points: 0,
          score: { home: score.home, away: score.away },
          text: 'Palla recuperata da ' + team.short + ' nel punto d’incontro.'
        });
      }
    }

    events.sort(function (a, b) { return a.minute - b.minute; });
    var run = { home: 0, away: 0 };
    events.forEach(function (ev) {
      if (ev.points > 0) run[ev.side] += ev.points;
      ev.score = { home: run.home, away: run.away };
    });

    var winner = run.home > run.away ? 'home' : run.home < run.away ? 'away' : 'draw';
    return {
      seed: seed >>> 0,
      home: { id: home.id, name: home.name, short: home.short, color: home.color },
      away: { id: away.id, name: away.name, short: away.short, color: away.color },
      score: run,
      winner: winner,
      stats: stats,
      timeline: events
    };
  }

  var api = {
    COMPETITIONS: COMPETITIONS,
    TEAMS: TEAMS,
    MATCHES: MATCHES,
    overall: overall,
    teamById: teamById,
    teamsByCompetition: teamsByCompetition,
    matchesByCompetition: matchesByCompetition,
    resolveOpponentId: resolveOpponentId,
    mergeOfficialFixtures: mergeOfficialFixtures,
    registerTeams: registerTeams,
    suggestedDifficulty: suggestedDifficulty,
    simulateMatch: simulateMatch
  };

  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.MatchesCatalog = api;
})(typeof window !== 'undefined' ? window : globalThis);
