// Friendly challenges work entirely in the browser. The URL fragment only
// contains game decisions, never names, progress records or account data.
(function () {
  'use strict';
  const prefix = '#sfida=';
  const raw = location.hash.startsWith(prefix) ? location.hash.slice(prefix.length) : '';
  const turbo = window.TurboEngine;
  const fantasy = window.FantasyEngine;

  function parse(value) {
    if (!value || value.length > 100) return null;
    if (turbo) {
      const match = /^t1\.(\d{1,10})\.(facile|normale|difficile)\.([0-5]{18})$/.exec(value);
      if (!match) return null;
      const game = turbo.replay(Number(match[1]), match[2], match[3]);
      if (!game?.over) return null;
      return { seed: game.seedUsed, level: game.level, margin: game.score.you - game.score.cpu };
    }
    const match = /^f1\.(L\d{1,15})\.((?:\d{1,2}-){14}\d{1,2})\.(\d{1,2})$/.exec(value);
    if (!match || !fantasy) return null;
    const ids = match[2].split('-').map(n => 'p' + n);
    const captain = 'p' + match[3];
    if (fantasy.check(ids) || !ids.includes(captain)) return null;
    return { seed: match[1], team: { name: 'XV ospite', ids, captain } };
  }

  const invite = parse(raw);
  if (raw) {
    const banner = document.createElement('section');
    banner.className = 'friendly-note';
    const title = document.createElement('h2');
    title.textContent = invite ? 'Sfida tra amici' : 'Link di sfida non valido';
    const message = document.createElement('p');
    message.textContent = !invite ? 'Puoi comunque giocare in solitaria.' : turbo
      ? 'Supera lo scarto di ' + invite.margin + ' punti. Parti con le stesse carte e la stessa difficoltà. I record personali restano separati.'
      : 'Affronta il XV ospite nelle giornate 1 e 6. La formazione del tuo amico resta fissa per tutta la stagione. La tua stagione personale resta separata.';
    const leave = document.createElement('a');
    leave.href = './';
    leave.textContent = 'Torna al gioco in solitaria';
    banner.append(title, message, leave);
    document.querySelector('main .intro').after(banner);
    // Keep the invitation in the fragment when a keyboard user skips the header.
    document.querySelector('.skip-link')?.addEventListener('click', event => {
      event.preventDefault();
      const main = document.querySelector('main');
      main.focus();
      main.scrollIntoView();
    });
  }
  // Following a new invitation in the same tab must reload the game context.
  addEventListener('hashchange', event => {
    const fragment = url => new URL(url).hash;
    if ([event.oldURL, event.newURL].some(url => fragment(url).startsWith(prefix))) location.reload();
  });

  // One bounded, tab-scoped save per game for invited players.
  function read(key) {
    if (!invite) return JSON.parse(localStorage.getItem(key) || 'null');
    const data = JSON.parse(sessionStorage.getItem(key + '.friendly') || 'null');
    return data?.invitation === raw ? data.state : null;
  }
  function write(key, state) {
    if (invite) sessionStorage.setItem(key + '.friendly', JSON.stringify({ invitation: raw, state }));
    else localStorage.setItem(key, JSON.stringify(state));
  }
  function clear(key) {
    if (invite) sessionStorage.removeItem(key + '.friendly');
    else localStorage.removeItem(key);
  }

  function share(code, explanation) {
    const details = document.createElement('details');
    details.className = 'challenge';
    const summary = document.createElement('summary');
    summary.dataset.i18n = 'games.challenge';
    summary.textContent = 'Sfida un amico';
    const hint = document.createElement('p');
    hint.textContent = explanation;
    const field = document.createElement('input');
    field.type = 'url';
    field.readOnly = true;
    field.setAttribute('aria-label', 'Link della sfida');
    const url = new URL('./', location.href);
    url.hash = prefix + code;
    field.value = url.href;
    field.addEventListener('focus', () => field.select());
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'btn';
    button.dataset.i18n = 'games.copyLink';
    button.textContent = 'Copia link';
    const feedback = document.createElement('span');
    feedback.setAttribute('role', 'status');
    button.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(field.value);
        feedback.textContent = 'Link copiato.';
      } catch {
        field.focus();
        field.select();
        feedback.textContent = 'Copia il link selezionato.';
      }
    });
    details.append(summary, hint, field, button, feedback);
    return details;
  }

  window.ArcadeFriendly = Object.freeze({ invite, read, write, clear, share });
})();
