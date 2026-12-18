/* Academy per i tesserati: login Supabase (token solo in memoria), verifica tesseramento,
   progressi sull'account (tabella academy_progress). Nessuna credenziale viene salvata. */
(function () {
  'use strict';
  var base = 'https://lsyuurxsxyyonjhkcuxe.supabase.co', key = 'sb_publishable_ZOh89MQy_VGH2Dd7WKyNdA__6DMrTP4';
  var $ = function (id) { return document.getElementById(id); };
  var token = null, uid = null, timer = null, expired = false, last = null;

  function api(path, opt) {
    opt = opt || {};
    var h = { apikey: key, 'Content-Type': 'application/json' };
    if (token) h.Authorization = 'Bearer ' + token;
    for (var k in (opt.headers || {})) h[k] = opt.headers[k];
    return fetch(base + path, { method: opt.method || 'GET', headers: h, body: opt.body, cache: 'no-store' }).then(function (r) {
      if (!r.ok) { var e = new Error('HTTP ' + r.status); e.status = r.status; throw e; }
      return r.status === 204 ? null : r.json();
    });
  }
  function say(t) { $('status').textContent = t; }

  function push(data) {
    last = data;
    clearTimeout(timer);
    timer = setTimeout(flush, 1500);
  }
  function flush() {
    if (!token || !last || expired) return;
    var body = JSON.stringify({ user_id: uid, data: last, updated_at: new Date().toISOString() });
    api('/rest/v1/academy_progress?on_conflict=user_id', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: body })
      .catch(function (e) {
        if (e.status === 401) { expired = true; $('who').textContent = 'Sessione scaduta: i progressi non vengono più salvati. Esci e accedi di nuovo.'; }
        else $('who').textContent = 'Salvataggio dei progressi non riuscito: riproveremo al prossimo passo.';
      });
  }

  function start(membership, initial) {
    window.academyCloud = { initial: initial, push: push };
    $('gate').hidden = true; $('app').hidden = false;
    $('who').textContent = ({dirigente:'Dirigente',collaboratore:'Collaboratore'}[membership.member_type]||'Tesserato')+' · stagione ' + membership.season + ' · valido fino al ' + new Date(membership.valid_until + 'T00:00:00').toLocaleDateString('it-IT') + '. Progressi salvati sul tuo account.';
    var s = document.createElement('script');
    s.src = '../../academy/academy.js'; document.body.appendChild(s);
  }

  $('login').addEventListener('submit', function (e) {
    e.preventDefault();
    var btn = e.target.querySelector('button'); btn.disabled = true; say('Accesso in corso…');
    api('/auth/v1/token?grant_type=password', { method: 'POST', body: JSON.stringify({ email: $('email').value.trim(), password: $('password').value }) })
      .then(function (d) {
        token = d.access_token; uid = d.user && d.user.id; $('password').value = '';
        if (!token || !uid) throw new Error('no token');
        return api('/rest/v1/rpc/my_membership', { method: 'POST', body: '{}' });
      })
      .then(function (m) {
        if (!m || !m.tesserato) {
          say('Accesso riuscito, ma non risulta un tesseramento o incarico valido per questa email. Se pensi sia un errore, scrivici dalla pagina Contatti. Intanto puoi usare l’Academy pubblica.');
          token = null; uid = null; btn.disabled = false; return null;
        }
        return api('/rest/v1/academy_progress?select=data&user_id=eq.' + encodeURIComponent(uid)).then(function (rows) {
          start(m, rows && rows[0] ? rows[0].data : null);
        });
      })
      .catch(function (err) {
        token = null; uid = null; btn.disabled = false;
        say(err && err.status === 400 ? 'Email o password non corretti.' : 'Accesso non disponibile al momento. Riprova più tardi.');
      });
  });
  $('logout').addEventListener('click', function () { flush(); setTimeout(function () { location.reload(); }, 300); });
})();
