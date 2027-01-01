/* DueDesk shell: look and feel, navigation, rows, the detail pane, popovers, dialogs and toasts. */
(function () {
  'use strict';
  const D = window.D, S = D.store, ui = D.ui, P = D.prefs, { h, ic, clean, arr, plural } = D;

  /* ---------- look ---------- */
  D.ACCENTS = [['Cobalt', '#1D4ED8'], ['Ink', '#27348B'], ['Teal', '#0F766E'], ['Forest', '#1F7A3D'], ['Plum', '#7A2E8E'], ['Rust', '#B4441B'], ['Graphite', '#3B4558']];
  /* typefaces that ship with the app (all open licence); the last one uses whatever the device has */
  D.FONTS = [['figtree', 'Figtree', "'Figtree'", 'Friendly and clean'], ['inter', 'Inter', "'Inter'", 'Neutral and precise'], ['geist', 'Geist', "'Geist'", 'Crisp and modern'], ['hanken', 'Hanken Grotesk', "'Hanken Grotesk'", 'Calm and even'],
    ['instrument', 'Instrument Sans', "'Instrument Sans'", 'Narrow, with character'], ['manrope', 'Manrope', "'Manrope'", 'Open and geometric'], ['dmsans', 'DM Sans', "'DM Sans'", 'Round and simple'], ['jakarta', 'Plus Jakarta Sans', "'Plus Jakarta Sans'", 'Contemporary'],
    ['onest', 'Onest', "'Onest'", 'Soft and compact'], ['public', 'Public Sans', "'Public Sans'", 'Plain and official'], ['source', 'Source Sans 3', "'Source Sans 3'", 'Classic, fits more text'], ['nunito', 'Nunito Sans', "'Nunito Sans'", 'Rounded and warm'],
    ['lexend', 'Lexend', "'Lexend'", 'Wide, made for easy reading'], ['plex', 'IBM Plex Sans', "'IBM Plex Sans'", 'Technical'], ['system', 'System', '', 'The font of this device']];
  D.HEADS = [['same', 'Same as the text', ''], ['fraunces', 'Fraunces', "'Fraunces'"], ['sourceserif', 'Source Serif', "'Source Serif 4'"], ['plexserif', 'Plex Serif', "'IBM Plex Serif'"]];
  D.TONES = [['tint', 'Tinted', 'A light shade of your accent colour'], ['neutral', 'Neutral', 'Soft grey'], ['warm', 'Warm', 'Paper cream'], ['white', 'White', 'Bright white'], ['custom', 'My own', 'Any colour you like']];
  D.DTONES = [['tint', 'Tinted', 'A deep shade of your accent colour'], ['neutral', 'Neutral', 'Charcoal'], ['warm', 'Warm', 'Dark brown'], ['black', 'Black', 'True black, easy on OLED screens'], ['custom', 'My own', 'Any colour you like']];
  D.CONTRASTS = [['soft', 'Soft'], ['balanced', 'Balanced'], ['strong', 'Strong'], ['black', 'Black']];
  const SANS = ", 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif", SYS = "system-ui, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif";
  D.fontCss = (id) => { const f = D.FONTS.find((x) => x[0] === id) || D.FONTS[0]; return f[2] ? f[2] + SANS : SYS; };
  const W = '#FFFFFF', K = '#000000', LEVEL = { soft: 0, balanced: 1, strong: 2, black: 3 }, lev = (c) => (LEVEL[c] == null ? 2 : LEVEL[c]);
  /* move a colour toward another until it can be read on every surface it sits on */
  const fit = (col, bgs, min, to) => { let n = 0; while (n++ < 40 && bgs.some((b) => D.contrast(col, b) < min)) col = D.mix(col, to, 0.08); return col; };
  /* A page colour of the person's own is kept where text on it can still be read: light enough for the light theme, dark enough for the dark one. */
  const LIGHT_FLOOR = 0.56, DARK_CEIL = 0.075;
  D.clampPage = (hex, dark) => { let c = D.hexIn(hex) || (dark ? '#10141F' : '#EEF1F8'), n = 0; while (n++ < 60 && (dark ? D.lum(c) > DARK_CEIL : D.lum(c) < LIGHT_FLOOR)) c = D.mix(c, dark ? K : W, 0.05); return c; };
  /* light surfaces are mixed from one base colour so page, cards and windows stay in balance: never pure white, never grey mud */
  D.lightTokens = function (a, tone, contrast, shade, own) {
    const base = tone === 'neutral' ? '#5F6877' : tone === 'warm' ? '#9C6A2E' : a, c = lev(contrast), d = shade === 'light' ? 0 : shade === 'deep' ? 2 : 1;
    let t;
    if (tone === 'custom') { const p = D.clampPage(own || P.lightBg, false), deep = D.mix(p, '#1B2230', 0.35); t = { paper: p, surface: D.mix(p, W, 0.5), raise: D.mix(p, W, 0.8), wash: D.mix(p, deep, 0.09), wash2: D.mix(p, deep, 0.19), rule: D.mix(p, '#4A5468', 0.17), rule2: D.mix(p, '#4A5468', 0.36) }; }
    else if (tone === 'white') t = { paper: '#FAFBFD', surface: '#FFFFFF', raise: '#FFFFFF', wash: '#F1F4F9', wash2: '#E6EAF3', rule: '#DDE2EB', rule2: '#C3CBD9' };
    else t = { paper: D.mix(base, W, [0.945, 0.92, 0.89][d]), surface: D.mix(base, W, [0.975, 0.962, 0.945][d]), raise: D.mix(base, W, [0.99, 0.985, 0.978][d]), wash: D.mix(base, W, [0.905, 0.875, 0.84][d]), wash2: D.mix(base, W, [0.86, 0.825, 0.785][d]), rule: D.mix(D.mix(base, '#7A8496', 0.5), W, [0.79, 0.75, 0.71][d]), rule2: D.mix(D.mix(base, '#7A8496', 0.5), W, [0.62, 0.58, 0.54][d]) };
    t.surfs = [t.paper, t.surface, t.raise, t.wash];
    if (c === 3) t.ink = t.ink2 = t.ink3 = t.ink4 = K;
    else {
      t.ink = fit(D.mix(a, '#0C1220', [0.7, 0.82, 0.95][c]), t.surfs, [5, 7, 7][c], K);
      t.ink2 = fit(D.mix(t.ink, t.paper, [0.22, 0.18, 0.1][c]), t.surfs.concat(t.wash2), 4.6, t.ink);
      t.ink3 = fit(D.mix(t.ink, t.paper, [0.34, 0.3, 0.2][c]), t.surfs.concat(t.wash2), 4.6, t.ink);
      t.ink4 = fit(D.mix(t.ink, t.paper, [0.42, 0.38, 0.29][c]), t.surfs, 4.6, t.ink);
    }
    return t;
  };
  /* the dark page works the same way: one page colour, and every surface steps up from it */
  D.darkTokens = function (a, tone, contrast, shade, own) {
    const c = lev(contrast), base = tone === 'neutral' ? '#111317' : tone === 'warm' ? '#17130E' : tone === 'black' ? K : tone === 'custom' ? D.clampPage(own || P.darkBg, true) : D.mix(a, '#0A0F1A', 0.92);
    const p = tone === 'black' || tone === 'custom' ? base : shade === 'dim' ? D.mix(base, D.mix(base, '#8A97B4', 0.6), 0.16) : shade === 'deep' ? D.mix(base, K, 0.5) : base, hue = D.mix(D.mix(a, '#8E9BB5', 0.72), W, 0.25), up = (n) => D.mix(p, hue, n);
    const t = { paper: p, surface: up(0.045), raise: up(0.08), wash: up(0.085), wash2: up(0.15), rule: up(0.15), rule2: up(0.27) };
    t.surfs = [t.paper, t.surface, t.raise, t.wash];
    if (c === 3) t.ink = t.ink2 = t.ink3 = t.ink4 = W;
    else {
      t.ink = D.mix(W, D.mix(a, p, 0.4), [0.2, 0.11, 0.04][c]);
      t.ink2 = fit(D.mix(t.ink, p, [0.24, 0.18, 0.1][c]), t.surfs.concat(t.wash2), 4.6, W);
      t.ink3 = fit(D.mix(t.ink, p, [0.4, 0.34, 0.22][c]), t.surfs.concat(t.wash2), 4.6, W);
      t.ink4 = fit(D.mix(t.ink, p, [0.48, 0.42, 0.32][c]), t.surfs, 4.6, W);
    }
    return t;
  };
  /* the Android app says when the phone turns light or dark while DueDesk is open: its page is not started again for that */
  let phoneDark = null; D.hostDark = (v) => { phoneDark = !!v; D.applyLook(); D.render(); };
  D.isDark = function () { if (P.theme === 'system' && phoneDark != null) return phoneDark; const r = document.documentElement, mq = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)'); return P.theme === 'dark' || (P.theme === 'system' && (r.getAttribute('data-theme') === 'dark' || (r.getAttribute('data-theme') !== 'light' && !!(mq && mq.matches)))); };
  /* every colour on screen, worked out from the choices in Settings. Pure: the contrast checks in the tests read it too. */
  D.lookTokens = function (p, dark) {
    const a = D.hexIn(p.accent) || '#1D4ED8', T = dark ? D.darkTokens(a, p.dtone, p.contrast, p.dshade, p.darkBg) : D.lightTokens(a, D.TONES.some((x) => x[0] === p.tone) ? p.tone : 'tint', p.contrast, p.shade, p.lightBg), to = dark ? W : K;
    const accW = dark ? D.mix(a, T.paper, 0.76) : D.mix(a, T.raise, p.shade === 'deep' ? 0.82 : 0.87), acc = fit(dark ? D.mix(a, W, 0.52) : a, T.surfs.concat(accW), 4.6, to);
    const v = { paper: T.paper, surface: T.surface, raise: T.raise, wash: T.wash, 'wash-2': T.wash2, rule: T.rule, 'rule-2': T.rule2, ink: T.ink, 'ink-2': T.ink2, 'ink-3': T.ink3, 'ink-4': T.ink4,
      accent: acc, 'accent-2': dark ? D.mix(acc, W, 0.24) : D.mix(acc, K, 0.16), 'accent-ink': D.contrast(acc, W) >= D.contrast(acc, '#0A1022') ? W : '#0A1022', 'accent-wash': accW, 'accent-rule': dark ? D.mix(a, T.paper, 0.52) : D.mix(a, T.raise, 0.64) };
    /* late, soon and done keep their meaning on any page colour: the wash is mixed into the page, the text is moved until it reads */
    for (const [k, l, d] of [['late', '#B82216', '#FF8E82'], ['soon', '#8A4F00', '#F0B55E'], ['ok', '#136B38', '#62D198']]) { const base = dark ? d : l, wash = D.mix(base, T.raise, dark ? 0.84 : 0.87); v[k + '-wash'] = wash; v[k] = fit(base, T.surfs.concat(wash, accW), 4.6, to); }
    /* the sidebar: the accent, a colour of its own, or quiet like the page. Its text is dark or light, whichever reads. */
    const own = D.hexIn(p.sideColor), quiet = p.side === 'paper';
    const slab = quiet ? T.wash : own || (dark ? D.mix(a, '#0A0F1C', 0.72) : D.mix(a, '#0B1640', 0.3)), light = D.contrast(slab, W) >= D.contrast(slab, '#0B1020') , sInk = quiet ? T.ink : light ? W : '#0B1020';
    const sb = (n) => D.mix(slab, sInk, n);
    v.slab = slab; v['slab-2'] = D.mix(slab, light && !quiet ? K : T.ink, 0.12); v['slab-ink'] = sInk; v['slab-hover'] = quiet ? T.wash2 : sb(0.09); v['slab-on'] = quiet ? T.surface : sb(0.17); v['slab-rule'] = quiet ? T.rule : sb(0.16);
    v['slab-ink-2'] = lev(p.contrast) === 3 ? sInk : fit(D.mix(sInk, slab, lev(p.contrast) === 2 ? 0.16 : 0.26), [slab, v['slab-hover'], v['slab-on']], 4.6, sInk);
    v['slab-hot'] = quiet ? v.late : light ? W : '#8F160C'; v['slab-hot-ink'] = quiet ? T.paper : light ? '#A81C10' : W;
    v.shade = light && !quiet ? 'dark' : 'light';
    return v;
  };
  D.applyLook = function () {
    const r = document.documentElement;
    if (P.theme === 'dark' || P.theme === 'light') { if (r.getAttribute('data-theme') !== P.theme) r.setAttribute('data-theme', P.theme); }
    else if (r.getAttribute('data-cairn-theme')) r.removeAttribute('data-theme');
    if (r.getAttribute('data-cairn-theme') !== (P.theme === 'system' ? '' : '1')) r.setAttribute('data-cairn-theme', P.theme === 'system' ? '' : '1');
    const dark = D.isDark(), set = (k, v) => { if (r.getAttribute(k) !== v) r.setAttribute(k, v); };
    set('data-density', P.density === 'compact' ? 'compact' : 'roomy');
    set('data-side', P.side === 'paper' ? 'paper' : 'slab');
    set('data-motion', P.motion === false ? 'off' : 'on');
    set('data-caps', P.caps === false ? 'off' : 'on');
    set('data-sep', P.sep === 'cards' ? 'cards' : 'lines');
    set('data-weight', P.weight === 'medium' ? 'medium' : 'regular');
    set('data-openw', P.openW === 'wide' ? 'wide' : 'regular');
    set('data-nums', P.nums === 'mono' ? 'mono' : 'tab');
    r.style.fontSize = (window.innerWidth <= 760 ? Number(P.text || 16) + 0.5 : Number(P.text || 16)) + 'px';
    const st = r.style, uiF = D.fontCss(P.font), head = (D.HEADS.find((x) => x[0] === P.fontHead) || D.HEADS[0])[2];
    st.setProperty('--f-ui', uiF); st.setProperty('--f-label', uiF);
    st.setProperty('--f-display', head ? head + ", Georgia, 'Times New Roman', serif" : uiF);
    st.setProperty('--f-num', P.nums === 'mono' ? "'IBM Plex Mono', ui-monospace, 'Cascadia Mono', Consolas, monospace" : uiF);
    set('data-head', head ? 'serif' : 'sans');
    const R = { square: [2, 3, 4, 5], soft: [4, 8, 12, 99], round: [7, 12, 18, 99] }[P.radius] || [4, 8, 12, 99];
    st.setProperty('--r-1', R[0] + 'px'); st.setProperty('--r-2', R[1] + 'px'); st.setProperty('--r-3', R[2] + 'px'); st.setProperty('--r-pill', R[3] + 'px');
    const V = D.lookTokens(P, dark); D.slabDark = V.shade === 'dark';
    for (const k in V) if (k !== 'shade') st.setProperty('--' + k, V[k]);
    const top = V.slab, meta = document.querySelector('meta[name="theme-color"]'); if (meta) meta.setAttribute('content', top);
    /* the Android app paints the phone's own bars to match */
    const H = window.CairnHost; if (H && typeof H.bars === 'function') { try { H.bars(top, V.surface, !dark, !D.slabDark); } catch (e) { /* older app build */ } }
  };
  /* the name and picture of this workspace, also in the browser tab */
  let iconFor = null;
  D.applyBrand = function () {
    const name = S.ws.name || D.APP; if (document.title !== name) document.title = name;
    const key = JSON.stringify([S.logo, name]); if (key === iconFor || S.mode !== 'local') return; iconFor = key;
    const link = document.querySelector('link[rel="icon"]'); if (!link) return; const doc = S.logo;
    if (!doc || (doc.kind === 'stones' && !doc.color)) { link.href = 'icons/icon-192.png'; return; }
    if (doc.kind === 'image' && doc.data) { link.href = doc.data; return; }
    const el = D.brandMark(64, doc, { name, stone: '#183DAA' }); el.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); if (doc.kind === 'mark' && !doc.color) el.setAttribute('stroke', '#183DAA');
    link.href = 'data:image/svg+xml,' + encodeURIComponent(el.outerHTML);
  };

  /* ---------- toasts ---------- */
  D.toast = function (msg, undo, bad) {
    const box = D.$('#toasts'); if (!box) return;
    const el = h('div', { class: 'toast' + (bad ? ' bad' : '') }, h('span', { text: msg }));
    let timer = 0; const close = () => { clearTimeout(timer); el.remove(); };
    if (undo) el.append(h('button', { type: 'button', text: 'Undo', on: { click: () => { close(); undo(); } } }));
    while (box.children.length > 2) box.firstChild.remove();
    box.append(el); timer = setTimeout(close, undo ? 7000 : bad ? 6000 : 3200);
  };

  /* ---------- popovers and dialogs ---------- */
  const layer = () => D.$('#layer'); let byKey = false; /* the last thing used: a key, or the mouse or a finger */
  /* A control that is drawn again is a new one. It is found by its id, else by its row and its place there, else by its words, so the keyboard can go on from where it was.
     When its row has left the list, the row that took its place is next. */
  const CTL = 'button, a[href], input, select, textarea, summary, [tabindex="0"]', rowMain = (r) => (r.matches('[tabindex="0"]') ? r : r.querySelector('.row-b, [tabindex="0"]') || r.querySelector('button'));
  const spot = (a) => {
    if (!a || a === document.body || !a.closest) return null; if (a.id) return () => document.getElementById(a.id);
    const root = a.closest('#layer .scrim, #side, #mtop, #bnav, #pane, #spanel, #peek, #bulk'); if (!root) return () => a;
    const say = (e) => e.tagName + (e.getAttribute('aria-label') || e.textContent || '').replace(/\d+/g, ''), all = (r) => Array.from(r.querySelectorAll(CTL)), rows = () => Array.from(root.querySelectorAll('[data-id][data-type]')), row = a.closest('[data-id][data-type]'), key = root.dataset.key, name = say(a);
    if (row && root.contains(row)) { const at = rows().indexOf(row), i = row === a ? -1 : all(row).indexOf(a), same = (r) => r.dataset.id === row.dataset.id && r.dataset.type === row.dataset.type, n = rows().filter(same).indexOf(row);
      return () => { const now = rows(), r = now.filter(same)[n] || now.find(same); if (r) return i < 0 ? rowMain(r) : all(r)[i] || rowMain(r); return key === root.dataset.key && now.length ? rowMain(now[Math.min(at, now.length - 1)]) : null; }; }
    const i = all(root).indexOf(a); return () => { const now = all(root), L = now.filter((e) => say(e) === name); return L.length ? L.reduce((p, q) => (Math.abs(now.indexOf(q) - i) < Math.abs(now.indexOf(p) - i) ? q : p)) : key === root.dataset.key && now[i] && now[i].tagName === a.tagName ? now[i] : null; };
  };
  /* back to where it was, but only when nobody else has it, and never into a text box on a phone: that would open its keyboard */
  const lost = () => !document.activeElement || document.activeElement === document.body, goBack = (f) => { const e = f && lost() ? f() : null; if (e && e.isConnected && !(e.matches('input, textarea') && window.matchMedia('(pointer: coarse)').matches)) e.focus({ preventScroll: true }); };
  D.closePop = () => { if (ui.pop) { const f = ui.pop.contains(document.activeElement) && ui.popBack; ui.pop.remove(); ui.pop = null; document.removeEventListener('pointerdown', popOut, true); if (f) goBack(f); } };
  function popOut(ev) { if (ui.pop && !ui.pop.contains(ev.target) && !(ui.popAnchor && ui.popAnchor.contains(ev.target))) { const f = ui.pop.querySelector('input[type=date]'); if (f && f.__leave) f.__leave(); D.closePop(); } }
  /* A date box in a small window. The calendar of the browser gives a whole date at once. Typing gives one after every key, and a click in a date that is
     half typed completes it, so once a key was used the date waits for Enter, or for a click elsewhere. Escape leaves things as they were. */
  D.pickDate = function (aria, val, onSet, o) {
    let typed = false, over = false; const el = h('input', { type: 'date', class: 'in', value: val || '', min: o && o.min, 'aria-label': aria, on: {
      keydown: (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); ev.stopPropagation(); set(); } else if (/^(\d|Arrow(Up|Down)|Backspace|Delete)$/.test(ev.key)) typed = true; }, change: () => { if (!typed) set(); } } });
    const set = () => { const v = el.value; if (over || !D.isYMD(v) || v < '2000' || (o && o.min && v < o.min)) return; over = true; D.closePop(); if (v !== (val || '')) onSet(v); };
    el.__leave = () => { if (typed) set(); }; return h('div', { style: 'padding:6px 10px' }, el);
  };
  D.pop = function (anchor, build, opts) {
    const same = ui.pop && ui.popAnchor === anchor; D.closePop(); if (same) return;
    const el = h('div', { class: 'pop', role: 'menu' }); build(el, D.closePop);
    layer().append(el); ui.pop = el; ui.popAnchor = anchor; ui.popBack = spot(anchor);
    const a = anchor.getBoundingClientRect(), w = el.offsetWidth, hh = el.offsetHeight, vw = window.innerWidth, vh = window.innerHeight;
    let x = opts && opts.right ? a.right - w : a.left, y = a.bottom + 6;
    if (x + w > vw - 8) x = vw - w - 8; if (x < 8) x = 8;
    if (y + hh > vh - 8) y = Math.max(8, a.top - hh - 6);
    el.style.left = x + 'px'; el.style.top = y + 'px';
    setTimeout(() => document.addEventListener('pointerdown', popOut, true), 0);
    const f = el.querySelector('input, button'); if (f && (byKey || !(opts && opts.noFocus))) f.focus(); /* opened with a key, it goes on with the keys */
  };
  D.mi = (label, onClick, o) => h('button', { type: 'button', class: 'mi' + (o && o.danger ? ' dg' : ''), role: o && o.checked != null ? 'menuitemradio' : 'menuitem', 'aria-checked': o && o.checked != null ? String(!!o.checked) : null, on: { click: () => { if (!(o && o.keep)) D.closePop(); onClick(); } } },
    o && o.icon ? ic(o.icon, 'sm') : o && o.dot ? h('i', { class: 'dot', style: '--c:' + o.dot }) : null, h('span', { text: label }), o && o.right != null ? h('span', { class: 'r', text: o.right }) : o && o.checked ? ic('check', 'sm') : null);
  D.closeDlg = () => { if (ui.dlg) { ui.dlg.remove(); ui.dlg = null; ui.dlgBuild = null; goBack(ui.dlgBack); const f = ui.dlgEnd; ui.dlgEnd = null; if (f) f(); } };
  /* the first questions stay until they are answered: a slip of the mouse or a key must not lose the answers */
  D.firstAsk = () => !!ui.dlg && !S.ws.setupDone && !S.tasks.length && !!ui.dlg.querySelector('.ob');
  D.dialog = function (build, cls) {
    D.closePop(); D.closeDlg(); ui.dlgBack = spot(document.activeElement);
    const box = h('div', { class: cls || 'dlg', role: 'dialog', 'aria-modal': 'true' });
    const sc = h('div', { class: 'scrim', on: { pointerdown: (ev) => { if (ev.target === sc && !D.firstAsk()) D.closeDlg(); } } }, box);
    ui.dlg = sc; ui.dlgBuild = () => { box.textContent = ''; build(box, D.closeDlg); };
    ui.dlgBuild(); layer().append(sc);
    const f = box.querySelector('[data-focus]') || box.querySelector('input, textarea, select, button'); if (f) f.focus();
    return box;
  };
  /* only a window that shows how the collection stands; a form that is being filled in stays as it is */
  const redrawDlg = () => { if (ui.dlgBuild && ui.dlg && ui.dlg.querySelector('.set-sec')) { const a = document.activeElement, f = ui.dlg.contains(a) ? spot(a) : null; ui.dlgBuild(); const e = f && f(); if (e) e.focus({ preventScroll: true }); } };
  D.ask = function (title, body, okLabel, onOk, danger) {
    D.dialog((box, close) => { box.append(h('div', { class: 'dlg-h' }, h('h2', { text: title })), h('div', { class: 'dlg-b' }, h('p', { text: body, style: 'color:var(--ink-2)' })), h('div', { class: 'dlg-f' }, h('button', { type: 'button', class: 'btn', text: 'Cancel', on: { click: close } }), h('button', { type: 'button', class: 'btn ' + (danger ? 'dg' : 'pr'), 'data-focus': '1', text: okLabel, on: { click: () => { close(); onOk(); } } }))); });
  };

  /* the colour of a matrix box: the person's own, or the state colours of the look in use */
  D.quadColor = (id) => { const own = D.hexIn(S.ws.matrix.colors[id]); if (own) return own; const v = D.lookTokens(P, D.isDark()); return { q1: v.late, q2: v.accent, q3: v.soon, q4: v['ink-4'] }[id]; };

  /* ---------- small pieces ---------- */
  D.btn = (label, onClick, o) => h('button', { type: 'button', class: 'btn' + (o && o.cls ? ' ' + o.cls : ''), title: o && o.title, 'aria-label': o && o.aria, id: o && o.id, 'aria-pressed': o && o.pressed != null ? String(!!o.pressed) : null, on: { click: onClick } }, o && o.icon ? ic(o.icon, 'sm') : null, label ? h('span', { class: o && o.hideLabel ? 'lbl' : null, text: label }) : null, o && o.n ? h('span', { class: 'n', text: o.n }) : null);
  D.seg = (opts, cur, onPick, aria) => h('div', { class: 'seg', role: 'group', 'aria-label': aria }, opts.map(([v, l, icon]) => h('button', { type: 'button', 'aria-pressed': String(v === cur), title: l, on: { click: () => onPick(v) } }, icon ? ic(icon, 'sm') : null, h('span', { class: icon ? 'lbl' : null, text: l }))));
  D.toggle = (on, onChange, aria) => h('button', { type: 'button', class: 'sw-t', role: 'switch', 'aria-checked': String(!!on), 'aria-label': aria, on: { click: () => onChange(!on) } });
  D.select = (opts, cur, onChange, o) => h('select', { class: 'in' + (o && o.bare ? ' bare' : ''), id: o && o.id, 'aria-label': o && o.aria, on: { change: (ev) => onChange(ev.target.value) } }, opts.map((x) => { const v = Array.isArray(x) ? x[0] : x, l = Array.isArray(x) ? x[1] : x; return h('option', { value: v, text: l, selected: v === cur }); }));
  D.stamp = function (t) {
    if (t.status !== 'open') return h('span', { class: 'stamp none' }, t.closed ? D.shortD(t.closed) : 'Closed', h('small', { text: t.status === 'done' ? 'done' : 'removed' }));
    if (D.notYet(t)) return h('span', { class: 'stamp none' }, D.shortD(t.opens), h('small', { text: 'opens' }));
    if (D.snoozed(t)) return h('span', { class: 'stamp none' }, D.shortD(t.snooze), h('small', { text: 'snoozed' }));
    if (!t.due) return h('span', { class: 'stamp none', text: 'No date' });
    const d = D.diff(D.TODAY, t.due);
    if (d < 0) return h('span', { class: 'stamp late' }, -d + 'd late', h('small', { text: D.shortD(t.due) }));
    if (d === 0) return h('span', { class: 'stamp today' }, 'Today', h('small', { text: D.DOW[D.dow(t.due)] + ' ' + D.shortD(t.due) }));
    if (d === 1) return h('span', { class: 'stamp' }, 'Tomorrow', h('small', { text: D.DOW[D.dow(t.due)] + ' ' + D.shortD(t.due) }));
    return h('span', { class: 'stamp' }, D.shortD(t.due), h('small', { text: d < 7 ? D.DOWL[D.dow(t.due)] : 'in ' + d + ' days' }));
  };
  D.catTag = (c) => (c ? h('span', { class: 'cat' }, h('i', { class: 'dot', style: '--c:' + D.catColor(c) }), c) : null);
  const priClass = (p) => (p === 'Critical' ? ' p0' : p === 'High' ? ' p1' : p === 'Low' ? ' p3' : '');
  D.check = (t) => h('button', { type: 'button', class: 'ck' + priClass(t.priority) + (t.kind === 'waiting' ? ' wait' : ''), role: 'checkbox', 'aria-checked': String(t.status === 'done'), 'aria-label': (t.status === 'done' ? 'Reopen: ' : 'Mark complete: ') + t.title, title: t.priority + ' priority. Click to ' + (t.status === 'done' ? 'reopen' : 'mark complete'), on: { click: (ev) => { ev.stopPropagation(); t.status === 'open' ? D.act.done(t) : D.act.reopen(t); } } }, h('i', null, ic('check')));

  /* ---------- selection and the detail pane ---------- */
  /* a note that was typed and not sent yet is saved when its window goes, as the other fields of that window are */
  D.keepNote = (to) => { const s = ui.sel; if (to && s && s.type === to.type && s.id === to.id) return; const e = s && s.type === 'task' && document.getElementById('pk-note'), v = e ? e.value : '', t = s && S.taskById[s.id]; if (!clean(v) || !t || !e.closest('#peek') || e.closest('#peek').dataset.id !== 'task' + s.id) return; e.value = ''; D.act.note(t, v); };
  D.open = (type, id) => { D.keepNote(); ui.sel = { type, id }; D.render(); };
  D.closePeek = () => { D.keepNote(); ui.sel = null; D.render(); };
  const isSel = (type, id) => ui.sel && ui.sel.type === type && ui.sel.id === id;

  /* ---------- rows ---------- */
  /* the facts line: the things worth knowing before a task is opened. Settings, Task rows, chooses which ones show. */
  D.priChip = (p) => h('span', { class: 'f pri ' + (p === 'Critical' ? 'p0' : p === 'High' ? 'p1' : p === 'Low' ? 'p3' : 'p2'), title: 'Priority: ' + p }, ic('flag'), p);
  D.facts = function (t, o) {
    o = o || {};
    const F = P.rowF, out = [], f = (cls, title, a, b) => h('span', { class: 'f' + (cls ? ' ' + cls : ''), title }, a, b);
    if (F.pri && (t.priority !== 'Normal' || P.priNormal !== false)) out.push(D.priChip(t.priority));
    if (F.cat && t.cat && !o.noCat) out.push(f('', 'Category: ' + t.cat, h('i', { class: 'dot', style: '--c:' + D.catColor(t.cat) }), t.cat));
    if (F.start && t.status === 'open') { const s0 = t.opens || t.opened; if (s0) out.push(f(D.notYet(t) ? 'acc' : '', (D.notYet(t) ? 'Opens ' : 'Started ') + D.longD(s0), ic('start'), (D.notYet(t) ? 'Opens ' : 'Start ') + D.shortD(s0))); }
    if (o.due && F.due && t.due && t.status === 'open') out.push(f(D.late(t) ? 'late' : '', 'Due ' + D.longD(t.due), ic('calendar'), 'Due ' + D.shortD(t.due)));
    if (F.space && ui.space === 'All' && S.spaces.length > 1 && t.area) out.push(f('', 'Space: ' + t.area, h('i', { class: 'dot ring', style: '--c:' + D.spaceColor(t.area) }), t.area));
    if (F.who && !o.noWho) { if (t.kind === 'waiting') out.push(f('', 'Waiting on someone else', ic('wait'), 'Waiting' + (t.who ? ' on ' + t.who : ''))); else if (t.who) out.push(f('', 'Person: ' + t.who, ic('user'), t.who)); }
    if (F.kind && t.kind === 'reply') out.push(f('', 'A reply is owed', ic('reply'), 'Reply'));
    if (t.period) out.push(f('', 'Period', null, t.period));
    if (F.src) { const src = D.srcOf(t); if (src !== 'mine') out.push(f('', 'Came from: ' + (D.SRCL[src] || src), ic(src === 'slack' ? 'slack' : src === 'routine' ? 'routine' : src === 'return' ? 'sheet' : 'mail'), D.SRCL[src] || src)); }
    if (F.subs && t.subs.length) { const dn = t.subs.filter((x) => x.d).length; out.push(f(dn === t.subs.length ? 'ok' : '', 'Checklist: ' + dn + ' of ' + t.subs.length + ' done', ic('select'), dn + '/' + t.subs.length)); }
    if (F.notes) { const notes = t.log.filter((l) => l.by === 'me').length; if (notes) out.push(f('', plural(notes, 'note') + ' from you', ic('note'), String(notes))); }
    if (t.link) out.push(f('', 'Has a link', ic('link'), null));
    if (F.next && clean(t.next)) out.push(f('nx', 'Next step', ic('right'), t.next));
    if (t.hint) out.push(h('span', { class: 'tag acc', text: 'Looks done' }));
    return out;
  };
  D.togglePick = (id) => { if (!ui.multi) ui.multi = new Set(); if (ui.multi.has(id)) ui.multi.delete(id); else ui.multi.add(id); D.render(); };
  D.taskRow = function (t, o) {
    o = o || {};
    const facts = P.showMeta !== false ? D.facts(t, o) : [], ms = !!ui.multi, picked = ms && ui.multi.has(t.id);
    const acts = ms ? null : h('div', { class: 'acts' },
      h('button', { type: 'button', class: 'act' + (t.pin ? ' on' : ''), title: t.pin ? 'Remove from Focus' : 'Pin to Focus', 'aria-label': t.pin ? 'Remove from Focus' : 'Pin to Focus', 'aria-pressed': String(!!t.pin), on: { click: (ev) => { ev.stopPropagation(); D.act.patchTask(t, { pin: !t.pin }, t.pin ? 'Removed from Focus' : 'Pinned to Focus'); } } }, ic('pin', 'sm')),
      h('button', { type: 'button', class: 'act', title: 'Snooze', 'aria-label': 'Snooze', on: { click: (ev) => { ev.stopPropagation(); D.snoozePop(ev.currentTarget, t); } } }, ic('clock', 'sm')),
      h('button', { type: 'button', class: 'act', title: 'Add a note', 'aria-label': 'Add a note', on: { click: (ev) => { ev.stopPropagation(); const to = { type: 'task', id: t.id, focus: 'pk-note' }; D.keepNote(to); ui.sel = to; D.render(); } } }, ic('note', 'sm')),
      h('button', { type: 'button', class: 'act', title: 'More', 'aria-label': 'More actions', on: { click: (ev) => { ev.stopPropagation(); D.taskMenu(ev.currentTarget, t); } } }, ic('more', 'sm')));
    const go = (ev) => { if (ms || (ev && (ev.shiftKey || ev.ctrlKey || ev.metaKey))) { if (ev) ev.preventDefault(); D.togglePick(t.id); } else D.open('task', t.id); };
    return h('div', { class: 'row' + (isSel('task', t.id) ? ' sel' : '') + (t.status !== 'open' ? ' done' : '') + (ms ? ' ms' : '') + (picked ? ' picked' : ''), 'data-id': t.id, 'data-type': 'task', draggable: o.drag ? 'true' : null },
      ms ? h('button', { type: 'button', class: 'rpick', role: 'checkbox', 'aria-checked': String(picked), 'aria-label': 'Select: ' + t.title, on: { click: (ev) => { ev.stopPropagation(); D.togglePick(t.id); } } }, ic('check')) : null,
      D.check(t),
      h('div', { class: 'row-b', role: 'button', tabindex: '0', 'aria-label': 'Open task: ' + t.title, on: { click: go, keydown: (ev) => { if (ev.key === 'Enter') go(ev); } } },
        h('div', { class: 'row-t' }, t.pin ? h('span', { class: 'pinm', title: 'Pinned to Focus' }, ic('pin', 'sm')) : null, ui.filt.q ? D.mark(t.title) : t.title), facts.length ? h('div', { class: 'row-m facts' }, facts) : null),
      h('div', { class: 'row-r' }, acts, P.rowF.due !== false ? D.stamp(t) : null, ms ? null : h('button', { type: 'button', class: 'act tmore', title: 'Actions', 'aria-label': 'Actions for: ' + t.title, on: { click: (ev) => { ev.stopPropagation(); D.taskMenu(ev.currentTarget, t); } } }, ic('more', 'sm'))));
  };
  D.eventRow = function (e) {
    const t0 = D.evTime(e), t1 = D.evEnd(e), meta = [];
    if (e.kind === 'deadline') meta.push(h('span', { class: 'tag soon', text: 'Deadline' }));
    if (e.where) meta.push(h('span', { class: 'it', text: e.where }));
    if (e.who) meta.push(h('span', { class: 'it' }, ic('user'), e.who));
    if (e.cal) meta.push(h('span', { class: 'it' }, ic('calendar'), e.cal));
    if (e.rsvp === 'needsAction') meta.push(h('span', { class: 'tag soon', text: 'Not answered' }));
    if (e.rsvp === 'declined') meta.push(h('span', { class: 'tag', text: 'Declined' }));
    if (ui.space === 'All' && e.area) meta.push(h('span', { class: 'it' }, h('i', { class: 'dot', style: '--c:' + D.spaceColor(e.area) }), e.area));
    const join = /^https:\/\//.test(e.link || '') ? h('a', { class: 'btn sm', href: e.link, target: '_blank', rel: 'noopener', on: { click: (ev) => ev.stopPropagation() } }, ic('video', 'sm'), 'Join') : null;
    return h('div', { class: 'row erow' + (isSel('event', e.id) ? ' sel' : ''), 'data-id': e.id, 'data-type': 'event' },
      h('div', { class: 'etime' }, e.all_day || !t0 ? 'All day' : t0, t1 ? h('small', { text: t1 }) : null),
      h('div', { class: 'row-b', role: 'button', tabindex: '0', 'aria-label': 'Open event: ' + e.title, on: { click: () => D.open('event', e.id), keydown: (ev) => { if (ev.key === 'Enter') D.open('event', e.id); } } }, h('div', { class: 'row-t' }, ui.filt.q ? D.mark(e.title) : e.title), meta.length ? h('div', { class: 'row-m' }, meta) : null),
      h('div', { class: 'row-r' }, join));
  };
  D.mailRow = function (r, o) {
    const t = r.task && S.taskById[r.task], meta = [];
    if (D.outstanding(r)) meta.push(h('span', { class: 'tag soon', text: r.action })); else if (clean(r.action) && t) meta.push(h('span', { class: 'tag ok', text: 'Handled' }));
    if (r.n > 1) meta.push(h('span', { class: 'it', text: r.n + ' messages' }));
    meta.push(...D.attChips(r));
    if (r.dir === 'out') meta.push(h('span', { class: 'it', text: 'Sent' })); else if (r.dir === 'both') meta.push(h('span', { class: 'it', text: 'Both ways' }));
    meta.push(h('span', { class: 'it' }, ic(r.box === 'slack' ? 'slack' : 'mail'), D.BOXL[r.box] || r.box || 'Mail'));
    if (t) meta.push(h('span', { class: 'it' }, ic('tasks'), t.status === 'open' ? 'Task open' : 'Task done'));
    return h('div', { class: 'row mrow' + (isSel('mail', r.id) ? ' sel' : ''), 'data-id': r.id, 'data-type': 'mail' },
      o && o.date && r.date !== D.TODAY ? h('div', { class: 'etime' }, D.shortD(r.date), h('small', { text: String(r.time || '').slice(0, 5) })) : h('div', { class: 'etime', text: String(r.time || '').slice(0, 5) }),
      h('div', { class: 'row-b', role: 'button', tabindex: '0', 'aria-label': 'Open mail: ' + r.subject, on: { click: () => D.open('mail', r.id), keydown: (ev) => { if (ev.key === 'Enter') D.open('mail', r.id); } } },
        h('div', { class: 'from' }, ui.filt.q ? D.mark(r.from) : r.from), h('div', { class: 'subj' }, ui.filt.q ? D.mark(r.subject) : r.subject), r.summary ? h('div', { class: 'sum', text: r.summary }) : null, h('div', { class: 'row-m' }, meta)),
      h('div', { class: 'row-r' }, h('div', { class: 'ra' }, r.priority === 'Critical' ? h('span', { class: 'tag late', text: 'Critical' }) : r.priority === 'High' ? h('span', { class: 'tag soon', text: 'High' }) : null,
        t ? h('button', { type: 'button', class: 'btn sm gh', title: 'Open the task for this mail', 'aria-label': 'Open task: ' + r.subject, on: { click: (ev) => { ev.stopPropagation(); D.open('task', t.id); } } }, ic('tasks', 'sm'), h('span', { text: 'Task' }))
          : D.outstanding(r) || r.priority === 'Critical' || r.priority === 'High' ? h('button', { type: 'button', class: 'btn sm', title: 'Create a task from this mail', 'aria-label': 'Create task: ' + r.subject, on: { click: (ev) => { ev.stopPropagation(); D.mailToTask(r); } } }, ic('plus', 'sm'), h('span', { text: 'Task' })) : null)));
  };
  /* one press, one task: a second one while the first is being saved is the same press */
  /* go gives something when it worked. A press after a failure starts again at once */
  const making = new Set(); D.once = (key, go) => { if (making.has(key)) return Promise.resolve(''); making.add(key); return Promise.resolve().then(go).then((x) => { if (x) setTimeout(() => making.delete(key), 1500); else making.delete(key); return x; }, (e) => { making.delete(key); throw e; }); };
  D.mailToTask = (r) => D.once('mail' + r.id, () => D.act.addTask({ title: clean(r.action) || r.subject, source: 'mine', area: S.spaces.some((x) => x.id === D.mailArea(r)) ? D.mailArea(r) : r.area || '', who: clean(String(r.from).replace(/\(.*?\)/g, '')), mail: [r.id], priority: r.priority === 'Critical' || r.priority === 'High' ? r.priority : 'Normal', next: '' }, 'Task created from this mail', () => D.act.unpatchMailRow(r, r, ['task'], '')).then((id) => { if (id) { D.act.patchMailRow(r, { task: id }); D.open('task', id); } return id; }));
  /* a deadline that is over closes by itself. Reopen keeps it: that is your word, and it stays */
  D.overWhy = (a) => { const t = a.task && S.taskById[a.task]; return t && t.status !== 'open' ? 'Its task is closed' : 'The day has passed'; };
  D.alertRow = function (a) {
    const sev = a.severity === 'Critical' || a.severity === 'High';
    return h('div', { class: 'row mrow' + (isSel('alert', a.id) ? ' sel' : ''), 'data-id': a.id, 'data-type': 'alert' },
      h('div', { class: 'etime' }, D.shortD(a.date), h('small', { text: a.time || '' })),
      h('div', { class: 'row-b', role: 'button', tabindex: '0', 'aria-label': 'Open alert: ' + a.title, on: { click: () => D.open('alert', a.id), keydown: (ev) => { if (ev.key === 'Enter') D.open('alert', a.id); } } },
        h('div', { class: 'row-t' }, ui.filt.q ? D.mark(a.title) : a.title), a.advice ? h('div', { class: 'sum', text: a.advice }) : null,
        h('div', { class: 'row-m' }, h('span', { class: 'tag' + (sev && !D.alertDone(a) ? ' late' : ''), text: D.cap(a.type || 'alert') }), a.status !== 'resolved' && D.alertDone(a) ? h('span', { class: 'it', text: D.overWhy(a) }) : null, a.due ? h('span', { class: 'it', text: 'Due ' + D.pretty(a.due) }) : null, a.area ? h('span', { class: 'it' }, h('i', { class: 'dot', style: '--c:' + D.spaceColor(a.area) }), a.area) : null)),
      h('div', { class: 'row-r' }, D.alertActs(a)));
  };
  /* the actions an alert needs, on the row itself, so nothing has to be opened first */
  D.alertActs = function (a) {
    const set = (patch, msg) => (ev) => { ev.stopPropagation(); D.act.patchAlert(a, patch, msg); }, b = (label, icon, fn, cls, title) => h('button', { type: 'button', class: 'btn sm' + (cls ? ' ' + cls : ''), title: title || null, 'aria-label': (title || label) + ': ' + a.title, on: { click: fn } }, ic(icon, 'sm'), h('span', { text: label }));
    if (D.alertDone(a)) return h('div', { class: 'ra' }, h('span', { class: 'tag ok', text: a.status === 'resolved' ? 'Resolved' : 'Over' }), b('Reopen', 'undo', set({ status: 'open', resolved_at: '' }, 'Alert reopened'), 'gh', 'Reopen'));
    return h('div', { class: 'ra' }, a.status === 'watching' ? b('Watching', 'eye', set({ status: 'open' }, 'Back to open alerts'), 'gh on', 'Stop watching') : b('Watch', 'eye', set({ status: 'watching' }, 'Now watching'), 'gh', 'Watch'),
      b('Resolve', 'check', set({ status: 'resolved', resolved_at: D.nowISO() }, 'Alert resolved'), 'pr', 'Resolve'));
  };

  /* ---------- menus ---------- */
  /* the first working day of next week, whatever day a week starts on */
  D.nextWeek = (n) => D.workNext(D.addDays(D.weekStart(D.TODAY), 7 * (n || 1)));
  D.snoozePop = function (anchor, t) {
    D.pop(anchor, (el) => {
      const T = D.TODAY, nw = D.nextWeek();
      el.append(h('h5', { text: 'Snooze until' }), D.mi('Tomorrow', () => D.act.snooze(t, D.addDays(T, 1)), { right: D.pretty(D.addDays(T, 1)) }), D.mi('In 3 days', () => D.act.snooze(t, D.addDays(T, 3)), { right: D.pretty(D.addDays(T, 3)) }), D.mi('Next week', () => D.act.snooze(t, nw), { right: D.pretty(nw) }),
        D.pickDate('Snooze until a date', '', (v) => D.act.snooze(t, v), { min: D.addDays(T, 1) }),
        D.snoozed(t) ? D.mi('Clear snooze', () => D.act.snooze(t, ''), { icon: 'x' }) : null);
    }, { right: true, noFocus: true });
  };
  /* dates are shown in words ("Wed 2 Dec") so they read the same on every device, whatever the browser's own date format */
  D.datePop = function (anchor, val, onSet, o) {
    D.pop(anchor, (el) => {
      const T = D.TODAY, opts = [['Today', T], ['Tomorrow', D.addDays(T, 1)], ['Next week', D.nextWeek()]];
      el.append(h('h5', { text: (o && o.title) || 'Set the date' }), opts.map(([l, d]) => D.mi(l, () => onSet(d), { right: D.pretty(d), checked: val === d })),
        D.pickDate('Pick a date', val, onSet),
        val && !(o && o.required) ? D.mi('Clear the date', () => onSet(''), { icon: 'x' }) : null);
    }, { noFocus: true });
  };
  const dateLabel = (val, none, short) => (val ? [D.pretty(val) + (val.slice(0, 4) !== D.TODAY.slice(0, 4) ? ' ' + val.slice(0, 4) : ''), h('small', { text: short ? D.relS(val) : D.rel(val), title: D.rel(val) })] : h('span', { style: 'color:var(--ink-4)', text: none || 'Not set' }));
  D.dateBtn = (val, onSet, aria, o) => h('button', { type: 'button', class: 'in datebtn' + (o && o.boxed ? '' : ' bare'), 'aria-label': aria + ': ' + (val ? D.longD(val) : 'not set'), on: { click: (ev) => D.datePop(ev.currentTarget, val, onSet, o) } }, dateLabel(val, o && o.none, !(o && o.boxed)), ic('calendar', 'sm'));
  D.dateField = function (id, val, o) {
    const hid = h('input', { type: 'hidden', id, value: val || '' }), wrap = h('span', { class: 'datefield' }, hid);
    const draw = () => { const old = wrap.querySelector('button'); const b = D.dateBtn(hid.value, (v) => { hid.value = v; hid.dispatchEvent(new Event('input', { bubbles: true })); draw(); const nb = wrap.querySelector('button'); if (nb) nb.focus(); }, (o && o.aria) || 'Date', Object.assign({ boxed: true }, o)); if (old) old.replaceWith(b); else wrap.append(b); };
    draw(); return wrap;
  };
  D.dupTask = (t) => D.act.addTask({ title: t.title, due: t.due, opens: t.opens, priority: t.priority, area: t.area, kind: t.kind, who: t.who, next: t.next, cat: t.cat, link: t.link, subs: t.subs.map((x) => ({ t: x.t, d: false })) }, 'Copy made');
  D.taskMenu = function (anchor, t) {
    D.pop(anchor, (el) => {
      el.append(t.status === 'open' ? D.mi('Mark complete', () => D.act.done(t), { icon: 'check' }) : D.mi('Reopen', () => D.act.reopen(t), { icon: 'undo' }),
        t.status === 'open' ? D.mi('Snooze', () => setTimeout(() => D.snoozePop(anchor, t), 0), { icon: 'clock' }) : null,
        D.mi(t.pin ? 'Remove from Focus' : 'Pin to Focus', () => D.act.patchTask(t, { pin: !t.pin }, t.pin ? 'Removed from Focus' : 'Pinned to Focus'), { icon: 'pin' }),
        t.kind === 'waiting' ? D.mi('Back to my list', () => D.act.patchTask(t, { kind: 'action' }, 'Moved to your list'), { icon: 'tasks' }) : D.mi('Waiting on someone', () => D.act.patchTask(t, { kind: 'waiting' }, 'Marked as waiting'), { icon: 'wait' }),
        D.mi('Make a copy', () => D.dupTask(t), { icon: 'copy' }),
        h('div', { class: 'sep' }), h('h5', { text: 'Priority' }), D.PRI.map((p) => D.mi(p, () => D.act.patchTask(t, { priority: p }, 'Priority: ' + p), { checked: t.priority === p })),
        h('div', { class: 'sep' }), h('h5', { text: 'Place in the matrix' }), D.mi('Automatic', () => D.act.patchTask(t, { quad: '' }, 'Back to automatic placement'), { checked: !t.quad }), D.QUADS.map((q) => D.mi(q[1], () => D.act.patchTask(t, { quad: q[0] }, 'Moved to ' + q[1]), { checked: t.quad === q[0] })),
        h('div', { class: 'sep' }), D.mi('Delete', () => D.askDelete(t), { icon: 'trash', danger: true }));
    }, { right: true, noFocus: true });
  };
  D.askDelete = (t) => { const go = () => { if (ui.sel && ui.sel.id === t.id) ui.sel = null; D.act.delTask(t); }; if (P.confirmDel === false) go(); else D.ask('Delete this task?', '"' + t.title + '" will be removed, and no refresh or import brings it back. You can undo straight after.', 'Delete', go, true); };

  /* ---------- detail pane ---------- */
  const prop = (label, node) => [h('dt', { text: label }), h('dd', null, node)];
  const dateIn = (val, onSet, aria, o) => D.dateBtn(val, onSet, aria, o);
  const textIn = (val, onSet, aria, ph, id) => h('input', { type: 'text', class: 'in bare', value: val || '', id, placeholder: ph || '', 'aria-label': aria, on: { change: (ev) => { const v = clean(ev.target.value); if (v !== (val || '')) onSet(v); }, keydown: (ev) => { if (ev.key === 'Enter') ev.target.blur(); } } });
  /* the rows on screen, in order, so an open item can step to the one before or after it */
  D.listIds = (type) => { const out = []; for (const el of D.$$('#pane [data-id][data-type="' + type + '"]')) { const id = el.getAttribute('data-id'); if (!out.includes(id)) out.push(id); } return out; };
  D.stepSel = (dir) => { const s = ui.sel; if (!s) return false; const ids = D.listIds(s.type), i = ids.indexOf(s.id), n = ids[i + dir]; if (i < 0 || !n) return false; D.keepNote(); ui.sel = { type: s.type, id: n }; D.render(); return true; };
  const pkNav = () => { const s = ui.sel, ids = s ? D.listIds(s.type) : [], i = s ? ids.indexOf(s.id) : -1; if (i < 0 || ids.length < 2) return null;
    return h('div', { class: 'pk-nav' }, h('button', { type: 'button', class: 'btn gh ico', title: 'Previous (K)', 'aria-label': 'Previous item', disabled: i === 0 ? '' : null, on: { click: () => D.stepSel(-1) } }, ic('up')), h('span', { class: 'num', text: (i + 1) + ' of ' + ids.length }), h('button', { type: 'button', class: 'btn gh ico', title: 'Next (J)', 'aria-label': 'Next item', disabled: i === ids.length - 1 ? '' : null, on: { click: () => D.stepSel(1) } }, ic('down'))); };
  const pkHead = (...nodes) => h('div', { class: 'pk-h' }, nodes, h('span', { class: 'sp' }), pkNav(), h('button', { type: 'button', class: 'btn gh ico', title: 'Close (Esc)', 'aria-label': 'Close details', on: { click: D.closePeek } }, ic('x')));
  const logList = (log) => { const rows = arr(log).slice().reverse(); return rows.length ? h('div', { class: 'log' }, rows.map((l) => h('div', { class: 'log-i' + (l.by === 'me' ? ' me' : '') }, h('div', null, h('span', { text: l.t }), h('small', { text: (l.by === 'me' ? 'You' : l.by === 'claude' ? 'Claude' : D.cap(l.by || '')) + ', ' + (D.isYMD(l.d) ? D.pretty(l.d) : D.pretty(D.dayOf(l.d)) + ' ' + D.hmOf(l.d)) }))))) : h('p', { text: 'No notes yet.', style: 'color:var(--ink-4);font-size:var(--fs-sm)' }); };
  const autoGrow = (ta) => { ta.style.height = 'auto'; ta.style.height = ta.scrollHeight + 'px'; };

  function subsSec(t) {
    /* the list as it is at the moment of the click: inside Claude a change comes back a moment later than it was made, and a second click must not undo the first */
    const subs = t.subs, set = (fn) => { const now = D.act.listNow(t, 'subs').map((y) => ({ t: y.t, d: !!y.d })), next = fn(now); return next ? D.act.patchTask(t, { subs: next }, '', true) : Promise.resolve(false); }, at = (now, x, i) => (now[i] && now[i].t === x.t ? i : now.findIndex((y) => y.t === x.t)), dn = subs.filter((x) => x.d).length;
    /* Undo puts that one step back where it was, and leaves alone what was ticked since */
    const drop = (x, i) => { let k = -1, was = null; return set((now) => { k = at(now, x, i); was = now[k]; return k < 0 ? null : now.filter((y, j) => j !== k); }).then((ok) => { if (ok) D.toast('Step removed', () => set((now) => now.slice(0, k).concat([was], now.slice(k)))); }); };
    const add = h('input', { type: 'text', class: 'in', id: 'pk-sub', placeholder: 'Add a step, then press Enter', 'aria-label': 'Add a step to the checklist', maxlength: '140', autocomplete: 'off', on: { keydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); const v = clean(e.target.value); if (v) { e.target.value = ''; D.guideDone && D.guideDone('subs'); set((now) => now.concat([{ t: v, d: false }])); } } } } });
    return h('div', { class: 'pk-sec' }, h('h4', null, 'Checklist', subs.length ? h('span', { class: 'num', text: dn + ' of ' + subs.length + ' done' }) : null),
      subs.length ? h('div', { class: 'prog sm', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': String(subs.length), 'aria-valuenow': String(dn), 'aria-label': 'Checklist progress' }, h('i', { style: 'width:' + Math.round((dn / subs.length) * 100) + '%' })) : null,
      h('div', { class: 'subs' }, subs.map((x, i) => h('div', { class: 'stp' + (x.d ? ' done' : '') },
        h('button', { type: 'button', class: 'sbx', role: 'checkbox', 'aria-checked': String(!!x.d), 'aria-label': (x.d ? 'Untick: ' : 'Tick: ') + x.t, on: { click: () => set((now) => { const k = at(now, x, i); return k < 0 ? null : now.map((y, j) => (j === k ? { t: y.t, d: !y.d } : y)); }) } }, ic('check')),
        h('input', { type: 'text', class: 'in bare', id: 'pk-sub-' + i, value: x.t, 'aria-label': 'Step ' + (i + 1), maxlength: '140', on: { change: (e) => { const v = clean(e.target.value); if (!v) drop(x, i); else if (v !== x.t) set((now) => { const k = at(now, x, i); return k < 0 ? null : now.map((y, j) => (j === k ? { t: v, d: y.d } : y)); }); }, keydown: (e) => { if (e.key === 'Enter') e.target.blur(); } } }),
        h('button', { type: 'button', class: 'act', title: 'Remove this step', 'aria-label': 'Remove step ' + (i + 1), on: { click: () => drop(x, i) } }, ic('x', 'sm'))))), add);
  }
  function peekTask(t) {
    const set = (patch, msg) => D.act.patchTask(t, patch, msg);
    const title = h('textarea', { class: 'pk-title', rows: '1', id: 'pk-title', 'data-keep': '1', 'aria-label': 'Task title', on: { input: (ev) => autoGrow(ev.target), keydown: (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); ev.target.blur(); } }, change: (ev) => { const v = clean(ev.target.value); if (v && v !== t.title) set({ title: v }, 'Title saved'); else ev.target.value = t.title; } } }); title.value = t.title;
    const mails = S.mailRows.filter((r) => r.task === t.id || t.mail.includes(r.id)).slice(0, 12);
    const ev = t.event && S.eventById[t.event];
    const note = h('textarea', { class: 'in', id: 'pk-note', rows: '2', placeholder: S.mode === 'claude' ? 'Add a note. Claude reads it at the next refresh.' : 'Add a note. It is yours and is always kept.', 'aria-label': 'Add a note', on: { keydown: (e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); const v = e.target.value; e.target.value = ''; D.act.note(t, v); } } } });
    const src = D.srcOf(t), okLink = /^https?:\/\//i.test(t.link || '');
    return [pkHead(
      t.status === 'open' ? D.btn('Mark complete', () => D.act.done(t), { cls: 'pr', icon: 'check' }) : D.btn('Reopen', () => D.act.reopen(t), { icon: 'undo' }),
      t.status === 'open' ? h('button', { type: 'button', class: 'btn', 'aria-label': D.snoozed(t) ? 'Snoozed until ' + D.shortD(t.snooze) : 'Snooze', on: { click: (e) => D.snoozePop(e.currentTarget, t) } }, ic('clock', 'sm'), h('span', { class: 'lbl', text: D.snoozed(t) ? 'Until ' + D.shortD(t.snooze) : 'Snooze' })) : null,
      h('button', { type: 'button', class: 'btn gh ico' + (t.pin ? ' on' : ''), title: t.pin ? 'Remove from Focus' : 'Pin to Focus', 'aria-label': t.pin ? 'Remove from Focus' : 'Pin to Focus', 'aria-pressed': String(!!t.pin), on: { click: () => set({ pin: !t.pin }, t.pin ? 'Removed from Focus' : 'Pinned to Focus') } }, ic('pin')),
      h('button', { type: 'button', class: 'btn gh ico', title: 'More actions', 'aria-label': 'More actions', on: { click: (e) => D.taskMenu(e.currentTarget, t) } }, ic('more'))),
    h('div', { class: 'pk-b two' },
      h('div', { class: 'pk-top' }, h('div', { class: 'pk-kind' }, t.kind === 'waiting' ? 'Waiting on someone' : t.kind === 'reply' ? 'Reply owed' : 'Task', t.status !== 'open' ? h('span', { class: 'tag ok', text: t.status === 'done' ? 'Done' : 'Removed' }) : D.late(t) ? h('span', { class: 'tag late', text: plural(D.diff(t.due, D.TODAY), 'day') + ' late' }) : D.notYet(t) ? h('span', { class: 'tag acc', text: 'Not open yet' }) : D.snoozed(t) ? h('span', { class: 'tag', text: 'Snoozed' }) : null), title,
        t.hint ? h('div', { class: 'note-c hint', style: 'margin-top:12px' }, h('small', { text: 'Claude noticed' }), t.hint) : null),
      h('aside', { class: 'pk-side', 'aria-label': 'Details' }, h('dl', { class: 'props' },
        prop('Due', dateIn(t.due, (v) => set({ due: v }, v ? 'Due ' + D.pretty(v) : 'Due date cleared'), 'Due date')),
        prop('Start', dateIn(t.opens, (v) => set({ opens: v }, v ? 'Starts ' + D.pretty(v) : 'Start date cleared'), 'Start date', { none: t.opened ? D.pretty(t.opened) : 'Not set', title: 'Start date' })),
        prop('Priority', D.select(D.PRI, t.priority, (v) => set({ priority: v }, 'Priority: ' + v), { bare: true, aria: 'Priority' })),
        prop('Category', D.select([['', 'None']].concat(S.catNames.map((c) => [c, c])), t.cat, (v) => set({ cat: v }, v ? 'Category: ' + v : 'Category cleared'), { bare: true, aria: 'Category' })),
        S.spaces.length ? prop('Space', D.select(S.spaces.map((s) => s.id), t.area, (v) => set({ area: v }, 'Moved to ' + v), { bare: true, aria: 'Space' })) : null,
        prop('Type', D.select([['action', 'To do'], ['reply', 'Reply owed'], ['waiting', 'Waiting on someone']], D.kindOf(t), (v) => set({ kind: v }, v === 'waiting' ? 'Marked as waiting' : 'Type saved'), { bare: true, aria: 'Type' })),
        prop(t.kind === 'waiting' ? 'Waiting on' : 'Person', textIn(t.who, (v) => set({ who: v }, 'Saved'), 'Person', 'Add a person', 'pk-who')),
        prop('Link', h('div', { class: 'linkf' }, textIn(t.link, (v) => { if (v && !/^https?:\/\//i.test(v)) { D.toast('A link starts with https://', null, true); D.render(); return; } set({ link: v }, v ? 'Link saved' : 'Link removed'); }, 'Link', 'https://', 'pk-link'), okLink ? h('a', { class: 'btn gh ico', href: t.link, target: '_blank', rel: 'noopener noreferrer', title: 'Open the link', 'aria-label': 'Open the link' }, ic('out', 'sm')) : null)),
        t.period ? prop('Period', h('div', { class: 'val num', text: t.period })) : null,
        t.deadline && t.deadline !== t.due ? prop('Deadline', h('div', { class: 'val num', text: D.fullD(t.deadline) })) : null,
        prop('Source', h('div', { class: 'val' }, D.SRCL[src] || src, t.series ? h('span', { class: 'tag', text: 'Routine' }) : null)),
        t.opened ? prop('Added', h('div', { class: 'val num', text: D.fullD(t.opened) })) : null,
        t.status !== 'open' ? prop('Closed', h('div', { class: 'val', text: D.fullD(t.closed) + (t.closed_by ? ' by ' + ({ me: 'you', claude: 'Claude', sheet: 'the returns sheet' }[t.closed_by] || t.closed_by) : '') })) : null),
        h('p', { class: 'pk-id', text: 'Reference ' + t.id })),
      h('div', { class: 'pk-main' },
        h('div', { class: 'pk-sec pk-next' }, h('h4', { text: 'Next step' }), textIn(t.next, (v) => set({ next: v }, 'Saved'), 'Next step', 'What happens next?', 'pk-next')),
        subsSec(t),
        ev ? h('div', { class: 'pk-sec' }, h('h4', { text: 'On the calendar' }), h('button', { type: 'button', class: 'mref', on: { click: () => D.open('event', ev.id) } }, h('div', { class: 'a' }, h('b', { text: ev.title }), ev.status === 'cancelled' ? h('span', { class: 'tag', text: 'Cancelled' }) : null, h('span', { class: 'num', text: D.pretty(ev.date) + (D.evTime(ev) ? ' ' + D.evTime(ev) : '') })))) : null,
        mails.length ? h('div', { class: 'pk-sec' }, h('h4', null, 'Linked mail', h('span', { class: 'num', text: mails.length })), mails.map((r) => h('button', { type: 'button', class: 'mref', on: { click: () => D.open('mail', r.id) } }, h('div', { class: 'a' }, h('b', { text: r.from }), h('span', { class: 'num', text: D.shortD(r.date) + ' ' + String(r.time || '').slice(0, 5) })), h('div', { class: 's', text: r.summary || r.subject })))) : null,
        D.fromFile('task', t.id),
        h('div', { class: 'pk-sec' }, h('h4', { text: 'Notes and history' }), h('div', { style: 'display:grid;gap:8px;margin-bottom:14px' }, note, h('div', { style: 'display:flex;gap:8px;align-items:center' }, D.btn('Add note', () => { const v = note.value; note.value = ''; D.act.note(t, v); }, { cls: 'sm' }), h('span', { style: 'color:var(--ink-4);font-size:var(--fs-xs)', text: 'Ctrl + Enter' }))), logList(t.log))))];
  }
  function peekEvent(e) {
    const set = (patch, msg) => D.act.patchEvent(e, patch, msg), mineEv = e.source === 'mine';
    const title = h('textarea', { class: 'pk-title', rows: '1', id: 'pk-title', 'data-keep': '1', 'aria-label': 'Event title', on: { input: (ev) => autoGrow(ev.target), keydown: (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); ev.target.blur(); } }, change: (ev) => { const v = clean(ev.target.value); if (v && v !== e.title) set({ title: v }, 'Title saved'); else ev.target.value = e.title; } } }); title.value = e.title;
    const t = e.task && S.taskById[e.task];
    return [pkHead(/^https:\/\//.test(e.link || '') ? h('a', { class: 'btn pr', href: e.link, target: '_blank', rel: 'noopener' }, ic('video', 'sm'), 'Join') : null,
      /^https:\/\//.test(e.gcal_link || '') ? h('a', { class: 'btn', href: e.gcal_link, target: '_blank', rel: 'noopener' }, ic('out', 'sm'), 'Open in calendar') : null,
      mineEv ? D.btn('Delete', () => { ui.sel = null; D.act.delEvent(e); }, { cls: 'gh dg', icon: 'trash' }) : null),
    h('div', { class: 'pk-b' },
      h('div', null, h('div', { class: 'pk-kind' }, e.kind === 'deadline' ? 'Deadline' : 'Event', e.status === 'cancelled' ? h('span', { class: 'tag', text: 'Cancelled' }) : null, e.merged ? h('span', { class: 'tag', text: 'Same as a task' }) : null), title),
      h('dl', { class: 'props' },
        prop('Date', mineEv ? dateIn(e.date, (v) => v && set(Object.assign({ date: v }, e.all_day ? { start: v } : { start: v + String(e.start).slice(10), end: e.end ? v + String(e.end).slice(10) : '' }), 'Moved to ' + D.pretty(v)), 'Date', { required: true }) : h('div', { class: 'val num', text: D.longD(e.date) + ' ' + e.date.slice(0, 4) })),
        prop('Time', h('div', { class: 'val num', text: e.all_day || !D.evTime(e) ? 'All day' : D.evTime(e) + (D.evEnd(e) ? ' to ' + D.evEnd(e) : '') })),
        e.where ? prop('Where', h('div', { class: 'val', text: e.where })) : null, e.who ? prop('With', h('div', { class: 'val', text: e.who })) : null, e.cal ? prop('Calendar', h('div', { class: 'val', text: e.cal })) : null,
        S.spaces.length ? prop('Space', D.select(S.spaces.map((s) => s.id), e.area, (v) => set({ area: v }, 'Moved to ' + v), { bare: true, aria: 'Space' })) : null,
        prop('Priority', D.select(D.PRI, e.priority, (v) => set({ priority: v }, 'Priority: ' + v), { bare: true, aria: 'Priority' })),
        e.rsvp ? prop('Reply', h('div', { class: 'val', text: { accepted: 'Accepted', declined: 'Declined', tentative: 'Maybe', needsAction: 'Not answered yet' }[e.rsvp] || e.rsvp })) : null),
      h('div', { class: 'pk-sec' }, h('h4', { text: 'Note' }), h('textarea', { class: 'in', id: 'pk-enote', rows: '3', placeholder: 'Your note for this event. Saved here only, not sent to the calendar.', 'aria-label': 'Event note', on: { change: (ev) => { const v = clean(ev.target.value); if (v !== (e.note || '')) set({ note: v }, 'Note saved'); } } }, e.note || '')),
      t ? h('div', { class: 'pk-sec' }, h('h4', { text: 'Linked task' }), h('button', { type: 'button', class: 'mref', on: { click: () => D.open('task', t.id) } }, h('div', { class: 'a' }, h('b', { text: t.title }), h('span', { text: t.status === 'open' ? 'Open' : 'Done' })))) : null,
      D.fromFile('event', e.id),
      e.log.length ? h('div', { class: 'pk-sec' }, h('h4', { text: 'History' }), logList(e.log)) : null)];
  }
  function peekMail(r) {
    const t = r.task && S.taskById[r.task];
    const mk = () => D.mailToTask(r);
    return [pkHead(t ? D.btn('Open task', () => D.open('task', t.id), { cls: 'pr', icon: 'tasks' }) : D.btn('Create task', mk, { cls: 'pr', icon: 'plus' }), D.btn('Ask Claude', () => D.tellDialog('About the mail "' + r.subject + '" from ' + r.from + ' (' + D.shortD(r.date) + '): '), { icon: 'chat' })),
    h('div', { class: 'pk-b' },
      h('div', null, h('div', { class: 'pk-kind' }, D.BOXL[r.box] || 'Mail', h('span', { class: 'num', style: 'color:var(--ink-4)', text: D.pretty(r.date) + ' ' + (r.time || '') })), h('div', { class: 'pk-title', style: 'padding:0;margin:6px 0 0', text: r.subject || '(no subject)' })),
      h('dl', { class: 'props' }, prop(r.dir === 'out' ? 'Sent' : 'From', h('div', { class: 'val', text: r.from })), r.n > 1 ? prop('Thread', h('div', { class: 'val', text: r.n + ' messages' + (r.dir === 'both' ? ', both ways' : '') })) : null,
        prop('Priority', h('div', { class: 'val', text: r.priority })),
        r.area ? prop('Space', h('div', { class: 'val', text: r.area })) : null, r.bin ? prop('Bin', h('div', { class: 'val', text: r.bin })) : null),
      r.summary ? h('div', { class: 'note-c' }, h('small', { text: 'Summary' }), r.summary) : null,
      clean(r.action) ? h('div', { class: 'note-c hint' }, h('small', { text: D.outstanding(r) ? 'Needs action' : 'Action, handled' }), r.action) : null,
      D.attSection(r),
      r.info ? h('p', { style: 'color:var(--ink-3);font-size:var(--fs-sm)', text: r.info }) : null,
      t && !D.attOf(r).some((a) => a.tasks.includes(t.id)) ? h('div', { class: 'pk-sec' }, h('h4', { text: 'Linked task' }), h('button', { type: 'button', class: 'mref', on: { click: () => D.open('task', t.id) } }, h('div', { class: 'a' }, h('b', { text: t.title }), h('span', { text: t.status === 'open' ? (t.due ? 'Due ' + D.pretty(t.due) : 'Open') : 'Done' })))) : null,
      h('p', { style: 'color:var(--ink-4);font-size:var(--fs-xs)', text: D.APP + ' keeps a summary only. Open your mailbox to read or answer the message.' }))];
  }
  function peekAlert(a) {
    const set = (p, msg) => D.act.patchAlert(a, p, msg), t = a.task && S.taskById[a.task];
    return [pkHead(!D.alertDone(a) ? D.btn('Resolve', () => set({ status: 'resolved', resolved_at: D.nowISO() }, 'Alert resolved'), { cls: 'pr', icon: 'check' }) : D.btn('Reopen', () => set({ status: 'open', resolved_at: '' }, 'Alert reopened'), { icon: 'undo' }),
      a.status !== 'watching' && !D.alertDone(a) ? D.btn('Watch', () => set({ status: 'watching' }, 'Now watching'), { icon: 'eye' }) : null),
    h('div', { class: 'pk-b' },
      h('div', null, h('div', { class: 'pk-kind' }, D.cap(a.type || 'Alert') + ' alert', h('span', { class: 'num', style: 'color:var(--ink-4)', text: D.pretty(a.date) + ' ' + (a.time || '') })), h('div', { class: 'pk-title', style: 'padding:0;margin:6px 0 0', text: a.title })),
      a.advice ? h('div', { class: 'note-c hint' }, h('small', { text: 'What to do' }), a.advice) : null,
      h('dl', { class: 'props' }, prop('Severity', h('div', { class: 'val', text: a.severity || 'Normal' })), prop('Status', h('div', { class: 'val', text: a.status !== 'resolved' && D.alertDone(a) ? 'Over. ' + D.overWhy(a) + '.' : D.cap(a.status || 'open') })), a.due ? prop('Due', h('div', { class: 'val num', text: D.fullD(a.due) })) : null,
        prop('Space', D.select([['', 'Not set']].concat(S.spaces.map((s) => [s.id, s.id])), a.area || '', (v) => set({ area: v }, v ? 'Moved to ' + v : 'Space cleared'), { bare: true, aria: 'Space' })), a.box ? prop('Found in', h('div', { class: 'val', text: D.BOXL[a.box] || a.box })) : null),
      t ? h('div', { class: 'pk-sec' }, h('h4', { text: 'Linked task' }), h('button', { type: 'button', class: 'mref', on: { click: () => D.open('task', t.id) } }, h('div', { class: 'a' }, h('b', { text: t.title }), h('span', { text: t.status === 'open' ? 'Open' : 'Done' })))) : null)];
  }
  /* how an open item is shown: centre window, side sheet, docked panel, or under its own row. Phones always use the full screen. */
  D.OPENS = [['center', 'Centre window', 'Opens over the page. Nothing behind it moves.'], ['sheet', 'Side sheet', 'Slides in over the right edge.'], ['inline', 'Under the row', 'Unfolds in place, inside the list.'], ['dock', 'Docked panel', 'Sits beside the list and narrows it.']];
  D.buildPeek = function () {
    const el = D.$('#peek'), sc = D.$('#pscrim'), root = document.documentElement, s = ui.sel;
    const x = !s ? null : s.type === 'task' ? S.taskById[s.id] : s.type === 'event' ? S.eventById[s.id] : s.type === 'mail' ? S.mailById[s.id] : s.type === 'alert' ? S.alerts.find((a) => a.id === s.id) : null;
    if (!x) { if (s && S.ready) ui.sel = null; el.hidden = true; el.textContent = ''; el.dataset.id = ''; if (sc) sc.hidden = true; root.removeAttribute('data-peek'); return; }
    let mode = window.innerWidth <= 760 ? 'full' : D.OPENS.some((o) => o[0] === P.open) ? P.open : 'center';
    if (mode === 'dock') { if (ui.panel) mode = 'center'; /* the settings panel has that place */ else if (window.innerWidth <= 1100) mode = 'sheet'; /* no room for a second column */ }
    if (mode === 'inline') { const row = document.querySelector('#pane .row.sel[data-type="' + s.type + '"]'); if (row) row.after(el); else mode = 'center'; }
    root.setAttribute('data-peek', mode); if (sc) sc.hidden = !(mode === 'center' || mode === 'sheet');
    const fresh = el.dataset.id !== s.type + s.id, top = fresh ? 0 : el.scrollTop;
    const typed = fresh ? null : keepTyped(el); el.hidden = false; el.textContent = ''; el.dataset.id = s.type + s.id; el.setAttribute('aria-label', 'Details'); el.setAttribute('role', mode === 'dock' || mode === 'inline' ? 'region' : 'dialog'); el.tabIndex = -1;
    D.put(el, s.type === 'task' ? peekTask(x) : s.type === 'event' ? peekEvent(x) : s.type === 'mail' ? peekMail(x) : peekAlert(x));
    { const hd = el.querySelector('.pk-h'), L = hd ? Array.from(hd.querySelectorAll(':scope > .btn:not(.ico)')) : []; /* large text on a small phone: a button shows its sign alone before the X leaves the screen */
      while (L.length && hd.scrollWidth > hd.clientWidth) { const b = L.pop(), t = b.textContent; b.classList.add('tight'); if (t) { b.title = t; b.setAttribute('aria-label', t); } } }
    if (typed) typed(); el.querySelectorAll('textarea.pk-title').forEach(autoGrow); if (!fresh) el.scrollTop = top; /* the boxes get their height first, or the place would be counted in a shorter window */
    if (s.focus) { const f = document.getElementById(s.focus); delete s.focus; if (f) setTimeout(() => f.focus(), 0); }
    else if (fresh && mode !== 'dock') { try { el.focus({ preventScroll: true }); } catch (e) { /* older browsers */ } if (mode === 'inline') el.scrollIntoView({ block: 'nearest' }); }
    if (fresh && D.guideDone) D.guideDone('open'); return fresh;
  };

  /* ---------- navigation ---------- */
  D.NAV = [['today', 'Today', 'today'], ['tasks', 'Tasks', 'tasks'], ['events', 'Events', 'calendar'], ['mail', 'Mail', 'mail'], ['alerts', 'Alerts', 'alert'], ['routines', 'Routines', 'routine'], ['insights', 'Insights', 'chart']];
  D.navOrder = () => { const ord = arr(S.ws.nav && S.ws.nav.order), pos = (n) => { const i = ord.indexOf(n[0]); return i < 0 ? 100 + D.NAV.indexOf(n) : i; }; return D.NAV.slice().sort((a, b) => pos(a) - pos(b)); };
  D.navItems = () => D.navOrder().filter((n) => !arr(S.ws.nav && S.ws.nav.hidden).includes(n[0]));
  D.go = function (tab, o) {
    if (ui.tab !== tab) { ui.kb = -1; ui.multi = null; if (!(o && o.keepSel)) { D.keepNote(); ui.sel = null; } if (!(o && o.keepView)) ui.filt.q = ''; }
    ui.tab = tab; ui.drawer = false; if (!(o && o.keepView)) { if (ui.view) ui.filt = D.blankFilt(); ui.view = ''; leaveView(); }
    D.savePrefs({ tab });
    try { if (location.hash.slice(1) !== tab) history.replaceState(null, '', '#' + tab); } catch (e) { /* sandboxed */ }
    D.render(); const p = D.$('#pane'); if (p && !(o && o.keepScroll)) p.scrollTop = 0;
  };
  D.setSpace = (s) => { ui.space = s; ui.viewFrom = null; ui.tcat = []; if (ui.view) ui.view = ''; D.savePrefs({ space: s }); D.render(); };
  /* a saved view may look at one space; leaving the view goes back to the space you were in */
  const leaveView = () => { if (ui.viewFrom != null) { ui.space = ui.viewFrom; ui.viewFrom = null; } };
  D.applyView = function (v) {
    leaveView(); if (v.space && v.space !== ui.space && S.spaces.some((x) => x.id === v.space)) { ui.viewFrom = ui.space; ui.space = v.space; }
    ui.filt = Object.assign(D.blankFilt(), JSON.parse(JSON.stringify(v.filt || {}))); const sub = D.viewSub(v); if (sub === 'waiting') ui.filt.kind = [];
    D.savePrefs({ group: v.group || 'due', sort: v.sort || 'smart', layout: v.layout || 'list' }); P.sub.tasks = sub; ui.view = v.id; D.go('tasks', { keepView: true });
  };
  /* ---------- the runs of Claude ----------
     meta/refresh holds the last run on top, and one entry for each kind of run in "runs" (cloud, computer). An entry is the truth, except when the
     fields on top are newer: a run that follows an older procedure writes only those */
  const msOf = (v) => { const t = Date.parse(v || ''); return isFinite(t) ? t : 0; }, lastOf = (r) => Math.max(msOf(r.at), msOf(r.finished_at), msOf(r.started_at));
  D.runOf = (scope) => {
    const rf = S.refresh || {}, r = (rf.runs || {})[scope], top = (rf.scope || 'cloud') === scope && rf.status ? rf : null; if (!r || !r.status) return top;
    return top && top.status !== 'requested' && lastOf(top) > Math.max(lastOf(r), msOf(r.requested_at)) ? top : r;
  };
  /* one line for each run: asked, run, lost (never started), quiet (no news for a long time), failed, or soon (waits for its minute).
     A run that stopped without saying so must not look like it is still going */
  D.runs = () => {
    const now = Date.now(), out = [], took = (S.app && S.app.took) || {}, w = D.workSoon && D.workSoon();
    for (const scope of ['cloud', 'computer']) {
      const r = D.runOf(scope); if (!r) continue;
      if (r.status === 'failed') { const t = msOf(r.finished_at) || msOf(r.at) || msOf(r.started_at); if (t && now - t < 2 * 864e5) out.push({ scope, k: 'failed', t0: t, note: clean(r.note) }); continue; }
      if (r.status !== 'running' && r.status !== 'requested') continue;
      const t0 = msOf(r.started_at) || msOf(r.requested_at), age = now - t0; if (!t0 || age > 3 * 36e5) continue;
      if (r.status === 'requested') { out.push({ scope, k: age < 5 * 6e4 ? 'asked' : 'lost', t0, sure: D.fired === r.requested_at }); continue; }
      const seen = msOf(r.at); if (seen && now - seen > 45 * 6e4) { out.push({ scope, k: 'quiet', t0, seen }); continue; }
      const p = Math.max(0, Math.min(99, Number(r.pct) || 0)), e = Math.max(0, age / 6e4), usual = Number(took[scope]) || 0;
      /* the share of the work Claude reported gives one estimate, the time of the last run another. With both, the middle of the two */
      const byWork = p >= 20 && seen > t0 ? (seen - t0) / 6e4 / p * 100 : 0, all = byWork && usual ? (byWork + usual) / 2 : byWork || usual;
      out.push({ scope, k: 'run', t0, text: r.progress || 'Reading your accounts', pct: Math.round(Math.max(p, all ? Math.min(95, p + 20, e / all * 95) : 0, 2)), left: all ? all - e : null });
    }
    if (w) { const i = out.findIndex((x) => x.scope === 'computer'); if (i >= 0) out.splice(i, 1); out.push({ scope: 'computer', k: 'soon', at: Date.parse(w.at) }); }
    else { const m = D.workMissed ? D.workMissed() : 0; if (m && now - m < 12 * 36e5) { const i = out.findIndex((x) => x.scope === 'computer'); if (i >= 0) out.splice(i, 1); out.push({ scope: 'computer', k: 'missed', t0: m }); } }
    return out;
  };
  const busyRun = (r) => r.k === 'asked' || r.k === 'run';
  /* Claude said that it started the run, but nothing was heard yet. For half an hour a second start would most likely run beside it */
  const onWay = (r) => r.k === 'lost' && r.sure && Date.now() - r.t0 < 30 * 6e4;
  /* a tracker with a procedure of its own writes the fields on top and nothing else */
  D.running = () => { if (!D.ownProcedure()) return D.runs().some(busyRun); const rf = S.refresh, t = rf && Date.parse(rf.started_at || rf.requested_at || ''); return !!rf && (rf.status === 'running' || rf.status === 'requested') && !(isFinite(t) && Date.now() - t > 3 * 36e5); };
  D.cloudBusy = () => (D.ownProcedure() ? D.running() : D.runs().some((r) => r.scope === 'cloud' && (busyRun(r) || onWay(r))));
  D.leftWords = (r) => { if (r.left == null) return 'time left not known yet'; if (r.left < -2) return 'taking longer than usual'; const m = Math.ceil(r.left); return m <= 1 ? 'about a minute left' : 'about ' + m + ' minutes left'; };
  D.runLine = () => { const r = D.runs().find((x) => x.k === 'run'); return r ? r.pct + '%, ' + D.leftWords(r) : 'Waiting for Claude to start'; };
  const runName = (scope) => (scope === 'computer' ? D.names(D.pcAccounts()) || 'Mail on your computer' : D.names(D.accounts().filter((a) => a.via !== 'computer' && a.on !== false)) || 'Your accounts'), hm = (t) => D.hmOf(new Date(t).toISOString()), dayHm = (t) => { const d = D.dayOf(new Date(t).toISOString()); return (d === D.TODAY ? '' : 'on ' + D.shortD(d) + ' ') + 'at ' + hm(t); };
  /* the lines of the box, in words. key: the same line stays the same element, so a button in it keeps the keyboard focus */
  const progLines = (inside) => {
    const hid = P.progHide || {}, L = [], no = D.startNo;
    if (no && no.r !== 'unsure') L.push({ key: 'no' + no.at, scope: 'cloud', name: runName('cloud') + ': not started', text: no.text + ' You pressed it at ' + hm(no.at) + '.', bad: true, hide: () => { D.startNo = null; } });
    const on = msOf(S.app && S.app.left_on); if (on && S.app.cron === 'off' && hid.on !== on) L.push({ key: 'on' + on, scope: 'cloud', name: 'The scheduled task is still switched on', text: 'You collect only when you ask, but Claude did not switch it off again after the last start, so it may also run by itself. DueDesk tries again each minute.', bad: true, again: async () => { const r = await D.putOff(true); if (r && r !== 'ok') D.toast(D.whyNot(r, D.lastErr, true), null, true); }, hide: () => { D.savePrefs({ progHide: Object.assign({}, P.progHide, { on }) }); } });
    for (const r of D.runs()) {
      const bad = r.k === 'lost' || r.k === 'quiet' || r.k === 'failed' || r.k === 'missed'; if (bad && (hid[r.scope] === r.t0 || (no && r.scope === 'cloud'))) continue; if (r.k === 'soon' && inside) continue;
      const late = r.k === 'soon' && Date.now() - r.at > 3 * 6e4, name = runName(r.scope), hide = bad ? () => { D.savePrefs({ progHide: Object.assign({}, P.progHide, { [r.scope]: r.t0 }) }); } : null;
      const text = r.k === 'run' ? r.text.replace(/[.\s]*$/, '.') + ' Started at ' + hm(r.t0) + '.' : r.k === 'asked' ? (r.sure ? 'Claude has started it. Waiting for the first sign.' : no && no.r === 'unsure' ? no.text : 'Asking Claude to start. If Claude asks for permission, allow it.')
        : r.k === 'soon' ? (late ? 'Has not started yet. Your computer must be on, with the Claude app open.' : 'Starts at ' + hm(r.at) + ' on your computer.') : r.k === 'missed' ? 'Did not start at ' + hm(r.t0) + '. Your computer was probably off, or the Claude app was closed there. The usual time is set again.' : r.k === 'lost' ? (onWay(r) ? 'Claude said at ' + hm(r.t0) + ' that it started this, but it has not written anything yet. Give it more time before you start it again.' : 'This never started. You asked for it at ' + hm(r.t0) + '.') : r.k === 'quiet' ? 'No news since ' + hm(r.seen) + '. It has probably stopped.' : (r.note || 'Claude gave no reason.').replace(/[.\s]*$/, '.') + ' It stopped ' + dayHm(r.t0) + '.';
      L.push({ key: r.scope + r.k + (onWay(r) ? 'sure' : '') + (r.t0 || r.at), scope: r.scope, once: onWay(r), name: r.k === 'failed' ? name + ': stopped' : r.k === 'missed' ? name + ': not started' : name, text, bad, hide, pct: r.k === 'run' ? r.pct : null, right: r.k === 'run' ? r.pct + '%, ' + D.leftWords(r) : '' });
    }
    return L;
  };
  const progRow = (l) => { const lk = (text, fn) => h('button', { type: 'button', class: 'lk', text, on: { click: fn } }), done = !D.ownProcedure() && S.canWrite !== false;
    return h('div', { class: 'cprog-r' + (l.bad ? ' bad' : ''), 'data-run': l.scope, 'data-key': l.key },
      h('div', { class: 'cprog-t' }, h('b', { text: l.name }), h('span', { class: 'sp' }), l.bad ? h('span', null, done && !l.once ? [lk('Try again', () => (l.again ? l.again() : l.scope === 'computer' ? D.collectNow('', false, 'computer') : D.collectNow())), ' '] : null, lk('Hide', () => { l.hide(); D.tickProg(); })) : h('span', { class: 'n' })),
      l.bad ? null : h('div', { class: 'cprog-b' + (l.pct == null ? ' wait' : ''), role: 'progressbar', 'aria-label': 'Collecting ' + l.name, 'aria-valuemin': '0', 'aria-valuemax': '100' }, h('i')), h('div', { class: 'cprog-s' })); };
  const fillProg = (box) => {
    const L = progLines(box.classList.contains('in')), say = (e, t) => { if (e && e.textContent !== t) e.textContent = t; };
    for (const e of Array.from(box.children)) if (!L.some((l) => l.key === e.getAttribute('data-key'))) e.remove();
    L.forEach((l, i) => { let e = Array.from(box.children).find((x) => x.getAttribute('data-key') === l.key); if (!e) { e = progRow(l); box.insertBefore(e, box.children[i] || null); }
      say(e.querySelector('.cprog-s'), l.text); say(e.querySelector('.cprog-t b'), l.name); say(e.querySelector('.cprog-t .n'), l.right); const bar = e.querySelector('.cprog-b'); if (bar && l.pct != null) { bar.setAttribute('aria-valuenow', String(l.pct)); bar.firstChild.style.width = l.pct + '%'; } });
    box.hidden = !L.length;
  };
  D.progBox = (cls) => { const box = h('div', { class: 'cprog ' + (cls || '') }); fillProg(box); return box; };
  /* only what tells about the run is drawn again, so nothing you are typing is touched */
  D.tickProg = () => {
    document.querySelectorAll('.cprog').forEach(fillProg); if (S.mode !== 'claude') return; const st = D.syncState(), s = document.querySelector('.sync'), t = s && s.querySelector('span');
    if (t && t.textContent !== st.title + st.sub) { t.textContent = ''; t.append(h('b', { text: st.title }), st.sub); s.querySelector('.pulse').className = 'pulse ' + st.cls; }
    if (!D.ownProcedure()) document.querySelectorAll('#collect-now span').forEach((e) => { const w = D.collectLabel(); if (e.textContent !== w) e.textContent = w; });
  };
  D.collectLabel = () => (D.running() ? (D.ownProcedure() ? 'Refresh running' : 'Collecting now') : D.ownProcedure() ? 'Refresh cloud sources now' : D.collecting() === 'start' ? 'Start collecting' : 'Collect now');
  D.onRun = () => { if (S.ready) D.tickProg(); };
  setInterval(() => { if (S.mode === 'claude' && !document.hidden) D.tickProg(); }, 5000);
  D.syncState = function () {
    const both = D.syncSay && D.syncSay(); if (both) return both;
    const rf = S.refresh, rv = S.review;
    if (S.mode !== 'local' && !S.ready) return { cls: S.away ? 'warn' : '', title: S.away ? 'Not connected' : 'Opening', sub: S.away ? 'Your DueDesk does not answer' : 'Waiting for your DueDesk' };
    if (S.mode !== 'claude') return { cls: '', title: 'On this device', sub: 'How tasks get in' };
    if (D.running()) return { cls: 'run', title: D.ownProcedure() ? 'Refresh running' : 'Collecting now', sub: D.ownProcedure() ? rf.progress || 'Claude is reading your sources' : D.runLine() };
    const src = (rv && rv.sources) || {}, own = D.ownProcedure(), bad = own ? Object.keys(src).filter((k) => src[k] && src[k].state && src[k].state !== 'ok') : D.accounts().map((a) => [a, D.accountState(a)]).filter(([a, x]) => x.k === 'bad' || x.k === 'late' || D.pcUnlinked(a));
    const why = ([a, x]) => a.label + (x.k === 'bad' ? ' could not be read' : x.k === 'late' ? (a.via === 'computer' ? ' waits for your computer' : ' was not read yet') : D.pcUnlinked(a) ? (D.workHand() ? ' cannot be started from here' : ' has no scheduled task yet') : a.via === 'computer' ? ' waits for your computer' : ' was not read yet');
    const at = rv && rv.at; const age = at ? D.diff(D.dayOf(at), D.TODAY) : 99;
    if (!at) return { cls: '', title: 'Connected to Claude', sub: D.collecting() === 'wait' ? 'One step left' : 'Nothing collected yet' };
    return { cls: bad.length ? 'warn' : (!own && D.times().set ? D.missed(D.dayOf(at)) > 0 : age > 1) ? 'warn' : '', title: at ? 'Read ' + (age === 0 ? 'today ' : age === 1 ? 'yesterday ' : D.shortD(D.dayOf(at)) + ' ') + D.hmOf(at) : 'Not refreshed yet', sub: !bad.length ? (own ? 'All sources up to date' : 'All accounts up to date') : own ? plural(bad.length, 'source') + ' waiting' : bad.length > 1 ? plural(bad.length, 'account') + ' waiting' : why(bad[0]) };
  };
  D.toggleSide = () => { if (window.innerWidth <= 760) { ui.drawer = !ui.drawer; D.render(); return; } if (slim()) { ui.sideOpen = !ui.sideOpen; D.render(); return; } D.savePrefs({ rail: !P.rail }); D.render(); };
  /* a small tablet starts with icons only; opening it there does not change the choice made on a bigger screen */
  const slim = () => window.innerWidth > 760 && window.innerWidth <= 940; D.railOn = () => (slim() ? !ui.sideOpen : !!P.rail || (!!ui.panel && window.innerWidth > 900));
  function buildSide() {
    const el = D.$('#side'), C = D.counts(), sc = D.spaceCounts(), st = D.syncState(), top = (el.querySelector('.side-scroll') || {}).scrollTop || 0;
    el.textContent = '';
    const item = (id, label, icon, n, hot) => h('button', { type: 'button', class: 'nav-i', 'aria-current': ui.tab === id && !ui.view ? 'page' : null, title: label, on: { click: () => D.go(id) } }, ic(icon), h('span', { class: 'lb', text: label }), n ? h('span', { class: 'ct' + (hot ? ' hot' : ''), text: n }) : null);
    const nums = { today: [C.needs, C.overdue > 0], tasks: [C.open, false], events: [C.events, false], mail: [C.mail, false], alerts: [C.alerts, C.alerts > 0] };
    const scroll = h('div', { class: 'side-scroll' }, h('nav', { 'aria-label': 'Sections' }, D.navItems().map((n) => item(n[0], n[1], n[2], (nums[n[0]] || [0])[0], (nums[n[0]] || [0, false])[1]))));
    const views = arr(S.ws.views);
    scroll.append(h('div', { class: 'nav-h' }, 'Views', h('button', { type: 'button', title: 'Save the current slice as a view', 'aria-label': 'New view', on: { click: () => D.saveViewDialog() } }, ic('plus', 'sm'))));
    if (!views.length) scroll.append(h('button', { type: 'button', class: 'nav-i', style: 'font-weight:400;font-size:var(--fs-sm)', on: { click: () => D.saveViewDialog() } }, ic('star'), h('span', { class: 'lb', text: 'Save a sliced list here' })));
    for (const v of views) scroll.append(h('button', { type: 'button', class: 'nav-i', 'aria-current': ui.view === v.id && ui.tab === 'tasks' ? 'page' : null, title: v.name, on: { click: () => D.applyView(v), contextmenu: (ev) => { ev.preventDefault(); D.pop(ev.currentTarget, (p) => p.append(D.mi('Delete view', () => D.act.saveWs({ views: views.filter((x) => x.id !== v.id) }, 'View deleted'), { icon: 'trash', danger: true }))); } } }, ic('star'), h('span', { class: 'lb', text: v.name }), h('span', { class: 'ct', text: D.viewCount(v) || '' })));
    if (S.spaces.length > 1) {
      scroll.append(h('div', { class: 'nav-h' }, 'Spaces'));
      scroll.append(h('button', { type: 'button', class: 'nav-i', 'aria-pressed': String(ui.space === 'All'), on: { click: () => D.setSpace('All') } }, h('i', { class: 'sw' }), h('span', { class: 'lb', text: 'Everything' }), h('span', { class: 'ct', text: sc.All || '' })));
      for (const s of S.spaces) scroll.append(h('button', { type: 'button', class: 'nav-i', 'aria-pressed': String(ui.space === s.id), on: { click: () => D.setSpace(ui.space === s.id ? 'All' : s.id) } }, h('i', { class: 'sw', style: 'color:' + (D.slabDark ? D.mix(D.spaceColor(s.id), '#FFFFFF', 0.5) : D.spaceColor(s.id)) }), h('span', { class: 'lb', text: s.id }), h('span', { class: 'ct', text: sc[s.id] || '' })));
    }
    el.append(
      h('div', { class: 'brand' }, h('div', { class: 'brand-mark', 'aria-hidden': 'true' }, D.brandMark(28, S.logo, { name: S.ws.name || D.APP, onLight: !D.slabDark })), h('div', { class: 'brand-name', title: S.ws.name || D.APP, text: S.ws.name || D.APP }),
        h('button', { type: 'button', class: 'side-btn', id: 'side-btn', title: (D.railOn() ? 'Show' : 'Hide') + ' the sidebar ( [ )', 'aria-label': D.railOn() ? 'Show the sidebar' : 'Hide the sidebar', 'aria-pressed': String(!!P.rail), on: { click: () => D.toggleSide() } }, ic('side'))),
      h('button', { type: 'button', class: 'jump', title: 'Search or run a command', on: { click: () => D.palette() } }, ic('search', 'sm'), h('span', { text: 'Search or jump' }), h('kbd', { text: 'Ctrl K' })),
      scroll,
      h('div', { class: 'side-foot' },
        h('button', { type: 'button', class: 'sync', title: D.synced() ? 'This phone and Claude' : 'How tasks get in', on: { click: () => (D.synced() ? D.syncWin() : D.syncDialog()) } }, h('i', { class: 'pulse ' + st.cls }), h('span', null, h('b', { text: st.title }), st.sub)),
        h('div', { class: 'foot-2' }, h('button', { type: 'button', class: 'nav-i', id: 'nav-guide', 'aria-current': ui.tab === 'guide' ? 'page' : null, title: 'Guide: how to use ' + D.APP, on: { click: () => D.go('guide') } }, ic('help'), h('span', { class: 'lb', text: 'Guide' })),
          h('button', { type: 'button', class: 'nav-i', id: 'nav-setup', 'aria-current': ui.tab === 'setup' ? 'page' : null, title: 'Settings', on: { click: () => { P.sub.setup = 'index'; D.go('setup'); } } }, ic('gear'), h('span', { class: 'lb', text: 'Settings' })))));
    const ns = el.querySelector('.side-scroll'); if (ns) ns.scrollTop = top;
  }
  function buildMobile() {
    const C = D.counts(), top = D.$('#mtop'), bn = D.$('#bnav');
    const label = ui.tab === 'today' ? S.ws.name || D.APP : ui.tab === 'setup' ? 'Settings' : ui.tab === 'guide' ? 'Guide' : (D.NAV.find((n) => n[0] === ui.tab) || [0, S.ws.name || D.APP])[1];
    top.textContent = ''; top.append(h('button', { type: 'button', 'aria-label': 'Open the menu', on: { click: () => { ui.drawer = true; D.render(); } } }, ic('menu')), ui.tab === 'today' ? h('span', { class: 'mlogo', 'aria-hidden': 'true' }, D.brandMark(22, S.logo, { name: S.ws.name || D.APP, onLight: !D.slabDark })) : null, h('h1', { text: ui.view ? (arr(S.ws.views).find((v) => v.id === ui.view) || { name: label }).name : label }),
      S.spaces.length > 1 ? h('button', { type: 'button', class: 'scope' + (ui.space === 'All' ? '' : ' on'), 'aria-label': 'Space: ' + D.spaceName(ui.space) + '. Change', on: { click: (ev) => D.spaceMenu(ev.currentTarget, { right: true }) } }, h('i', { class: 'dot', style: '--c:' + (ui.space === 'All' ? 'currentColor' : D.slabDark ? D.mix(D.spaceColor(ui.space), '#FFFFFF', 0.4) : D.spaceColor(ui.space)) }), D.spaceName(ui.space), ic('down', 'sm')) : null,
      h('button', { type: 'button', 'aria-label': 'Search', on: { click: () => D.palette() } }, ic('search')));
    const b = (id, lab, icon, n, quiet) => h('button', { type: 'button', 'aria-current': ui.tab === id || (id === 'more' && !picks.some((n) => n[0] === ui.tab)) ? 'page' : null, on: { click: () => (id === 'more' ? ((ui.drawer = true), D.render()) : D.go(id)) } }, ic(icon), lab, n ? h('span', { class: 'b' + (quiet ? ' q' : ''), text: n > 99 ? '99+' : n }) : null);
    const badge = { today: [C.needs, !C.overdue], mail: [C.mail, true], alerts: [C.alerts, false] }, shown = D.navItems(), picks = arr(P.bnav).map((id) => shown.find((n) => n[0] === id)).filter(Boolean).slice(0, 4);
    if (!picks.length) picks.push.apply(picks, shown.slice(0, 4));
    bn.textContent = ''; bn.style.gridTemplateColumns = 'repeat(' + (picks.length + 1) + ', 1fr)';
    bn.append(picks.map((n) => b(n[0], n[1], n[2], (badge[n[0]] || [0])[0], (badge[n[0]] || [0, false])[1])), b('more', 'More', 'menu', picks.some((n) => n[0] === 'alerts') ? 0 : C.alerts));
  }

  /* ---------- half-typed text ----------
     Drawing a screen again replaces its fields. What is typed and not saved yet goes from the old field into the new one. A field that the page
     keeps by itself (it has an "input" handler) is left alone, unless it asks for it with data-keep. */
  document.addEventListener('input', (ev) => { const e = ev.target; if (e && 'value' in e) e.__typed = true; }, true);
  document.addEventListener('change', (ev) => { const e = ev.target; if (e && e.__saves) e.__typed = false; }, true);
  /* the browser tells of a change only when the person typed it in this very field, so a field that was filled again tells it itself */
  document.addEventListener('focusout', (ev) => { const e = ev.target; if (!ui.drawing && e && e.__typed && e.__saves && e.isConnected) { e.__typed = false; e.dispatchEvent(new Event('change', { bubbles: true })); } });
  const keepTyped = (root) => {
    const F = () => Array.from(root.querySelectorAll('input:not([type=checkbox]):not([type=radio]):not([type=color]):not([type=range]), textarea')), key = (e, all) => e.id || e.getAttribute('aria-label') + '|' + all.filter((x) => x.getAttribute('aria-label') === e.getAttribute('aria-label')).indexOf(e);
    const old = F(), L = old.filter((e) => e.__typed && (!e.__live || e.dataset.keep) && (e.value !== '' || e.__saves)).map((e) => [key(e, old), e.value]);
    return () => { if (!L.length) return; const now = F(); for (const [k, v] of L) { const e = now.find((x) => key(x, now) === k); if (e) { e.value = v; e.__typed = true; } } };
  };

  /* ---------- where the smaller lists stand ----------
     Tabs, chips, the board and the boxes of the matrix scroll by themselves. Those that were moved go back to their place after a drawing. */
  const moved = new Set(); document.addEventListener('scroll', (ev) => { const e = ev.target; if (e && e.nodeType === 1 && e.id !== 'pane' && e.id !== 'peek' && !/^(INPUT|TEXTAREA|SELECT)$/.test(e.tagName)) moved.add(e); }, { capture: true, passive: true });
  const keepPlaces = (pane) => {
    const L = []; for (const e of moved) { const root = pane && pane.contains(e) ? pane : null, c = e.classList[0]; if (root && c && (e.scrollLeft || e.scrollTop)) L.push([c, Array.from(root.getElementsByClassName(c)).indexOf(e), e.scrollLeft, e.scrollTop]); } moved.clear();
    return () => { for (const [c, i, x, y] of L) { const e = pane.getElementsByClassName(c)[i]; if (e) e.scrollTo({ left: x, top: y, behavior: 'instant' }); } };
  };

  /* ---------- render ---------- */
  /* A drawing replaces every button. Between the press and the click that would lose the press, so it waits until the click has come.
     A drawing that only brings new data (renderData) also waits while a list, a date box or a menu is open and while a word is being typed.
     Nothing waits longer than a few seconds, and all that waited becomes one drawing. */
  const press = { on: false, at: 0, up: 0, gap: 0 }, LISTS = 'select, input[type=date], input[type=time], input[type=color]'; let listEl = null, listAt = 0, typedAt = 0, queued = false, mine = false, dlgToo = false, since = 0, again = 0;
  const pressed = () => { const n = Date.now(); if (press.on && press.up && n - press.up > press.gap) press.on = false; return press.on && n - press.at < 3000; };
  const waits = () => { const n = Date.now(); if (pressed()) return true;
    return !mine && ((!!listEl && listEl.isConnected && n - listAt < 8000) || (n - since < 3000 && (!!ui.pop || n - typedAt < 400))); };
  const look = () => { if (queued) requestAnimationFrame(draw); }, draw = () => { if (!queued) return; clearTimeout(again); if (waits()) { again = setTimeout(look, 50); return; } const d = dlgToo; queued = mine = dlgToo = false; D.renderNow(); if (d) redrawDlg(); };
  const ask = () => { if (!queued) { queued = true; since = Date.now(); } look(); };
  D.render = function () { if (queued && mine) return; mine = true; ask(); };
  D.renderData = function () { dlgToo = true; if (!queued) ask(); };
  /* the same for a window that draws itself again: at once, or right after the press that is going on */
  D.afterPress = (f) => { if (pressed()) setTimeout(() => D.afterPress(f), 30); else f(); };
  D.redrawDlg = function () { dlgToo = true; D.render(); };
  {
    const on = (t, f) => window.addEventListener(t, f, { capture: true, passive: true }), list = (ev) => { const e = ev.target, l = e && e.closest ? e.closest(LISTS) : null; if (l && !ui.drawing) { listEl = l; listAt = Date.now(); } return l; }, down = (gap) => { press.on = true; press.at = Date.now(); press.up = 0; press.gap = gap; }, free = () => { press.on = false; look(); }, up = () => { if (press.on && !press.up) press.up = Date.now(); };
    on('pointerdown', (ev) => { byKey = false; down(ev.pointerType === 'mouse' ? 100 : 400); typedAt = 0; if (!list(ev)) listEl = null; }); on('pointerup', up); on('pointercancel', free); on('click', () => { if (!press.on) listEl = null; free(); }); /* a click without a press: a list that closed */ on('blur', (ev) => { if (ev.target === window) free(); });
    on('pointermove', (ev) => { if (!ev.buttons) up(); }); /* released outside the window */
    on('keydown', (ev) => { byKey = true; if (ev.repeat && ev.key === 'Enter' && ev.target.matches && ev.target.matches('div[role=button], tr')) { ev.stopPropagation(); return; } /* a key that is still held from the row before */ if (ev.key === ' ' && !ev.repeat && ev.target.closest && ev.target.closest('button, summary, input[type=checkbox]')) down(100); list(ev); if (['Enter', 'Escape', 'Tab'].includes(ev.key)) { typedAt = 0; listEl = null; } }); on('keyup', up);
    on('input', (ev) => { if (ev.target.matches && !ev.target.matches(LISTS)) typedAt = Date.now(); }); on('change', () => { listEl = null; typedAt = 0; }); on('focusout', (ev) => { if (ev.target === listEl) listEl = null; });
    document.addEventListener('visibilitychange', () => { if (document.hidden) { listEl = null; typedAt = 0; free(); } });
  }
  D.renderNow = function () { ui.drawing = true; try { drawAll(); } finally { ui.drawing = false; } };
  const drawAll = function () {
    const app = D.$('#app'), pane = D.$('#pane'); if (!app) return;
    const a = document.activeElement, out = a && a !== document.body && !(ui.dlg && ui.dlg.contains(a)) && !(ui.pop && ui.pop.contains(a)), keepId = out && a.id ? a.id : '', back = out ? spot(a) : null, pk = D.$('#peek'), was = pk && !pk.hidden ? pk.dataset.id : '', ss = keepId && a.selectionStart != null ? [a.selectionStart, a.selectionEnd] : null;
    const key = ui.tab + '|' + (P.sub[ui.tab] || '') + '|' + ui.view, top = pane.dataset.key === key ? pane.scrollTop : 0;
    app.className = 'app' + (D.railOn() ? ' rail' : '') + (ui.drawer ? ' drawer' : '') + (ui.panel ? ' panel' : ''); if (D.hideTip) D.hideTip(); D.applyBrand();
    const places = keepPlaces(pane.dataset.key && pane.dataset.key.split('|')[0] === ui.tab ? pane : null); buildSide(); buildMobile();
    { const pk = document.getElementById('peek'), sc = document.getElementById('pscrim'); if (pk && sc && pk.parentNode !== sc.parentNode) sc.parentNode.insertBefore(pk, sc); } /* an item opened under its row goes home before the list is rebuilt */
    const typed = pane.dataset.key === key ? keepTyped(pane) : null, sp = D.$('#spanel'), typed2 = sp ? keepTyped(sp) : null;
    pane.textContent = ''; pane.dataset.key = key;
    const view = D.views[ui.tab] || D.views.today;
    const wrap = h('div', { class: 'wrap' + (ui.tab !== 'today' ? ' sec' : '') });
    { const sb = D.syncBanner && D.syncBanner(); if (sb) pane.append(sb); }
    if (S.ws.preview && !ui.hidePrev) pane.append(h('div', { class: 'banner demo' }, h('span', { text: 'Preview copy. It holds your tracker data as it stood on ' + (S.ws.previewAt || 'the day it was built') + '. Changes made here stay here and never touch the live tracker.' }), h('button', { type: 'button', text: 'Hide', on: { click: () => { ui.hidePrev = true; D.render(); } } })));
    if (S.mode === 'claude' && !D.preview() && !D.ownProcedure()) pane.append(D.progBox('top'));
    if (S.ws.demo) pane.append(h('div', { class: 'banner demo' }, h('span', { text: 'You are looking at sample data.' }), h('button', { type: 'button', text: 'Clear it and start fresh', on: { click: () => D.ask('Clear the sample data?', 'All sample tasks, mail and events are removed. Your settings stay.', 'Clear', () => D.clearDemo(), true) } })));
    if (!S.ready && S.away) wrap.append(h('div', { class: 'empty', id: 'away', style: 'margin-top:80px;border:0' }, h('b', { text: 'Your DueDesk does not answer' }), 'Claude did not open its database. Your tasks are safe there. This page keeps asking by itself. If it goes on, reload the page, or sign in to Claude again.', h('div', { style: 'margin-top:14px' }, D.btn('Try again', () => { S.away = false; D.render(); D.reach(); }, { cls: 'pr', icon: 'reset' }))));
    else if (!S.ready) wrap.append(h('div', { class: 'empty', style: 'margin-top:80px;border:0' }, h('b', { text: 'Opening your tracker' }), 'Loading tasks and mail.'));
    else view(wrap);
    pane.append(wrap); if (typed) typed(); fitWrap(); pane.scrollTop = top;
    { const bar = wrap.querySelector('.bar'); wrap.style.setProperty('--bar-h', (bar && getComputedStyle(bar).position === 'sticky' ? bar.offsetHeight : 0) + 'px'); wrap.classList.toggle('has-jb', !!wrap.querySelector('.jb')); }
    if (D.buildPanel) D.buildPanel(); if (typed2 && sp.isConnected) typed2(); if (!D.buildPeek() && pane.scrollTop !== top) pane.scrollTop = top; /* an item open under its row makes the list longer */ places(); if (D.bulkBar) D.bulkBar(); if (D.spy) D.spy();
    D.$('#fab').hidden = !!ui.sel || !!ui.panel || !!ui.multi || ui.tab === 'setup' || ui.tab === 'insights' || ui.tab === 'guide';
    if (keepId) { const e = document.getElementById(keepId); if (e && e !== document.activeElement) { e.focus({ preventScroll: true }); if (ss && e.setSelectionRange) { try { e.setSelectionRange(ss[0], ss[1]); } catch (er) { /* not a text field */ } } } }
    else if (back && lost()) { const e = back(); if (e) e.focus({ preventScroll: true }); }
    /* an item that closes gives the keyboard back to its row, or to what opened it */
    if (!was && !pk.hidden) ui.peekBack = back; else if (was && pk.hidden && (lost() || a === pk || pk.contains(a))) { const r = D.$$('#pane [data-id][data-type]').find((e) => e.dataset.type + e.dataset.id === was); goBack(() => (r ? rowMain(r) : ui.peekBack && ui.peekBack())); }
    if (ui.kb >= 0) { const rows = D.$$('#pane .row'); if (rows[ui.kb]) rows[ui.kb].classList.add('kb'); }
  };
  /* How wide the page may be, and how many columns it gets, follow the room there really is: the sidebar, the settings panel and a
     docked item all change it. Every screen starts at the same left edge, so titles do not jump; a very wide pane gets a second column. */
  const WIDE = () => !['setup', 'guide'].includes(ui.tab);
  /* slicers stand beside the list when the pane is wide enough to hold both, so a big screen shows more rows instead of more margin */
  D.slicerSide = () => { const C = P.slc, pane = D.$('#pane'), w = pane ? pane.clientWidth : 1000; return C.show !== false && window.innerWidth > 760 && (C.pos === 'side' || (C.pos !== 'top' && w >= 1400 && P.layout === 'list')); };
  D.sideOn = () => { const pane = D.$('#pane'); return window.innerWidth > 760 && !!pane && pane.clientWidth >= 1400 && P.width !== 'regular'; };
  /* a second column when there is room for one: slicers or a small calendar on the left, the list on the right */
  D.twoCol = function (w, side) { if (!side || !D.sideOn()) return w; const body = h('div', { class: 'slc-main' }); w.append(h('div', { class: 'with-slc' }, side, body)); return body; };
  const room = function () { const pane = D.$('#pane'), w = pane ? pane.clientWidth : 1000, wide = WIDE(), mode = P.width, max = mode === 'full' ? 0 : mode === 'wide' ? (wide ? 1720 : 1360) : mode === 'regular' ? (wide ? 1240 : 1000) : 1620; return { max, wide, real: max ? Math.min(w, max) : w }; };
  D.paneClass = () => { const r = room().real; return r >= 1400 ? 'w3' : r >= 900 ? 'w2' : r >= 620 ? 'w1' : 'w0'; };
  let was3 = null;
  const fitWrap = function () {
    const pane = D.$('#pane'), wrap = pane && pane.querySelector('.wrap'); if (!wrap) return; const { max, wide, real } = room(), mw = max ? max + 'px' : 'none';
    if (wrap.style.maxWidth !== mw) wrap.style.maxWidth = mw; const now3 = pane.clientWidth >= 1400; if (was3 !== null && was3 !== now3) setTimeout(() => D.render(), 0); was3 = now3;
    for (const [c, on] of [['w3', real >= 1400], ['w2', real >= 900 && real < 1400], ['w1', real < 900], ['w0', real < 620], ['wide', wide]]) if (wrap.classList.contains(c) !== on) wrap.classList.toggle(c, on);
  };
  D.fitWrap = fitWrap;
  try { const ro = new ResizeObserver(() => fitWrap()); setTimeout(() => { const p = D.$('#pane'); if (p) ro.observe(p); }, 0); } catch (e) { /* older browser: the resize event redraws */ }
  D.views = {};
})();
