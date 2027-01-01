/* DueDesk start-up: routing, keyboard, day rollover, install hooks. */
(function () {
  'use strict';
  const D = window.D, S = D.store, ui = D.ui, P = D.prefs;
  const TABS = ['today', 'tasks', 'events', 'mail', 'alerts', 'routines', 'insights', 'setup', 'guide'];
  const fromHash = () => { const x = String(location.hash || '').replace(/^#/, ''); return TABS.includes(x) ? x : ''; };

  /* ---------- keyboard ---------- */
  let gAt = 0;
  const rows = () => D.$$('#pane .row[data-id]');
  /* the open item comes first: a key must not act on a row that was only passed on the way */
  const cur = () => { if (ui.sel) return { type: ui.sel.type, id: ui.sel.id }; const r = rows()[ui.kb]; return r ? { type: r.dataset.type, id: r.dataset.id, el: r } : null; };
  const move = (n) => { const list = rows(); if (!list.length) return; if (document.activeElement) document.activeElement.blur(); /* Enter is for the marked row now */ ui.kb = Math.max(0, Math.min(list.length - 1, ui.kb + n)); list.forEach((e, i) => e.classList.toggle('kb', i === ui.kb)); list[ui.kb].scrollIntoView({ block: 'nearest' }); };
  /* One step back: the Escape key and the Android back button share it. True when something closed. */
  D.stepBack = function (typing, t) {
    if (ui.tour) { D.endTour(); return true; }
    if (ui.pop) { D.closePop(); return true; }
    if (ui.dlg) { if (!D.firstAsk()) D.closeDlg(); return true; }
    if (typing) { if (t.id === 'pk-title' && ui.sel) { const x = ui.sel.type === 'event' ? S.eventById[ui.sel.id] : S.taskById[ui.sel.id]; if (x) { t.value = x.title; t.__typed = false; } } t.blur(); return true; }
    if (ui.sel) { D.closePeek(); return true; }
    if (ui.panel) { D.closePanel(); return true; }
    if (ui.multi) { ui.multi = null; D.render(); return true; }
    if (ui.drawer) { ui.drawer = false; D.render(); return true; }
    if (ui.filt.q) { ui.filt.q = ''; D.render(); return true; }
    return false;
  };
  D.hostBack = function () { if (D.stepBack(false, null)) return; if (ui.tab !== 'today' && !D.linked()) { D.go('today'); return; } const H = window.CairnHost || window.DocketHost; if (H && typeof H.exit === 'function') H.exit(); };
  /* A window, a menu and the open item over the page keep the keyboard inside them, and the arrows walk through a menu */
  const inside = (box) => D.$$('button, a[href], input, select, textarea, summary, [tabindex="0"]', box).filter((e) => !e.disabled && e.type !== 'hidden' && e.getClientRects().length && !e.closest('[inert]'));
  const cage = () => { const pk = D.$('#peek'); return ui.tour || ui.pop || ui.dlg || (pk && !pk.hidden && pk.getAttribute('role') === 'dialog' ? pk : null); };
  const walk = (ev, typing) => {
    const box = cage(), arrow = { ArrowDown: 1, ArrowUp: -1, Home: 0, End: 0 }[ev.key]; if (!box || (ev.key !== 'Tab' && (arrow == null || typing || box !== ui.pop))) return false;
    const L = inside(box), i = L.indexOf(document.activeElement); if (!L.length) return false; let to;
    if (ev.key !== 'Tab') to = ev.key === 'Home' ? 0 : ev.key === 'End' ? L.length - 1 : i < 0 ? (arrow > 0 ? 0 : L.length - 1) : (i + arrow + L.length) % L.length;
    else if (i < 0 && box.contains(document.activeElement) && !ev.shiftKey) return false; /* the window itself has the focus: the next one is its first control */
    else if (ev.shiftKey ? i > 0 : i >= 0 && i < L.length - 1) return false; else to = ev.shiftKey ? L.length - 1 : 0;
    ev.preventDefault(); L[to].focus(); return true;
  };
  document.addEventListener('keydown', (ev) => {
    const t = ev.target, typing = t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
    if (ev.key === 'Escape') { D.stepBack(typing, t); return; }
    if (walk(ev, typing)) return; if (ev.key === ' ' && !typing && t.matches && t.matches('div[role=button], tr[tabindex]')) { ev.preventDefault(); if (!ev.repeat) t.click(); return; } /* a row is a button, and Space presses a button */
    if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'k') { ev.preventDefault(); D.palette(); return; }
    if (!typing && !ui.dlg && !ui.tour && (ev.key === '[' || ((ev.ctrlKey || ev.metaKey) && ev.key === '\\'))) { ev.preventDefault(); D.toggleSide(); return; } /* by the character, so it also works where [ needs AltGr */
    if (typing || ev.ctrlKey || ev.metaKey || ev.altKey || ui.dlg || ui.tour || ui.pop) return;
    if (t && t.closest && t.closest('#spanel')) return; /* in the settings panel, keys belong to its controls */
    const k = ev.key.length === 1 ? ev.key.toLowerCase() : ev.key;
    if (gAt && Date.now() - gAt < 1200) { gAt = 0; const to = { t: 'today', k: 'tasks', e: 'events', m: 'mail', a: 'alerts', r: 'routines', i: 'insights', s: 'setup', h: 'guide' }[k]; if (to) { ev.preventDefault(); if (to === 'setup') P.sub.setup = 'index'; D.go(to); return; } }
    if (k === 'g') { gAt = Date.now(); return; }
    if (k === '/') { ev.preventDefault(); const f = D.$('#find'); if (f && f.offsetParent) f.focus(); else D.palette(); return; }
    if (k === '?') { D.openSetting('keys'); return; }
    if (k === 'n') { ev.preventDefault(); D.newTask(); return; }
    if (k === ',' && ui.tab !== 'setup') { ev.preventDefault(); if (ui.panel) D.closePanel(); else D.customise(); return; }
    if (k === 'b' && !ui.sel) { ev.preventDefault(); D.backlog(); return; }
    if (ui.sel && (k === 'j' || k === 'k')) { ev.preventDefault(); D.stepSel(k === 'j' ? 1 : -1); return; } /* an open item steps to its neighbour */
    if (k === 'j' || k === 'ArrowDown') { ev.preventDefault(); move(1); return; }
    if (k === 'k' || k === 'ArrowUp') { ev.preventDefault(); move(-1); return; }
    if (k === 'f' && ui.tab === 'tasks') { const b = D.$('#btn-filter'); if (b) { ev.preventDefault(); b.click(); } return; }
    if (/^[1-6]$/.test(k)) { const tabs = D.$$('#pane .bar .tab'); if (tabs[Number(k) - 1]) { ev.preventDefault(); tabs[Number(k) - 1].click(); } return; }
    const c = cur(); if (!c) return;
    if (k === 'Enter' && c.el && !(t && t.closest && t.closest('button, a, [role=button], [role=menuitem], [role=checkbox], [tabindex="0"]'))) { ev.preventDefault(); D.open(c.type, c.id); return; }
    if (c.type !== 'task') return; const task = S.taskById[c.id]; if (!task) return;
    if (k === 'x') { ev.preventDefault(); task.status === 'open' ? D.act.done(task) : D.act.reopen(task); }
    else if (k === 's' && task.status === 'open') { ev.preventDefault(); D.act.snooze(task, D.addDays(D.TODAY, 1)); }
    else if (k === 'e') { ev.preventDefault(); const to = { type: 'task', id: task.id, focus: 'pk-title' }; D.keepNote(to); ui.sel = to; D.render(); }
  });

  /* ---------- small global hooks ---------- */
  window.addEventListener('hashchange', () => { const x = fromHash(); if (x && x !== ui.tab) D.go(x); });
  window.addEventListener('resize', () => { clearTimeout(window.__dkR); window.__dkR = setTimeout(() => { D.applyLook(); D.render(); }, 150); });
  window.addEventListener('beforeinstallprompt', (ev) => { ev.preventDefault(); ui.installEvt = ev; if (ui.tab === 'setup') D.render(); });
  document.addEventListener('click', (ev) => { if (ui.drawer && !ev.target.closest('#side') && !ev.target.closest('#mtop') && !ev.target.closest('#bnav')) { ui.drawer = false; D.render(); } });
  try { const mq = window.matchMedia('(prefers-color-scheme: dark)'); (mq.addEventListener ? mq.addEventListener.bind(mq, 'change') : mq.addListener.bind(mq))(() => { D.applyLook(); D.render(); }); } catch (e) { /* older browser */ }
  try { new MutationObserver(() => D.applyLook()).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] }); } catch (e) { /* no observer */ }
  /* every half minute: a new day, or a new part of the day, redraws the page */
  let hour = '', seen = D.TODAY; /* the day this clock saw last: data that comes just after midnight moves D.TODAY on before the clock looks */
  const tick = () => { const now = D.today(), hh = D.nowHM().slice(0, 2), newDay = now !== seen; seen = now; if (newDay) { D.TODAY = now; ui.tcat = []; if (!D.linked()) D.runRoutines(); } if (newDay || (hour && hh !== hour && ui.tab === 'today' && !ui.dlg)) D.renderData(); hour = hh; };
  D.tick = tick; tick(); setInterval(tick, 30000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) tick(); });

  /* ---------- desktop app polish (only inside the installed Claude desktop app window) ---------- */
  let badge = null, polished = false; const quiet = (f) => Promise.resolve().then(f).catch(() => {}); /* what Claude's app answers, or whether it answers, must not stop the page */
  function desktopPolish() {
    const dk = S.desktop; if (polished || !dk || !dk.app) return; polished = true; /* once: the size that the owner gives the window stays */
    const img = new Image(); img.onload = () => { try { const c = document.createElement('canvas'); c.width = c.height = 256; c.getContext('2d').drawImage(img, 0, 0, 256, 256); const u = c.toDataURL('image/png'); quiet(() => dk.app.dock.setIcon(u)); } catch (e) { /* keep the stock icon */ } }; img.src = 'icons/icon-512.png';
    if (dk.window) quiet(() => dk.window.setOptions({ width: 1320, height: 880, minWidth: 380, minHeight: 560 }));
  }
  function desktopBadge() { const dk = S.desktop; if (!dk || !dk.app) return; const n = D.counts().needs, txt = n ? String(n) : ''; if (txt !== badge) { badge = txt; quiet(() => dk.app.dock.setBadge(txt)); } }

  /* ---------- go ---------- */
  let first = true, welcomed = false, opened = false;
  /* A brand-new tracker inside Claude gets the same first-run questions, once its settings have loaded and show nothing is set up. */
  const welcome = () => {
    if (welcomed || S.mode !== 'claude' || !S.ready || !S.loaded['config/workspace'] || !S.loaded['config/app'] || !S.loaded.series) return;
    welcomed = true;
    if (!S.ws.setupDone && !S.tasks.length && !S.series.length && S.canWrite !== false) setTimeout(D.onboard, 0);
  };
  D.onData(() => {
    if (first && S.ready) {
      first = false;
      if (S.mode === 'local') { if (!D.linked()) D.runRoutines(); if (D.syncStart) D.syncStart(); D.linkBoot(); } /* a linked phone leaves its own copy as it was */
    }
    welcome();
    /* inside Claude the routines open their tasks once everything they depend on has loaded */
    if (!opened && S.mode === 'claude' && S.wsLoaded && ['tasks', 'series', 'config/app', 'meta/deleted', 'config/holidays'].every((k) => S.loaded[k])) { opened = true; D.runRoutines(); }
    if (S.ready) { desktopPolish(); desktopBadge(); }
    D.renderData();
  });
  ui.tab = fromHash() || (TABS.includes(P.startTab) ? P.startTab : 'today');
  D.applyLook();
  D.$('#fab').addEventListener('click', () => (ui.tab === 'events' ? D.newEvent() : D.newTask()));
  { const sc = document.getElementById('pscrim'); if (sc) sc.addEventListener('click', () => D.closePeek()); }
  { const pane = document.getElementById('pane'); let tick = false; if (pane) pane.addEventListener('scroll', () => { if (tick) return; tick = true; requestAnimationFrame(() => { tick = false; if (D.spy) D.spy(); }); }, { passive: true }); }
  D.renderNow();
  D.boot();
  if (!window.claude && 'serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    /* a newer DueDesk took over behind this page: the page on screen is still the old one until it is loaded again */
    if (navigator.serviceWorker.controller) navigator.serviceWorker.addEventListener('controllerchange', () => D.toast('A newer DueDesk is ready. Reload the page to use it.'), { once: true });
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
})();
