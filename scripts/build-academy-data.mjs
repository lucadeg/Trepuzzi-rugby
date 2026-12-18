// Genera data/academy.json per la pagina pubblica /academy/.
// Uso: node scripts/build-academy-data.mjs   (poi git add data/academy.json)
import { writeFileSync } from 'node:fs';
import { QUESTIONS, LEVELS } from '../fantasy/academy-catalog.mjs';
import { PATCHES, REVISION, buildEditorialCandidate } from '../fantasy/academy-editorial-v14.mjs';
import { LESSONS, SCENARIOS } from '../fantasy/academy-visual-data.mjs';

export const LAWS = {
  1: ['Il terreno di gioco', 'the-ground'], 2: ['Il pallone', 'ball'], 3: ['La squadra', 'team'],
  4: ['Abbigliamento consentito', 'permitted-clothing'], 5: ['Il tempo', 'time'],
  6: ['Ufficiali di gara', 'match-officials'], 7: ['Vantaggio', 'advantage'], 8: ['Punteggio', 'scoring'],
  9: ['Gioco sleale', 'foul-play'], 10: ['Fuorigioco e posizione regolare', 'offside-and-onside-in-open-play'],
  11: ['Passaggio e colpo in avanti', 'knock-forward-or-throw-forward'],
  12: ['Calcio d’inizio e ripartenze', 'kick-off-and-restart-kicks'],
  13: ['Giocatori a terra nel gioco aperto', 'players-on-the-ground-in-open-play'], 14: ['Il placcaggio', 'tackle'],
  15: ['La ruck', 'ruck'], 16: ['La maul', 'maul'], 17: ['Il mark', 'mark'],
  18: ['Touche e rimessa laterale', 'touch-quick-throw-and-lineout'], 19: ['La mischia', 'scrum'],
  20: ['Calcio di punizione e libero', 'penalty-and-free-kick'], 21: ['L’area di meta', 'in-goal'],
};
// Domande basate sulle novità 2026 (verificate sulle pagine World Rugby "what's new").
export const UPDATE_2026 = ['WR4-20', 'WR5-01', 'WR5-02', 'WR5-03', 'WR5-08', 'WR5-09'];

export function build() {
  const cand = buildEditorialCandidate(QUESTIONS);
  const questions = cand.map(q => {
    if (!Array.isArray(q.options) || q.options.length !== 4 || !Number.isInteger(q.correct) || q.correct < 0 || q.correct > 3)
      throw new Error('Domanda malformata ' + q.id);
    const o = { id: q.id, level: q.level, law: q.law, q: q.question, o: q.options, c: q.correct, e: q.explanation, s: q.source };
    if (q.clause) o.cl = q.clause;
    if (UPDATE_2026.includes(q.id)) o.u = 1;
    return o;
  });
  if (new Set(questions.map(q => q.id)).size !== questions.length) throw new Error('id duplicati');
  const laws = Object.entries(LAWS).map(([n, [title, slug]]) => ({
    n: +n, title, url: `https://passport.world.rugby/laws-of-the-game/laws-by-number/${slug}/`,
  }));
  return { version: REVISION, levels: LEVELS, laws, questions, lessons: LESSONS, scenarios: SCENARIOS };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const d = build();
  writeFileSync(new URL('../data/academy.json', import.meta.url), JSON.stringify(d));
  console.log('questions', d.questions.length, 'lessons', d.lessons.length, 'scenarios', d.scenarios.length);
}
