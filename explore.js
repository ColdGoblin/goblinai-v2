/* Explore controller: loads Three.js + the authored world only on explicit request.
   Poster + place list + room reading sections work with no JS, no WebGL, or ?fallback=1.
   Choosing a place while 3D is live enters that place's interior room. */
(function () {
  'use strict';
  var data = JSON.parse(document.getElementById('exploreData').textContent);
  var M = data.msg;
  var stage = document.getElementById('stage');
  var worldEl = document.getElementById('world');
  var statusEl = document.getElementById('worldStatus');
  var enter = document.getElementById('enter3d');
  var camBox = stage.querySelector('.cam');
  var hotBox = document.getElementById('hotspots');
  var poster = document.getElementById('poster');
  var panelTitle = document.getElementById('placeTitle');
  var panelBody = document.getElementById('placeBody');
  var panelLink = document.getElementById('placeLink');
  var ORDER = ['overview', 'studio', 'amphitheatre', 'bridge', 'library', 'lab', 'garden', 'observatory'];
  var reduceMq = window.matchMedia('(prefers-reduced-motion: reduce)');
  var api = null, place = 'overview', stele = 0, inRoom = null, page = 0;
  var rtl = document.documentElement.dir === 'rtl';

  document.documentElement.classList.add('js-explore');
  function say(t) { statusEl.textContent = t; }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

  function quoteNode(i) {
    var q = data.quotes[i];
    var fig = el('figure', 'voice');
    var bq = el('blockquote', null, q.text);
    var cap = el('figcaption');
    cap.appendChild(el('span', 'voice__name', q.name)); cap.appendChild(el('span', 'voice__role', q.role));
    fig.appendChild(bq); fig.appendChild(cap);
    if (q.ctx) fig.appendChild(el('p', 'voice__ctx', q.ctx));
    if (q.orig) {
      var d = el('details', 'voice__orig'); d.appendChild(el('summary', null, M.translated));
      var o = el('p', null, q.orig); o.lang = 'he'; o.dir = 'rtl'; d.appendChild(o); fig.appendChild(d);
    }
    return fig;
  }

  function render() {
    var p = data.places[place];
    panelTitle.textContent = (inRoom ? M.inRoom + ' ' : '') + p.title;
    panelBody.textContent = '';
    panelBody.appendChild(el('p', null, p.text));
    if (place === 'garden') {
      panelBody.appendChild(quoteNode(stele));
      var b = el('button', 'btn btn--quiet', M.next); b.type = 'button';
      b.addEventListener('click', function () { setStele((stele + 1) % data.quotes.length); });
      panelBody.appendChild(b);
    }
    if (data.rooms[place]) {
      var a = el('a', 'ppanel__full', M.full); a.href = '#room-' + place;
      a.addEventListener('click', function () { var d = document.getElementById('room-' + place); if (d) d.open = true; });
      panelBody.appendChild(el('p')).appendChild(a);
    }
    panelLink.href = p.href; panelLink.textContent = p.link;
  }

  function setStele(i) {
    stele = i; if (api) api.setActiveStele(i);
    if (inRoom === 'garden') { page = i; drawScreen(); }
    render();
  }

  /* ---------- in-room UI: exit + look controls (DOM), info screen mapped onto the 3D wall ---------- */
  var roomUi = el('div', 'room-ui'); roomUi.hidden = true;
  roomUi.setAttribute('role', 'group'); roomUi.setAttribute('aria-label', M.inRoom);
  var exitBtn = el('button', 'room-ui__exit', M.exit); exitBtn.type = 'button';
  var left = el('div', 'room-ui__main'); left.appendChild(exitBtn);
  // Presets so both sides of the room are discoverable without guessing a drag.
  var presets = el('div', 'room-ui__presets');
  [['screen', M.readScreen], ['photos', M.viewPhotos]].forEach(function (d) {
    var b = el('button', 'room-ui__preset', d[1]); b.type = 'button'; b.setAttribute('data-preset', d[0]);
    presets.appendChild(b);
  });
  left.appendChild(presets);
  roomUi.appendChild(left);
  var looks = el('div', 'room-ui__look');
  [['left', '‹', M.lookLeft], ['up', '˄', M.lookUp], ['down', '˅', M.lookDown], ['right', '›', M.lookRight]].forEach(function (d) {
    var b = el('button'); b.type = 'button'; b.setAttribute('data-look', d[0]);
    b.appendChild(el('span', null, d[1])).setAttribute('aria-hidden', 'true');
    b.appendChild(el('span', 'vh', d[2]));
    looks.appendChild(b);
  });
  roomUi.appendChild(looks);
  var help = el('p', 'room-ui__help', M.roomHelp); roomUi.appendChild(help);
  stage.appendChild(roomUi);

  var screen = el('section', 'room-screen'); screen.hidden = true; screen.id = 'roomScreen';
  screen.setAttribute('aria-roledescription', 'screen');
  stage.appendChild(screen);

  function pages() {
    var r = data.rooms[inRoom]; if (!r) return [];
    if (inRoom === 'garden') return data.quotes.map(function (q) { return { quote: q }; });
    var per = stage.clientWidth < 700 ? 1 : 2, out = [];
    for (var i = 0; i < r.items.length; i += per) out.push({ items: r.items.slice(i, i + per) });
    return out;
  }
  function drawScreen() {
    if (!inRoom) return;
    var r = data.rooms[inRoom], ps = pages(), n = ps.length;
    page = Math.max(0, Math.min(page, n - 1));
    var narrow = stage.clientWidth < 700;
    screen.classList.toggle('is-narrow', narrow);
    screen.textContent = '';
    screen.setAttribute('aria-label', data.places[inRoom].title);
    screen.appendChild(el('p', 'rs__kicker', r.kicker));
    var h = el('p', 'rs__title', data.places[inRoom].title); h.setAttribute('role', 'heading'); h.setAttribute('aria-level', '3');
    screen.appendChild(h);
    var body = el('div', 'rs__body'), pg = ps[page];
    body.tabIndex = 0;
    body.setAttribute('aria-label', M.full);
    if (pg && pg.quote) {
      var bq = el('blockquote', 'rs__quote', '“' + pg.quote.text + '”'); body.appendChild(bq);
      body.appendChild(el('p', 'rs__who', pg.quote.name + ' · ' + pg.quote.role));
      if (pg.quote.orig) body.appendChild(el('p', 'rs__note', M.translated.replace(/:$/, '.')));
    } else if (pg) {
      var ul = el('ul', 'rs__list');
      pg.items.forEach(function (t) { ul.appendChild(el('li', null, t)); });
      body.appendChild(ul);
    }
    screen.appendChild(body);
    var foot = el('div', 'rs__foot');
    if (n > 1) {
      var prev = el('button', 'rs__btn', M.prev); prev.type = 'button'; prev.disabled = page === 0;
      var next = el('button', 'rs__btn', M.nextPage); next.type = 'button'; next.disabled = page === n - 1;
      prev.addEventListener('click', function () { turn(-1); });
      next.addEventListener('click', function () { turn(1); });
      foot.appendChild(prev);
      foot.appendChild(el('span', 'rs__count', M.page + ' ' + (page + 1) + ' ' + M.of + ' ' + n));
      foot.appendChild(next);
    }
    if (r.cta) { var c = el('a', 'rs__cta', r.cta.text); c.href = r.cta.href; foot.appendChild(c); }
    else { var f = el('a', 'rs__more', data.places[inRoom].link); f.href = data.places[inRoom].href; foot.appendChild(f); }
    screen.appendChild(foot);
    if (api) api.refreshScreen();
  }
  function turn(d) {
    page += d;
    if (inRoom === 'garden') { stele = (page + data.quotes.length) % data.quotes.length; if (api) api.setActiveStele(stele); render(); }
    drawScreen();
    var b = screen.querySelectorAll('.rs__btn')[d < 0 ? 0 : 1];
    if (b && !b.disabled) b.focus(); else { var o = screen.querySelector('.rs__btn:not([disabled])'); if (o) o.focus(); }
  }

  function showRoomUi(id) {
    inRoom = id;
    roomUi.hidden = !id; screen.hidden = !id; camBox.hidden = !!id || !api;
    stage.classList.toggle('is-room', !!id);
    if (id) { page = id === 'garden' ? stele : 0; drawScreen(); }
  }

  function enterRoom(id) {
    if (!api || !api.enterRoom(id)) return;
    showRoomUi(id);
    var cv = api.canvas;
    if (!reduceMq.matches && cv) { cv.classList.remove('is-entering'); void cv.offsetWidth; cv.classList.add('is-entering'); }
    say(M.inRoom + ' ' + data.places[id].title + '. ' + M.roomHelp);
    // A choice in the place list can sit below the viewer: bring the room into view (minimal scroll,
    // no smooth scroll under reduced motion), then focus it so the arrow keys look around.
    var r = stage.getBoundingClientRect();
    if (r.top < 0 || r.bottom > window.innerHeight) stage.scrollIntoView({ block: 'nearest', behavior: reduceMq.matches ? 'auto' : 'smooth' });
    worldEl.focus({ preventScroll: true });
  }
  function leaveRoom(focus) {
    if (!inRoom) return;
    if (api) api.exitRoom();
    showRoomUi(null);
    say(M.ready);
    render();
    if (focus) worldEl.focus({ preventScroll: true });
  }

  function select(id, o) {
    o = o || {};
    if (!data.places[id]) return;
    place = id;
    document.querySelectorAll('.places li').forEach(function (li) { li.classList.toggle('is-active', li.getAttribute('data-place') === id); });
    document.querySelectorAll('.pick').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-place') === id)); });
    hotBox.querySelectorAll('.hot').forEach(function (h) { h.classList.toggle('is-active', h.getAttribute('data-place') === id); });
    if (poster) {
      poster.classList.toggle('has-active', id !== 'overview');
      poster.querySelectorAll('.p-isle').forEach(function (g) { g.classList.toggle('is-active', g.getAttribute('data-place') === id); });
    }
    if (api) {
      if (id === 'overview') { leaveRoom(false); api.reset(); }
      else if (o.exterior) { leaveRoom(false); api.goTo(id, o); }
      else enterRoom(id);
    }
    render();
  }

  document.querySelectorAll('.pick').forEach(function (b) {
    b.addEventListener('click', function () { select(b.getAttribute('data-place')); });
  });

  /* ---------- fallback decision ---------- */
  var forced = /[?&]fallback=1\b/.test(location.search);
  function webglOk() {
    try { var c = document.createElement('canvas'); return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl'))); }
    catch (e) { return false; }
  }
  if (forced) { say(M.fallback); render(); return; }
  if (!webglOk()) { say(M.nowebgl); render(); return; }
  enter.hidden = false;
  say(M.idle);
  render();

  function load(src) {
    return new Promise(function (res, rej) {
      var s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = function () { rej(new Error(src)); };
      document.head.appendChild(s);
    });
  }

  function fail(msg) {
    showRoomUi(null);
    stage.classList.remove('is-3d');
    camBox.hidden = true; hotBox.textContent = '';
    worldEl.removeAttribute('role'); worldEl.tabIndex = -1;
    if (api && api.dispose) { try { api.dispose(); } catch (e) { /* context already gone */ } }
    var cv = worldEl.querySelector('canvas'); if (cv) cv.remove();
    api = null; window.__goblinWorld = null;
    say(msg);
  }

  /* Hide projected labels that would clip at the stage edge or sit under the controls. */
  var hotEls = {};
  function yieldLabels() {
    var sr = stage.getBoundingClientRect(), cr = camBox.getBoundingClientRect();
    Object.keys(hotEls).forEach(function (k) {
      var e = hotEls[k]; if (e.style.visibility === 'hidden') return;
      var r = e.getBoundingClientRect();
      var out = r.left < sr.left + 8 || r.right > sr.right - 8 || r.top < sr.top + 8 || r.bottom > sr.bottom - 8;
      var underCam = !(r.right < cr.left - 8 || r.left > cr.right + 8 || r.bottom < cr.top - 8 || r.top > cr.bottom + 8);
      e.style.opacity = out || underCam ? '0' : '';
      e.style.pointerEvents = out || underCam ? 'none' : '';
    });
  }

  enter.addEventListener('click', function () {
    enter.disabled = true;
    say(M.loading);
    load('/goblinai-v2/vendor/three.min.js').then(function () { return load('/goblinai-v2/world.js'); }).then(function () {
      worldEl.setAttribute('role', 'application');
      worldEl.tabIndex = 0;
      api = window.GoblinWorld.init(worldEl, {
        reducedMotion: reduceMq.matches,
        rooms: data.rooms,
        imageSources: {
          'assets/field-eduhack-panel.jpg': '/goblinai-v2/assets/field-eduhack-panel.jpg',
          'assets/kaye-li-banner.jpg': '/goblinai-v2/assets/kaye-li-banner.jpg',
          'assets/neve-midbar-cards.jpg': '/goblinai-v2/assets/neve-midbar-cards.jpg',
          'assets/field-baku-hall.jpg': '/goblinai-v2/assets/field-baku-hall.jpg'
        },
        onHotspotsUpdated: yieldLabels,
        onFail: function () { fail(M.lost); }
      });
      window.__goblinWorld = api;
      stage.classList.add('is-3d');
      camBox.hidden = false;
      ORDER.forEach(function (id) {
        var b = el('button', 'hot', data.places[id].title);
        b.type = 'button'; b.tabIndex = -1; b.setAttribute('data-place', id);
        b.addEventListener('click', function () { select(id); });
        hotBox.appendChild(b); hotEls[id] = b;
      });
      api.attachHotspots(hotEls);
      api.attachScreen(screen);
      api.onPick(function (id) { select(id); });
      api.onStele(function (i) { stele = i; api.setActiveStele(i); });
      api.setActiveStele(stele);
      // The 3D view opens on the campus; a later choice enters a room.
      if (place !== 'overview') select(place, { instant: true, exterior: true });
      else select('overview', { instant: true });
      say(M.ready);
      worldEl.focus({ preventScroll: true });
    }).catch(function () { enter.disabled = false; fail(M.failed); enter.hidden = false; });
  });

  camBox.addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b || !api) return;
    var a = b.getAttribute('data-cam');
    var s = rtl ? -1 : 1;
    if (a === 'left') api.orbit(0.35 * s, 0);
    else if (a === 'right') api.orbit(-0.35 * s, 0);
    else if (a === 'in') api.zoom(0.82);
    else if (a === 'out') api.zoom(1.22);
    else if (a === 'home') select('overview');
  });

  exitBtn.addEventListener('click', function () { leaveRoom(true); });
  looks.addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b || !api) return;
    var a = b.getAttribute('data-look');
    if (a === 'left') api.look(0.4, 0);
    else if (a === 'right') api.look(-0.4, 0);
    else if (a === 'up') api.look(0, 0.15);
    else if (a === 'down') api.look(0, -0.15);
  });
  presets.addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b || !api) return;
    var w = b.getAttribute('data-preset');
    // Photographs hang on the left wall (yaw +90°); the screen is straight ahead (yaw 0).
    if (w === 'photos') api.lookTo(Math.PI / 2, 0); else api.resetRoomView();
  });

  worldEl.addEventListener('keydown', function (e) {
    if (!api) return;
    var k = e.key, used = true;
    if (inRoom) {
      if (k === 'ArrowLeft') api.look(0.15, 0);
      else if (k === 'ArrowRight') api.look(-0.15, 0);
      else if (k === 'ArrowUp') api.look(0, 0.08);
      else if (k === 'ArrowDown') api.look(0, -0.08);
      else if (k === 'Escape') leaveRoom(true);
      else if (k === '0' || k === 'Home') select('overview');
      else if (/^[1-8]$/.test(k)) select(ORDER[+k - 1]);
      else used = false;
    } else {
      if (k === 'ArrowLeft') api.orbit(0.15, 0);
      else if (k === 'ArrowRight') api.orbit(-0.15, 0);
      else if (k === 'ArrowUp') api.orbit(0, -0.08);
      else if (k === 'ArrowDown') api.orbit(0, 0.08);
      else if (k === '+' || k === '=') api.zoom(0.88);
      else if (k === '-' || k === '_') api.zoom(1.14);
      else if (k === '0' || k === 'Home') select('overview');
      else if (/^[1-8]$/.test(k)) select(ORDER[+k - 1]);
      else used = false;
    }
    if (used) e.preventDefault();
  });
  // Escape from the room controls or the in-world screen also exits (never while typing elsewhere).
  stage.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape' || !inRoom || e.target === worldEl) return;
    e.preventDefault(); leaveRoom(true);
  });

  var narrowWas = null;
  window.addEventListener('resize', function () {
    var n = stage.clientWidth < 700;
    if (inRoom && n !== narrowWas) drawScreen();
    narrowWas = n;
  });

  reduceMq.addEventListener('change', function () { if (api) api.setReducedMotion(reduceMq.matches); });
})();
