/* Breadcrumb visibili: costruiti dal JSON-LD BreadcrumbList della pagina,
   così il percorso mostrato e quello dichiarato ai motori di ricerca coincidono. */
(function () {
  'use strict';
  var me = document.currentScript;
  var main = document.getElementById('main') || document.querySelector('main');
  if (!me || !main || main.querySelector('.crumbs')) return;
  var list = null;
  Array.prototype.forEach.call(document.querySelectorAll('script[type="application/ld+json"]'), function (s) {
    try {
      var d = JSON.parse(s.textContent);
      if (d && d['@type'] === 'BreadcrumbList') list = d.itemListElement;
    } catch (e) { /* JSON-LD non valido: ignorato */ }
  });
  if (!list || list.length < 2) return;
  var root = me.src.replace(/assets\/breadcrumbs\.js(\?.*)?$/, '');
  var marker = '/Trepuzzi-rugby/';
  function local(u) {
    var i = u.indexOf(marker);
    return i < 0 ? u : root + u.slice(i + marker.length);
  }
  if (!document.getElementById('crumbs-css')) {
    var st = document.createElement('style');
    st.id = 'crumbs-css';
    st.textContent = '.crumbs{font-size:.9rem;margin:0 0 .9rem}.crumbs ol{list-style:none;display:flex;flex-wrap:wrap;gap:.1rem .45rem;margin:0;padding:0}' +
      '.crumbs li+li:before{content:"\\203A";margin-right:.45rem;opacity:.65}.crumbs a{color:inherit;text-decoration:underline;display:inline-flex;align-items:center;min-height:24px}' +
      '.crumbs [aria-current]{font-weight:700}';
    document.head.appendChild(st);
  }
  var nav = document.createElement('nav');
  nav.className = 'crumbs';
  nav.setAttribute('aria-label', 'Percorso di navigazione');
  var ol = document.createElement('ol');
  list.forEach(function (it, i) {
    var li = document.createElement('li');
    if (i === list.length - 1) {
      var sp = document.createElement('span');
      sp.setAttribute('aria-current', 'page');
      sp.textContent = it.name;
      li.appendChild(sp);
    } else {
      var a = document.createElement('a');
      a.href = local(it.item);
      a.textContent = it.name;
      li.appendChild(a);
    }
    ol.appendChild(li);
  });
  nav.appendChild(ol);
  main.insertBefore(nav, main.firstChild);
})();

(function(){try{if(window.__rugbyBallCursorInit)return;var src=document.currentScript&&document.currentScript.src;var u=src?new URL('rugby-cursor.js',src).href:'/assets/rugby-cursor.js';var sc=document.createElement('script');sc.src=u;sc.defer=true;document.head.appendChild(sc);}catch(e){}})();
