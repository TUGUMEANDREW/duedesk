/* DueDesk data layer.
   Two homes for the same documents:
   - "claude": the artifact database that Claude's refresh runs write to (window.claude.use('db')).
   - "local":  this device's browser storage, for the standalone, installed and Android builds.
   Collections and field names are the ones the refresh procedure already uses, so either home can hold either data. */
(function () {
  'use strict';
  const D = window.D, { arr, clean, uid, plural } = D;

  /* ---------- per-device preferences ---------- */
  /* storage keys keep the 2.1 name (DueDesk) so nothing has to move; the app is called DueDesk from 3.0 */
  const PREF_KEY = 'cairn.prefs', OLD_PREF_KEY = 'docket.prefs', PREF_V = 22, PREF_D = {
    v: PREF_V,
    theme: 'light', accent: '#1D4ED8', side: 'slab', density: 'roomy', font: 'figtree', fontHead: 'same', nums: 'tab', caps: true, tone: 'tint', shade: 'medium', contrast: 'strong', radius: 'soft', text: 16, motion: true, rail: false,
    /* own colours, used when a tone is set to "custom"; an empty sidebar colour follows the accent */
    lightBg: '#EEF1F8', darkBg: '#10141F', dtone: 'tint', dshade: 'dark', sideColor: '', sep: 'cards', weight: 'regular',
    tab: '', startTab: 'today', space: 'All', sub: {}, group: 'due', sort: 'smart', layout: 'list', collapsed: {}, cal: 'agenda',
    calLayers: { events: true, tasks: true, holidays: true, done: false }, doneDays: 14, upDays: 14, confirmDel: true, showMeta: true, weekRail: true,
    progHide: {}, /* a failed collection that was hidden, by kind of run */
    /* how an item opens: centre window, side sheet, docked panel or under its row */
    open: 'center', openW: 'regular', width: 'auto', jump: true, dateFmt: 'dmy', priNormal: true, newPri: 'Normal', newDue: '',
    /* slicers: where they sit, and how each field is drawn (tiles, dropdown or off) */
    slc: { pos: 'auto', show: true, counts: true, due: 'tiles', pri: 'tiles', cat: 'tiles', kind: 'dd', who: 'dd', src: 'dd', space: 'off' },
    /* what a task row shows under its title */
    rowF: { pri: true, cat: true, start: true, due: true, space: true, who: true, kind: true, src: true, notes: true, subs: true, next: false },
    /* the blocks of the Today screen, column by column, in order; "off" holds the hidden ones */
    todayL: { main: ['start', 'focus', 'over', 'today', 'ev'], second: ['mail', 'wait', 'alerts'], side: ['score', 'week', 'next', 'matrix'], off: [] }, todayReview: true, todayCats: true, briefOpen: false, todayN: 0,
    cheer: true, weather: false, place: null, wx: null, bkSnooze: '',
    bnav: ['today', 'tasks', 'events', 'mail'], tsort: { k: 'due', d: 1 }, guide: {}, guideHide: false,
    /* the Android app: the DueDesk inside Claude this phone is linked to (59-link.js), and looking for a newer app (56-app-update.js) */
    link: '', linkAt: '', linkMoved: '', sync: '', /* the Google Sheet this phone shares with DueDesk inside Claude (61-sync.js) */ updAuto: true, updHide: '', updWas: '',
  };
  /* A saved copy holds every setting, so a better default never reached people who already had the app. Once per version,
     a value still equal to the OLD default moves to the new one; anything the person chose stays. */
  /* 3.4 changed two defaults (theme: system to light, sep: lines to cards). They are for a new DueDesk only and are left out below on purpose:
     a saved "system" or "lines" may well be a choice, and a page that turns light at night by itself is worse than an older default. */
  const PREF_WAS = { contrast: 'balanced', width: 'regular' }, SLC_WAS = { cat: 'dd', pos: 'top' };
  const movePrefs = (p) => {
    if ((Number(p.v) || 0) >= PREF_V) return p;
    for (const k in PREF_WAS) if (p[k] === PREF_WAS[k]) delete p[k];
    if (p.slc && typeof p.slc === 'object') for (const k in SLC_WAS) if (p.slc[k] === SLC_WAS[k]) delete p.slc[k];
    const B = p.todayB; /* 2.1 kept one on/off switch per block */
    if (B && typeof B === 'object' && !p.todayL) { const L = JSON.parse(JSON.stringify(PREF_D.todayL)); for (const col of ['main', 'second', 'side']) { const keep = []; for (const b of L[col]) (B[b] === false ? L.off : keep).push(b); L[col] = keep; } p.todayL = L; if (B.review === false) p.todayReview = false; }
    if (p.sub && typeof p.sub === 'object') delete p.sub.setup; /* Settings now opens on its list */
    delete p.todayB; p.v = PREF_V; return p;
  };
  const prefs = JSON.parse(JSON.stringify(PREF_D));
  try {
    let raw = localStorage.getItem(PREF_KEY);
    if (!raw) { /* first run after the rename: carry the old choices over, except the old default typeface */
      const old = JSON.parse(localStorage.getItem(OLD_PREF_KEY) || 'null');
      if (old && typeof old === 'object') { if (old.font === 'plex') delete old.font; raw = JSON.stringify(old); }
    }
    const p = JSON.parse(raw || 'null'); if (p && typeof p === 'object') Object.assign(prefs, movePrefs(p));
  } catch (e) { /* first run or storage off */ }
  prefs.sub = Object.assign({ tasks: 'open', mail: 'action', alerts: 'open', routines: 'routines', setup: 'index', guide: 'start' }, prefs.sub || {});
  prefs.calLayers = Object.assign({}, PREF_D.calLayers, prefs.calLayers || {});
  prefs.collapsed = prefs.collapsed || {};
  for (const k of ['slc', 'rowF', 'tsort']) prefs[k] = Object.assign({}, PREF_D[k], prefs[k] && typeof prefs[k] === 'object' ? prefs[k] : {});
  if (!Array.isArray(prefs.bnav) || !prefs.bnav.length) prefs.bnav = PREF_D.bnav.slice();
  prefs.guide = prefs.guide && typeof prefs.guide === 'object' ? prefs.guide : {};
  /* every block appears exactly once, whatever was saved */
  D.fixTodayL = (v) => { const all = [].concat(PREF_D.todayL.main, PREF_D.todayL.second, PREF_D.todayL.side), seen = {}, out = { main: [], second: [], side: [], off: [] }; for (const c of ['main', 'second', 'side', 'off']) for (const b of arr(v && v[c])) if (all.includes(b) && !seen[b]) { seen[b] = 1; out[c].push(b); } for (const c of ['main', 'second', 'side']) for (const b of PREF_D.todayL[c]) if (!seen[b]) out[c].push(b); return out; };
  prefs.todayL = D.fixTodayL(prefs.todayL); prefs.v = PREF_V;
  D.PREF_D = PREF_D;
  D.prefs = prefs;
  D.savePrefs = (patch) => { if (patch) Object.assign(prefs, patch); try { localStorage.setItem(PREF_KEY, JSON.stringify(prefs)); } catch (e) { /* storage off */ } };

  /* a second window: what is chosen there is taken over here, so this one does not write its older copy back. Where a window stands stays its own */
  const HERE = { tab: 1, sub: 1, space: 1, collapsed: 1, v: 1 };
  window.addEventListener('storage', (ev) => {
    if (ev.key !== PREF_KEY || !ev.newValue) return; let p = null; try { p = JSON.parse(ev.newValue); } catch (e) { return; } if (!p || typeof p !== 'object') return; let n = 0;
    for (const k of Object.keys(p)) if (!HERE[k] && JSON.stringify(p[k]) !== JSON.stringify(prefs[k])) { prefs[k] = p[k]; n++; }
    if (n && D.applyLook) { D.applyLook(); D.render(); }
  });

  /* ---------- defaults ---------- */
  const PALETTE = ['#7C3AED', '#2563EB', '#0D9488', '#D97706', '#16A34A', '#DB2777', '#4F46E5', '#64748B', '#DC2626', '#0891B2', '#CA8A04', '#9333EA'];
  D.PALETTE = PALETTE;
  const WS_V = 4, WS_D = {
    v: 0, name: 'DueDesk', owner: '', tz: '', currency: '', weekStart: 1, setupDone: false, demo: false,
    spaces: [{ id: 'Work', color: '#1D4ED8' }, { id: 'Personal', color: '#0D9488' }, { id: 'School', color: '#9333EA' }],
    catColors: {}, catImportant: ['Regulator'], views: [], nav: { hidden: [], order: [] }, chatUrl: '',
    workdays: [1, 2, 3, 4, 5], looks: [], routineNo: [], accounts: [],
    /* the priority matrix: names, colours and what counts as urgent or important */
    matrix: { names: {}, notes: {}, colors: {}, urgDays: 2, critical: true, high: true, cats: true, deadline: true, pin: false, waiting: false },
    /* the score: weekly goal 0 means "work it out from my own weeks" */
    score: { on: true, goal: 0, preset: 'balanced' },
  };
  const isObj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
  /* one reader for the saved workspace, whichever home it comes from: missing or damaged parts get their default, never NaN */
  const readWs = (d) => {
    d = isObj(d) ? d : {};
    const ws = Object.assign(JSON.parse(JSON.stringify(WS_D)), d);
    const m = Object.assign({}, WS_D.matrix, isObj(d.matrix) ? d.matrix : {}), s = Object.assign({}, WS_D.score, isObj(d.score) ? d.score : {});
    /* 2.1 kept these two on each device */
    if (!isObj(d.matrix)) { if (prefs.urgDays != null && isFinite(prefs.urgDays)) m.urgDays = Number(prefs.urgDays); if (prefs.mxWaiting) m.waiting = true; }
    const u = Number(m.urgDays); m.urgDays = m.urgDays === '' || !isFinite(u) ? 2 : Math.max(0, Math.min(14, Math.round(u)));
    for (const k of ['names', 'notes', 'colors']) if (!isObj(m[k])) m[k] = {};
    const g = Number(s.goal); s.goal = isFinite(g) && g > 0 ? Math.min(200, Math.round(g)) : 0; if (!['balanced', 'backlog', 'dates'].includes(s.preset)) s.preset = 'balanced'; s.on = s.on !== false;
    ws.matrix = m; ws.score = s;
    const wd = Array.isArray(d.workdays) ? d.workdays.map(Number).filter((x, i, a) => x >= 0 && x <= 6 && a.indexOf(x) === i) : []; ws.workdays = wd.length ? wd : WS_D.workdays.slice();
    if (!isObj(ws.nav)) ws.nav = { hidden: [], order: [] };
    if (!isObj(ws.catColors)) ws.catColors = {};
    for (const k of ['spaces', 'views', 'catImportant', 'looks', 'routineNo', 'accounts']) if (!Array.isArray(ws[k])) ws[k] = JSON.parse(JSON.stringify(WS_D[k]));
    ws.name = clean(ws.name) || WS_D.name;
    if ((ws.name === 'Docket' || ws.name === 'Cairn') && (Number(d.v) || 0) < WS_V) ws.name = 'DueDesk'; /* the app's earlier names; once the workspace is saved again, any name is the person's own */
    return ws;
  };
  D.readWs = readWs;
  const CATS_D = [
    { name: 'Regulator', about: 'Regulators and authorities: returns, audits, compliance' }, { name: 'Reports', about: 'Reports and dashboards' },
    { name: 'Statements', about: 'Statements and datasets for Accounts' }, { name: 'Payments', about: 'Settlements, reconciliation and bank follow-ups' },
    { name: 'Projects', about: 'Product and partner projects' }, { name: 'Study', about: 'School work: coursework, tests, projects, fees' },
    { name: 'Learning', about: 'Webinars, courses and certifications' }, { name: 'Admin', about: 'HR, budgets, meetings and anything internal (default)' },
    { name: 'Security', about: 'Phishing, passwords, sign-ins and access requests' }];
  const CAT_HUE = { Regulator: '#7C3AED', Reports: '#2563EB', Statements: '#0D9488', Payments: '#D97706', Projects: '#16A34A', Study: '#DB2777', Learning: '#4F46E5', Admin: '#64748B', Security: '#DC2626' };
  D.PRI = ['Critical', 'High', 'Normal', 'Low'];
  D.PR = { Critical: 0, High: 1, Normal: 2, Low: 3 };
  D.SRCL = { email: 'Email', slack: 'Slack', mine: 'Mine', return: 'Return', routine: 'Routine' };
  D.BOXL = { work: 'Work mail', personal: 'Personal mail', school: 'School mail', slack: 'Slack', calendar: 'Calendar', sheet: 'Returns sheet' };

  /* ---------- state ---------- */
  const S = (D.store = {
    mode: 'boot', ready: false, canWrite: true, err: '',
    tasks: [], events: [], series: [], mailDocs: [], news: [], alerts: [], inbox: [],
    app: null, catsDoc: null, holidays: [], holDoc: null, rules: [], rulesDoc: null, ws: readWs(null), wsLoaded: false, review: null, refresh: null, stats: null,
    loaded: {}, logo: null, weather: null, deleted: null,
  });
  const subs = [];
  D.onData = (fn) => subs.push(fn);
  let emitQ = false;
  const emit = () => { if (emitQ) return; emitQ = true; Promise.resolve().then(() => { emitQ = false; derive(); for (const f of subs) { try { f(); } catch (e) { console.error(e); } } }); };

  /* a date is a day. One that came with a time, for example from an update file, is that day in the owner's time zone (exactly midnight UTC is how some programs write a plain day); anything else counts as no date */
  const dayIn = (v) => { const s = clean(v == null ? '' : v); if (!s || D.isYMD(s)) return s; const m = /^(\d{4}-\d{2}-\d{2})[T ]/.exec(s); return !m || !D.isYMD(m[1]) ? '' : /(Z|[+-]\d{2}:?\d{2})$/.test(s) && !/T00:00(:00(\.0+)?)?(Z|[+-]00:?00)$/.test(s) && isFinite(Date.parse(s)) ? D.dayOf(s) : m[1]; };
  const DAYS = ['opens', 'due', 'deadline', 'opened', 'closed', 'snooze', 'due0'], days = (d) => { const o = {}; for (const k of DAYS) if (d[k] !== undefined) o[k] = dayIn(d[k]); return o; }, lines = (x) => arr(x).filter((l) => l && typeof l === 'object');
  const normTask = (id, d) => Object.assign({ title: '', source: 'mine', area: '', kind: 'action', status: 'open', priority: 'Normal', opens: '', due: '', deadline: '', period: '', series: '', key: '', who: '', next: '', opened: '', closed: '', closed_by: '', snooze: '', hint: '', cat: '', quad: '', bin: '', event: '', via: '', link: '', due0: '', pin: false, me_at: '', claude_at: '' },
    d, days(d), { id, log: lines(d.log), mail: arr(d.mail), subs: arr(d.subs).filter((x) => x && typeof x === 'object' && clean(x.t)), priority: D.PR[d.priority] != null ? d.priority : 'Normal', status: d.status === 'done' || d.status === 'dropped' ? d.status : 'open' });
  const normEvent = (id, d) => { const e = Object.assign({ title: '', date: '', start: '', end: '', all_day: false, kind: 'event', ecat: '', area: '', source: 'mine', cal: '', where: '', link: '', gcal_link: '', who: '', rsvp: '', status: 'confirmed', priority: 'Normal', task: '', merged: false, series: '', note: '', quad: '', me_at: '', claude_at: '' }, d, { id, log: lines(d.log), gids: arr(d.gids) }), G = D.merge, first = clean(e.start).slice(0, 10);
    if (!D.isYMD(e.date)) e.date = dayIn(e.date) || dayIn(e.start); e.all_day = G.allDay(d);
    /* an hour in UTC whose day was only cut out of the text (up to 3.6): the day is the owner's */
    if (!e.all_day && e.date === first && !(d.mine && d.mine.date)) e.date = G.dayOf(e.start, D.tz, true) || e.date;
    for (const f of ['start', 'end']) if (clean(e[f])) e[f] = G.fullTime(e.date, e[f]); return e; };
  /* The days above depend on the workspace's time zone, which can load after the tasks do: then they are read again */
  let rawT = [], rawE = [], inT = '', inE = '';
  const zone = () => D.setZone(S.ws.tz || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC');
  const readT = (a) => { rawT = a; inT = D.tz; S.tasks = a.map((x) => normTask(x.id, x.data)); }, readE = (a) => { rawE = a; inE = D.tz; S.events = a.map((x) => normEvent(x.id, x.data)); };

  /* derived lookups, rebuilt once per data change */
  function derive() {
    const ws = S.ws; zone(); if (inT && inT !== D.tz) readT(rawT); if (inE && inE !== D.tz) readE(rawE);
    D.weekStartsOn = [0, 1, 6].includes(ws.weekStart) ? ws.weekStart : 1;
    const names = [];
    for (const c of arr(S.catsDoc && S.catsDoc.items)) if (c && clean(c.name) && !names.includes(c.name)) names.push(c.name);
    if (!names.length && !S.catsDoc) for (const c of CATS_D) names.push(c.name);
    for (const t of S.tasks) if (t.cat && !names.includes(t.cat)) names.push(t.cat);
    S.catNames = names;
    S.catAbout = {}; for (const c of arr(S.catsDoc && S.catsDoc.items).concat(S.catsDoc ? [] : CATS_D)) if (c && c.name) S.catAbout[c.name] = c.about || '';
    S.catColor = {}; names.forEach((n, i) => { S.catColor[n] = (ws.catColors && D.isHex(ws.catColors[n]) && ws.catColors[n]) || CAT_HUE[n] || PALETTE[i % PALETTE.length]; });
    const sp = arr(ws.spaces).filter((x) => x && clean(x.id));
    for (const t of S.tasks) if (t.area && !sp.some((x) => x.id === t.area)) sp.push({ id: t.area, color: PALETTE[sp.length % PALETTE.length] });
    S.spaces = sp; if (D.ui && S.ready && S.wsLoaded && D.ui.space !== 'All' && !sp.some((x) => x.id === D.ui.space)) { D.ui.space = 'All'; D.savePrefs({ space: 'All' }); } /* the space it was left in is gone */
    S.spaceColor = {}; sp.forEach((x, i) => { S.spaceColor[x.id] = D.isHex(x.color) ? x.color : PALETTE[i % PALETTE.length]; });
    S.taskById = {}; for (const t of S.tasks) S.taskById[t.id] = t;
    S.eventById = {}; for (const e of S.events) S.eventById[e.id] = e;
    S.mailRows = []; S.mailById = {};
    for (const doc of S.mailDocs) for (const r of arr(doc.rows)) { const row = Object.assign({ from: '', subject: '', summary: '', kind: 'people', dir: 'in', area: '', priority: 'Normal', action: '', task: '', files: '', info: '', time: '', n: 1 }, r, { box: doc.box || '', date: doc.date || '', docId: doc.id }); if (!row.id) row.id = doc.id + '-' + S.mailRows.length; S.mailRows.push(row); S.mailById[row.id] = row; }
    S.mailRows.sort((a, b) => (b.date + ' ' + b.time).localeCompare(a.date + ' ' + a.time));
    S.holMap = {}; for (const hd of S.holidays)  if (hd && D.isYMD(hd.date)) S.holMap[hd.date] = hd.name || 'Holiday';
  }
  /* a working day: one of the workspace's working days, and not a holiday. Routines, the score and the calendar all ask here. */
  D.workday = (y) => S.ws.workdays.includes(D.dow(y)) && !S.holMap[y];
  D.workBetween = (a, b) => { let n = 0; for (let d = a; d <= b; d = D.addDays(d, 1)) if (D.workday(d)) n++; return n; };
  D.catColor = (c) => (S.catColor && S.catColor[c]) || '#8A93A6';
  D.spaceColor = (a) => (S.spaceColor && S.spaceColor[a]) || '#8A93A6';

  /* ---------- local home ---------- */
  const LS = 'cairn.v1.', OLD_LS = 'docket.v1.', COLLS = ['tasks', 'events', 'series', 'mail', 'news', 'alerts', 'inbox', 'config', 'meta', 'stats'];
  /* data saved under the app's earlier name is carried over once, then left alone */
  try { if (!COLLS.some((c) => localStorage.getItem(LS + c)) && COLLS.some((c) => localStorage.getItem(OLD_LS + c))) for (const c of COLLS) { const v = localStorage.getItem(OLD_LS + c); if (v) localStorage.setItem(LS + c, v); } } catch (e) { /* storage off */ }
  const local = {
    data: {},
    /* text that cannot be read is put aside under another name before anything is written over it */
    load() { for (const c of COLLS) { let raw = null; try { raw = localStorage.getItem(LS + c); this.data[c] = JSON.parse(raw || '{}') || {}; } catch (e) { this.data[c] = {}; if (raw) { try { localStorage.setItem('cairn.broken.' + c, raw); } catch (e2) { /* no room for the copy */ } } } } },
    split(path) { const i = path.indexOf('/'); return [path.slice(0, i), path.slice(i + 1)]; },
    /* A change is stored whole or not at all. When the device refuses it (storage full or turned off) the change is taken back,
       so the screen never shows something that would be gone at the next start. edit() may replace documents, not change them in place. */
    write(cols, edit) {
      const old = {}, done = []; for (const c of cols) { old[c] = this.data[c] || {}; this.data[c] = Object.assign({}, old[c]); }
      try { edit(this.data); for (const c of cols) { localStorage.setItem(LS + c, JSON.stringify(this.data[c] || {})); done.push(c); } } catch (e) {
        for (const c of cols) this.data[c] = old[c]; for (const c of done) { try { localStorage.setItem(LS + c, JSON.stringify(old[c])); } catch (e2) { /* the old text fitted before, so it fits again */ } }
        pull(); const err = new Error('This device did not store the change'); err.code = 'full'; throw err;
      }
      pull();
    },
    async set(path, doc) { const [c, id] = this.split(path); this.write([c], (d) => { d[c][id] = JSON.parse(JSON.stringify(doc)); }); },
    async update(path, patch) { const [c, id] = this.split(path); if (!(this.data[c] || {})[id]) throw new Error('missing ' + path); this.write([c], (d) => { d[c][id] = Object.assign({}, d[c][id], JSON.parse(JSON.stringify(patch))); }); },
    async del(path) { const [c, id] = this.split(path); if ((this.data[c] || {})[id]) this.write([c], (d) => { delete d[c][id]; }); },
    async all() { return JSON.parse(JSON.stringify(this.data)); },
    /* many small changes, stored together */
    async many(list) { const hit = {}; for (const [path] of list) hit[this.split(path)[0]] = 1; this.write(Object.keys(hit), (d) => { for (const [path, patch] of list) { const [c, id] = this.split(path); if (d[c][id]) d[c][id] = Object.assign({}, d[c][id], JSON.parse(JSON.stringify(patch))); } }); },
  };
  /* a second window on the same device: what one saves, the other picks up at once, so neither writes over the other */
  window.addEventListener('storage', (ev) => { if (S.mode !== 'local') return; if (ev.key === null) { local.load(); pull(); return; } const c = String(ev.key).indexOf(LS) === 0 ? ev.key.slice(LS.length) : ''; if (!COLLS.includes(c)) return; try { local.data[c] = JSON.parse(ev.newValue || '{}') || {}; } catch (e) { return; } pull(); });
  function pull() { /* local home -> state */
    const g = (c) => local.data[c] || {}, list = (c) => Object.keys(g(c)).map((id) => ({ id, data: g(c)[id] || {} }));
    S.ws = readWs(g('config').workspace); zone(); readT(list('tasks')); readE(list('events'));
    S.series = list('series').map((x) => Object.assign({ active: false, suggested: false }, x.data, { id: x.id }));
    S.mailDocs = list('mail').map((x) => Object.assign({}, x.data, { id: x.id }));
    S.news = list('news').map((x) => Object.assign({}, x.data, { id: x.id }));
    S.alerts = list('alerts').map((x) => Object.assign({ status: 'open' }, x.data, { id: x.id }));
    S.inbox = list('inbox').map((x) => Object.assign({}, x.data, { id: x.id }));
    const cfg = g('config'), meta = g('meta');
    S.app = cfg.app || null; S.catsDoc = cfg.categories || null; S.rulesDoc = cfg.rules || null; S.rules = arr(cfg.rules && cfg.rules.items);
    S.holDoc = cfg.holidays || null; S.holidays = arr(cfg.holidays && cfg.holidays.items); S.wsLoaded = true; S.logo = cfg.logo || null; S.weather = meta.weather || null; S.release = meta.release || null;
    S.review = meta.review || null; S.deleted = meta.deleted || null; S.refresh = meta.refresh || null; S.stats = g('stats').weeks || null;
    emit();
  }

  /* ---------- claude home ---------- */
  let cdb = null; const ears = []; /* what this page listens to */ const raw = {}; /* the documents as they are stored, for the copy on the phone (61-sync.js) */
  const remote = {
    set: (path, doc) => cdb.doc(path).set(doc), update: (path, patch) => cdb.doc(path).update(patch), del: (path) => cdb.doc(path).delete(),
    async many(list) { for (const [path, patch] of list) await cdb.doc(path).update(patch); },
    async all() { const out = {}; for (const c of COLLS) { const s = await cdb.collection(c).get(); out[c] = {}; for (const d of s.docs) out[c][d.id] = d.data(); } return out; },
  };
  function listen() {
    const fail = (what) => (e) => { if (e && e.code === 'revoked') { S.mode = 'none'; S.err = 'Access to the tracker database was removed.'; emit(); } else if (what === 'tasks' && !S.ready) away(true); else D.toast && D.toast('Could not load ' + what + '. Reopen the page to retry.', null, true); };
    const coll = (name, fn) => ears.push(cdb.collection(name).onSnapshot((s) => { const L = s.docs.map((d) => ({ id: d.id, data: d.data() || {} })); raw[name] = {}; for (const x of L) raw[name][x.id] = x.data; fn(L); S.loaded[name] = true; if (S.loaded.tasks) { S.ready = true; S.away = false; } emit(); }, fail(name)));
    const one = (path, fn) => ears.push(cdb.doc(path).onSnapshot((s) => { const d = s.exists ? s.data() : null, [c, id] = local.split(path); raw[c] = Object.assign({}, raw[c]); if (d) raw[c][id] = d; else delete raw[c][id]; fn(d); S.loaded[path] = true; emit(); }, fail(path)));
    coll('tasks', readT); coll('events', readE);
    coll('series', (a) => { S.series = a.map((x) => Object.assign({ active: false, suggested: false }, x.data, { id: x.id })); });
    coll('mail', (a) => { S.mailDocs = a.map((x) => Object.assign({}, x.data, { id: x.id })); });
    coll('news', (a) => { S.news = a.map((x) => Object.assign({}, x.data, { id: x.id })); });
    coll('alerts', (a) => { S.alerts = a.map((x) => Object.assign({ status: 'open' }, x.data, { id: x.id })); });
    coll('inbox', (a) => { S.inbox = a.map((x) => Object.assign({}, x.data, { id: x.id })); });
    one('config/rules', (d) => { S.rulesDoc = d; S.rules = arr(d && d.items); });
    one('config/app', (d) => { S.app = d; });
    one('config/categories', (d) => { S.catsDoc = d; });
    one('config/holidays', (d) => { S.holDoc = d; S.holidays = arr(d && d.items); });
    one('config/workspace', (d) => { S.ws = readWs(d); S.wsLoaded = true; });
    one('config/logo', (d) => { S.logo = d; });
    one('meta/deleted', (d) => { S.deleted = d; });
    one('stats/weeks', (d) => { S.stats = d; });
    /* a run writes here every few minutes: only its bar is drawn again (30-ui), so a half-typed note stays where it is */
    ears.push(cdb.doc('meta/refresh').onSnapshot((s) => { const was = S.loaded['meta/refresh'] && S.loaded['config/app']; S.refresh = s.exists ? s.data() : null; S.loaded['meta/refresh'] = true; if (was && D.onRun && !D.ownProcedure()) D.onRun(); else emit(); }, fail('meta/refresh')));
    one('meta/weather', (d) => { S.weather = d; });
    one('meta/release', (d) => { S.release = d; });
    one('meta/review', (d) => { const prev = S.review; S.review = d; if (prev && d && d.at && d.at !== prev.at && D.toast) D.toast((D.ownProcedure && D.ownProcedure() ? 'Claude finished a refresh at ' : 'Claude finished collecting at ') + D.hmOf(d.at) + '.'); });
  }

  const home = () => (S.mode === 'claude' ? remote : local);
  D.db = {
    set: (path, doc) => home().set(path, doc), update: (path, patch) => home().update(path, patch), del: (path) => home().del(path), all: () => home().all(), many: (list) => home().many(list),
    /* the document as it is now, not as this page last saw it; null when it is not there */
    get: async (path) => { if (S.mode === 'claude') { const s = await cdb.doc(path).get(); return s.exists ? s.data() : null; } const [c, id] = local.split(path); return (local.data[c] || {})[id] || null; },
    /* only when it is not there: what this page shows may be older than what another device saved a moment ago */
    create: async (path, doc) => { if (S.mode === 'claude') { if ((await cdb.doc(path).get()).exists) return false; } else { const [c, id] = local.split(path); if ((local.data[c] || {})[id]) return false; } await home().set(path, doc); return true; },
  };

  /* for the sync: every document as it is stored, by collection; and writing what the other side says, without calling it the owner's change here.
     list: [path, document or null]. del: [paths, time] that were deleted there, back: paths that were brought back */
  D.db.raw = () => (S.mode === 'claude' ? raw : local.data);
  D.db.take = async function (list, del, back) {
    const gone = (d) => { let n = d || {}; for (const [paths, at] of del || []) n = M.bury(n, paths, at); return back && back.length ? M.unbury(n, back) : n; };
    if (S.mode !== 'claude') { const cols = Array.from(new Set(list.map((x) => local.split(x[0])[0]).concat('meta'))); local.write(cols, (d) => { for (const [path, doc] of list) { const [c, id] = local.split(path); if (doc) d[c][id] = JSON.parse(JSON.stringify(doc)); else delete d[c][id]; } if ((del && del.length) || (back && back.length)) d.meta.deleted = gone(d.meta.deleted); }); return; }
    if ((del && del.length) || (back && back.length)) await editDel(gone);
    for (const [path, doc] of list) {
      const [c, id] = local.split(path), was = (raw[c] || {})[id]; if (!doc) { await remote.del(path); continue; } if (!was) { await D.db.create(path, doc); continue; }
      const p = M.sync.patch(doc, was);
      if (Object.keys(p).length) await remote.update(path, p);
    }
  };
  D.synced = () => S.mode === 'local' && !!prefs.sync; D.syncOn = () => D.synced() || !!(S.mode === 'claude' && S.app && S.app.sync && S.app.sync.id);

  /* Inside Claude the tracker is the database there and nothing else. When it does not answer, the page says so and goes on asking: a copy on this device or
     the first questions would make a second, empty DueDesk beside the real one. S.away: shown in the place of the lists (30-ui) */
  const inClaude = () => !!(window.claude && typeof window.claude.use === 'function'), ask = (name) => { try { return Promise.resolve(window.claude.use(name)); } catch (e) { return Promise.reject(e); } }, inTime = (p, ms) => Promise.race([Promise.resolve(p), new Promise((r) => setTimeout(() => r(undefined), ms))]);
  const away = (on) => { if (!S.ready && S.away !== on) { S.away = on; emit(); } }, WAIT = 10000, AGAIN = 15000; let round = 0;
  D.reach = function () {
    const n = ++round, next = () => { if (S.ready || n !== round) return; away(true); setTimeout(() => { if (!S.ready && n === round) D.reach(); }, AGAIN); };
    if (cdb) { for (const off of ears.splice(0)) if (typeof off === 'function') try { off(); } catch (e) { /* it was closed already */ } listen(); setTimeout(next, WAIT); return; }
    let said = false; const no = () => { if (!said && !cdb) { said = true; next(); } }; setTimeout(no, WAIT);
    ask('db').then((db) => { if (cdb) return; if (!db) { no(); return; } cdb = db; S.mode = 'claude'; abilities(); D.reach(); }, no); /* an answer that comes late counts too */
  };
  /* what else this page may do in Claude: each is asked for by itself, so that one which never answers holds up nothing */
  const abilities = function () {
    const set = (k) => (x) => { S[k] = x || null; emit(); }; for (const k of ['mcp', 'downloads', 'desktop']) ask(k).then(set(k), () => set(k)(null));
    ask('user').then(async (u) => { if (!u) return; const try2 = (f) => { try { return inTime(f(), WAIT).catch(() => undefined); } catch (e) { return undefined; } }, [can, own] = await Promise.all([try2(() => u.can('data.write')), try2(() => u.isOwner())]); if (own !== undefined) S.own = !!own; S.canWrite = own || can !== false; emit(); }).catch(() => { /* keep what is there */ });
  };

  D.boot = async function () {
    derive(); if (inClaude()) { D.reach(); return; }
    local.load(); S.mode = 'local'; S.ready = true; pull();
    /* mail summaries are kept 30 days and newsletters 7, the same as in Claude; mail that an open task points at stays */
    if (!prefs.sync) try { const old = D.merge.stale(local.data, D.TODAY); if (old.length) local.write(['mail', 'news'], (d) => { for (const p of old) { const [c, id] = local.split(p); delete d[c][id]; } }); } catch (e) { /* it is tried again at the next start */ }
  };

  /* ---------- writes, each with undo ---------- */
  const M = D.merge;
  const guard = () => { if (inClaude() && S.mode !== 'claude') { D.toast(S.err || 'Your DueDesk does not answer yet, so nothing was changed.', null, true); return false; } if (!S.canWrite) { D.toast('You can view this tracker but not change it.', null, true); return false; } return true; };
  const failed = (e) => { console.error(e); D.toast(e && e.code === 'full' ? 'That change was not saved: the storage of this device is full or turned off. Settings, Data and backup shows how to free some space.' : 'That change was not saved. Check the connection and try again.', null, true); return false; };
  /* a document that did not load must not be written: what is on screen are only the defaults, and they would take the place of the owner's own */
  const loaded = (...paths) => {
    if (D.synced()) { D.toast('This phone follows your DueDesk in Claude. Change it there, and it comes to this phone by itself.', null, true); return false; } if (S.mode !== 'claude' || paths.every((p) => S.loaded[p])) return true; D.toast('Your settings have not loaded yet, so nothing was changed. Close this page, open it again and try once more.', null, true); return false; };
  async function save(fn, okMsg, undo) {
    if (!guard()) return false;
    try { await fn(); if (okMsg) D.toast(okMsg, undo || null); return true; } catch (e) { return failed(e); }
  }
  /* Every change made here is the owner's word: the time goes on the document and on each field, and no refresh or import writes over it (05-merge). */
  /* Two copies in step compare times. A change made on top of another one is the later one, also when that one came from a device whose clock is ahead */
  const after = (doc) => { const t = D.syncOn() ? M.sync.last(doc || {}) : 0; return t > D.now() ? D.isoOf(t + 1000) : D.nowISO(); };
  const stamp = (doc, p) => { const at = after(doc); return Object.assign({}, p, { me_at: at, mine: M.mark(doc, Object.keys(p), at) }); };
  /* Undo takes back that one change and nothing newer. was: the document before it; wrote: the fields it set; live: the document now.
     A field that was changed again since then stays, and of the notes only the added one goes. live may still be the document before the
     change, when Undo is pressed before the database has shown it: that counts as not changed again. The mark goes with the value, so a change taken
     back leaves no claim on the field ('' is no claim; the database merges maps, so leaving it out would not remove it). Null when nothing is left to undo. */
  const isEq = (a, b) => M.util.same(a === undefined || a === null ? '' : a, b === undefined || b === null ? '' : b);
  const back = (was, wrote, live) => {
    const p = {}, sync = D.syncOn(), off = {}, now = after(live), mine = M.mark(live, [], ''), old = M.mark(was, [], ''); let n = 0;
    for (const k of Object.keys(wrote)) {
      if (k === 'log') { const had = new Set(arr(was.log).map(M.lineKey)), mineNow = new Set(arr(wrote.log).map(M.lineKey).filter((x) => !had.has(x))), log = arr(live.log).filter((l) => !mineNow.has(M.lineKey(l))); if (log.length === arr(live.log).length && !isEq(live.log, was.log)) continue; p.log = log; n++; if (sync) p.cut = arr(live.cut).concat(Array.from(mineNow)).slice(-60); if (isEq(log, was.log)) mine.log = old.log || ''; continue; }
      if (!isEq(live[k], wrote[k]) && !isEq(live[k], was[k])) continue; p[k] = was[k] === undefined ? '' : was[k]; n++; mine[k] = old[k] || ''; if (sync) off[k] = now; /* the other copy has seen the change, so it has to see that it was taken back */
    }
    const at = Object.keys(mine).map((k) => mine[k]).concat([was.me_at]).filter((x) => typeof x === 'string' && x).sort().pop();
    return n ? Object.assign(p, { mine, me_at: at || '' }, Object.keys(off).length ? { void: Object.assign({}, live.void, off) } : {}) : null;
  };
  const LISTS = { tasks: 'tasks', events: 'events', alerts: 'alerts', series: 'series' }, liveOf = (coll, id, was) => S[LISTS[coll]].find((x) => x.id === id) || was;
  const LATER = 'You changed that again after this, so it stays as it is.';
  const bare = (o) => { const c = Object.assign({}, o); delete c.id; return c; };
  const own = (doc) => { const at = D.nowISO(), f = Object.keys(doc).filter((k) => { const v = doc[k]; return v !== '' && v != null && v !== false && !(Array.isArray(v) && !v.length); }); return { me_at: at, mine: M.mark({}, f, at) }; };
  /* What the owner deletes or renames is remembered in meta/deleted, so neither a refresh nor an old file brings it back. */
  const readDel = async () => { if (S.mode === 'claude') { try { const s = await cdb.doc('meta/deleted').get(); return s.exists ? s.data() : {}; } catch (e) { if (!S.loaded['meta/deleted']) throw e; return S.deleted || {}; } } return (local.data.meta || {}).deleted || {}; };
  /* The list is read, changed and written back whole, so a second change waits for the one before it: two deletions close together would else leave one mark. It does not wait for ever */
  let delQ = Promise.resolve(); const editDel = (fn) => (delQ = Promise.race([delQ.catch(() => {}), new Promise((r) => setTimeout(r, 1e4))]).then(async () => { const cur = await readDel(), next = fn(cur); if (!M.util.same(cur, next)) await D.db.set('meta/deleted', next); }));
  /* is this item of the store sample data? And is there anything here that is not? */
  const serOf = (s) => S.series.find((r) => r.id === s || r.key === s), COLL_OF = { tasks: 'tasks', events: 'events', series: 'series', mail: 'mailDocs', news: 'news', alerts: 'alerts' };
  D.isDemo = (c, x) => !!x && M.isSample(c, x.id, x, serOf);
  D.hasOwn = () => Object.keys(COLL_OF).some((c) => S[COLL_OF[c]].some((x) => !D.isDemo(c, x))) || !!(S.review && !S.review.demo);
  const bury = (paths) => { const L = paths.filter((p) => { const i = p.indexOf('/'), c = p.slice(0, i), id = p.slice(i + 1); return !M.isSample(c, id, (S[COLL_OF[c]] || []).find((x) => x.id === id), serOf); }); return L.length ? editDel((d) => M.bury(d, L, D.nowISO())) : Promise.resolve(); };
  const unbury = (paths) => editDel((d) => M.unbury(d, paths));
  /* brought back after a deletion: while two copies are in step it needs a time after that deletion, else the other copy deletes it again */
  const again = (doc) => (D.syncOn() ? Object.assign({}, doc, { me_at: D.isoOf(Math.max(D.now() + 1000, M.sync.last(doc) + 2000)) }) : doc), drop = async (path) => { if (D.syncOn()) await bury([path]); await D.db.del(path); };
  const A = (D.act = {});
  /* the first due date is remembered when a date is pushed back, so the score cannot be improved by moving dates */
  const keepDue = (t, patch) => (patch.due !== undefined && t.due && !t.due0 && (!patch.due || patch.due > t.due) ? Object.assign({ due0: t.due }, patch) : patch);
  A.wrote = (t, patch) => keepDue(t, patch);
  /* inside Claude the data shows a saved change a moment later; the score in the message counts it at once */
  const shownDone = (id) => { const live = S.tasks.find((x) => x.id === id); if (live && live.status !== 'done') { live.status = 'done'; live.closed = D.TODAY; } };
  /* The checklist and the notes are lists, stored whole. Inside Claude a saved change shows in the data a moment later, so a second quick change
     has to build on what was sent, not on what is on screen: else the first one would be lost. An entry goes once the data shows it, or 5 seconds after it was stored. */
  const SENT = ['subs', 'log'], sent = {}; let sentN = 0;
  const sentOf = (id, f, live) => { const k = id + '|' + f, s = sent[k]; if (s && (M.util.same(arr(live[f]), arr(s.v)) || (s.done && Date.now() - s.done > 5000))) delete sent[k]; return sent[k] || null; };
  A.listNow = (t, f) => { const live = S.tasks.find((x) => x.id === t.id) || t, s = sentOf(t.id, f, live); return !s ? arr(live[f]) : f === 'log' ? M.joinLog(s.v, live[f]) : arr(s.v); };
  const send = async (id, patch, go) => { const keys = SENT.filter((f) => patch[f] !== undefined).map((f) => { const k = id + '|' + f; sent[k] = { v: patch[f], n: ++sentN, done: 0 }; return [k, sentN]; }), end = (fn) => { for (const [k, n] of keys) if (sent[k] && sent[k].n === n) fn(k); }; let ok = false; try { ok = await go(); } finally { end((k) => { if (ok) sent[k].done = Date.now(); else delete sent[k]; }); } return ok; };
  const asSent = (t) => Object.assign({}, t, { log: A.listNow(t, 'log'), subs: A.listNow(t, 'subs') });
  /* one change to many tasks, one message, one undo */
  A.patchMany = async (ts, patch, msg) => {
    if (!guard() || !ts.length) return false;
    const next = ts.map((t) => ['tasks/' + t.id, stamp(t, keepDue(t, patch))]), was = ts.map((t) => [Object.assign({}, t), keepDue(t, patch)]);
    try { if (patch.status === 'done' && D.scoreBefore) D.scoreBefore(); await D.db.many(next); if (patch.status === 'done') { for (const t of ts) shownDone(t.id); msg = await cheer(msg); } D.toast(msg, async () => { try { const prev = was.map(([t, wrote]) => ['tasks/' + t.id, back(t, wrote, liveOf('tasks', t.id, t))]).filter((x) => x[1]); await D.db.many(prev); D.toast(prev.length ? 'Undone' : LATER); } catch (e) { D.toast('The undo did not finish. Check the tasks.', null, true); } }); return true; }
    catch (e) { if (e && e.code === 'full') return failed(e); console.error(e); D.toast('Some of those changes were not saved. Check the connection and try again.', null, true); return false; }
  };
  /* take one change back. was: a copy from before it; wrote: the fields it set */
  A.putBack = (coll, was, wrote, msg) => { const now = liveOf(coll, was.id, was), p = back(was, wrote, coll === 'tasks' ? asSent(now) : now); if (!p) { D.toast(LATER); return Promise.resolve(false); } const go = () => save(() => D.db.update(coll + '/' + was.id, p), msg); return coll === 'tasks' ? send(was.id, p, go) : go(); };
  A.patchTask = (t, patch, msg, noUndo) => { patch = noUndo ? patch : keepDue(t, patch); const was = Object.assign({}, t); return send(t.id, patch, () => save(() => D.db.update('tasks/' + t.id, stamp(t, patch)), msg, noUndo ? null : () => A.putBack('tasks', was, patch, 'Undone'))); };
  /* finishing a task says what it did for the score, in the same small message */
  const cheer = async (msg) => { await Promise.resolve(); const x = D.cheerText ? D.cheerText() : ''; return x ? (msg === 'Marked complete' ? 'Done. ' : msg + '. ') + x : msg; };
  A.done = async (t) => {
    if (D.guideDone) D.guideDone('done'); if (D.scoreBefore) D.scoreBefore();
    const patch = { status: 'done', closed: D.TODAY, closed_by: 'me', snooze: '', hint: '' }, was = Object.assign({}, t), ok = await save(() => D.db.update('tasks/' + t.id, stamp(t, patch)), '');
    if (ok) { shownDone(t.id); D.toast(await cheer('Marked complete'), () => A.putBack('tasks', was, patch, 'Undone')); }
    return ok;
  };
  A.reopen = (t) => A.patchTask(t, { status: 'open', closed: '', closed_by: '' }, 'Reopened');
  A.snooze = (t, date) => A.patchTask(t, { snooze: date || '' }, date ? 'Snoozed until ' + D.pretty(date) : 'Snooze cleared');
  /* the owner's notes are all kept; only very old automatic lines make room */
  A.note = (t, text) => { text = clean(text); if (!text) return Promise.resolve(false); const cur = asSent(t); return A.patchTask(cur, { log: M.trimLog(cur.log.concat([{ d: D.nowISO(), t: text, by: 'me' }])) }, 'Note added'); };
  /* a task that came from mail, a routine, a return or an event keeps a closed record; one the owner typed goes, and is remembered as deleted */
  D.keepsRecord = (t) => t.source !== 'mine' || !!clean(t.series) || !!clean(t.event) || arr(t.mail).length > 0 || S.mailRows.some((r) => r.task === t.id);
  A.delTask = (t) => {
    if (D.keepsRecord(t)) return A.patchTask(t, { status: 'dropped', closed: D.TODAY, closed_by: 'me', snooze: '', hint: '' }, 'Task removed. It will not come back.');
    const was = bare(t), path = 'tasks/' + t.id;
    return save(async () => { await bury([path]); await D.db.del(path); }, 'Task deleted', () => save(async () => { await D.db.set(path, again(was)); await unbury([path]); }, 'Task restored'));
  };
  A.addTask = (f, msg, onUndo) => {
    const id = uid('M'), path = 'tasks/' + id;
    const doc = Object.assign({ title: '', source: 'mine', area: D.ui && D.ui.space !== 'All' ? D.ui.space : (S.spaces[0] && S.spaces[0].id) || '', kind: 'action', status: 'open', priority: D.PR[prefs.newPri] != null ? prefs.newPri : 'Normal', opens: '', due: prefs.newDue === 'today' ? D.TODAY : prefs.newDue === 'tomorrow' ? D.addDays(D.TODAY, 1) : '', deadline: '', period: '', series: '', key: '', who: '', next: '', log: [], mail: [], subs: [], link: '', pin: false, opened: D.TODAY, closed: '', closed_by: '', snooze: '', hint: '', cat: '', quad: '', bin: '', event: '', claude_at: '' }, f, own(f));
    if (!doc.cat) doc.cat = D.guessCat ? D.guessCat(doc.title) : '';
    if (!doc.key) doc.key = 'm-' + D.lc(doc.title).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48);
    if (D.guideDone) D.guideDone('add');
    return save(() => D.db.set(path, doc), msg || 'Task added', () => save(async () => { await drop(path); if (onUndo) await onUndo(); }, 'Removed')).then((ok) => (ok ? id : null));
  };
  A.patchEvent = (e, patch, msg, noUndo) => save(() => D.db.update('events/' + e.id, stamp(e, patch)), msg, noUndo ? null : () => A.putBack('events', e, patch, 'Undone'));
  A.addEvent = (f) => { const id = uid('E'); const doc = Object.assign({ title: '', date: '', start: '', end: '', all_day: true, kind: 'event', ecat: '', area: D.ui && D.ui.space !== 'All' ? D.ui.space : (S.spaces[0] && S.spaces[0].id) || '', source: 'mine', cal: '', where: '', link: '', gcal_link: '', who: '', rsvp: '', status: 'confirmed', priority: 'Normal', task: '', merged: false, series: '', note: '', quad: '', log: [], gids: [], claude_at: '' }, f, own(f)); return save(() => D.db.set('events/' + id, doc), 'Event added', () => save(() => drop('events/' + id), 'Removed')).then((ok) => (ok ? id : null)); };
  A.delEvent = (e) => { const was = bare(e), path = 'events/' + e.id, all = [path].concat(arr(e.gids).map((g) => 'gid/' + g)); return save(async () => { await bury(all); await D.db.del(path); }, 'Event deleted', () => save(async () => { await D.db.set(path, again(was)); await unbury(all); }, 'Event restored')); };
  A.patchAlert = (a, patch, msg) => save(() => D.db.update('alerts/' + a.id, stamp(a, patch)), msg, () => A.putBack('alerts', a, patch, 'Undone'));
  A.patchMailRow = (row, patch, msg) => {
    const live = () => S.mailDocs.find((d) => d.id === row.docId), doc = live(); if (!doc) return Promise.resolve(false); const at = after(arr(doc.rows).find((r) => r.id === row.id));
    /* a day saved by 3.0 has one time for all its rows: each row gets it, then the changed one gets its own marks */
    const old = !M.util.isObj(doc.mine) && doc.me_at, r0 = arr(doc.rows).find((r) => r.id === row.id) || {}, was = old && !M.util.isObj(r0.mine) ? Object.assign({}, r0, { mine: { '*': old } }) : r0, put = (fn) => { const d = live() || doc; return { me_at: at, mine: M.util.isObj(d.mine) ? d.mine : {}, rows: arr(d.rows).map((r) => { const x = old && !M.util.isObj(r.mine) ? Object.assign({}, r, { mine: { '*': old } }) : r; return x.id === row.id ? fn(x) : x; }) }; };
    return save(() => D.db.update('mail/' + doc.id, put((r) => Object.assign({}, r, patch, { mine: M.mark(r, Object.keys(patch), at) }))), msg, () => A.unpatchMailRow(row, was, patch, 'Undone'));
  };
  A.unpatchMailRow = (row, was, wrote, msg) => { const doc = S.mailDocs.find((d) => d.id === row.docId), live = doc && arr(doc.rows).find((r) => r.id === row.id), p = live && back(was, Array.isArray(wrote) ? Object.fromEntries(wrote.map((k) => [k, live[k]])) : wrote, live); if (!doc) return Promise.resolve(false); if (!p) { D.toast(LATER); return Promise.resolve(false); } delete p.me_at; for (const k of Object.keys(p.mine)) if (!p.mine[k]) delete p.mine[k]; return save(() => D.db.update('mail/' + doc.id, { rows: arr(doc.rows).map((r) => (r.id === row.id ? Object.assign({}, r, p) : r)) }), msg); };
  A.patchSeries = (r, patch, msg) => save(() => D.db.update('series/' + r.id, stamp(r, patch)), msg);
  A.addSeries = (f) => { const id = D.lc(f.title).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').replace(/^demo-/, 'my-demo-').slice(0, 40) || uid('s'); /* an id that begins with demo- is sample data to 3.8.2 */ const sid = S.series.some((x) => x.id === id) || M.isGone(S.deleted, 'series/' + id) ? id + '-' + Date.now().toString(36) : id; return save(() => D.db.set('series/' + sid, Object.assign({ key: sid, active: true, suggested: false, last_done: '', cadence: 'weekly', open_dow: 1, due_dow: 5, open_day: 1, due_day: 5, covers: 'closed', weekend: 'prior', area: '', cat: '', priority: 'Normal', who: '', note: '', match: '' }, f, own(Object.assign({ active: true }, f)))), 'Routine added'); };
  A.delSeries = (r) => { const was = bare(r), path = 'series/' + r.id, all = r.key && r.key !== r.id ? [path, 'series/' + r.key] : [path]; return save(async () => { await bury(all); await D.db.del(path); }, r.suggested && !r.active ? 'It will not be suggested again' : 'Routine deleted', () => save(async () => { await D.db.set(path, again(was)); await unbury(all); }, 'Routine restored')); };
  const goneNow = (was, now) => ({ out: was.filter((x) => x && !now.includes(x)), back: now.filter((x) => x && !was.includes(x)) });
  /* a list in the settings: the screen follows at once, so the next change starts from this one, and goes back when it could not be stored */
  const showList = async (docK, listK, next, go) => { const was = S[docK], wasL = listK && S[listK]; S[docK] = next; if (listK) S[listK] = arr(next.items); emit(); const r = { stored: false }, ok = await go(r); if (!r.stored && S[docK] === next) { S[docK] = was; if (listK) S[listK] = wasL; emit(); } return ok; };
  A.saveRules = (items, msg, undo) => { if (!guard() || !loaded('config/rules')) return Promise.resolve(false); const n = (L) => arr(L).map((r) => M.util.norm(r && r.text)), g = goneNow(n(S.rules), n(items)), next = Object.assign({}, S.rulesDoc || {}, { items }); return showList('rulesDoc', 'rules', next, (r) => save(async () => { await D.db.set('config/rules', next); r.stored = true; await editDel((d) => M.unbury(g.out.length ? M.bury(d, g.out.map((x) => 'rules/' + x), D.nowISO()) : d, g.back.map((x) => 'rules/' + x))); }, msg || 'Rules saved', undo)); };
  A.tell = (text) => { const id = uid('I'); return save(() => D.db.set('inbox/' + id, { text: clean(text), at: D.nowISO(), target: '', status: 'new', reply: '', replied_at: '' }), S.mode === 'claude' || D.synced() ? 'Sent. Claude reads it at the next refresh.' : 'Saved. It goes to Claude with the next file you save for it.'); };
  A.untell = (m) => save(async () => { await bury(['inbox/' + m.id]); await D.db.del('inbox/' + m.id); }, 'Message withdrawn');
  /* "alias" remembers a new name, so mail that still uses the old one lands in the right place; a name that is used again loses its alias */
  const noAlias = (d, keys) => { const al = Object.assign({}, d.alias); let n = 0; for (const k of keys) if (al[k] !== undefined) { delete al[k]; n++; } return n ? Object.assign({}, d, { alias: al }) : d; };
  const setAlias = (kind, from, to) => editDel((d) => Object.assign({}, noAlias(d, [kind + '/' + to]), { alias: Object.assign({}, noAlias(d, [kind + '/' + to]).alias, { [kind + '/' + from]: to || '' }) }));
  /* working days, holidays, the time zone and the first day of the week move the coming dates of the routines, also those a collection opens tasks from */
  const newDates = () => { setTimeout(() => { if (D.runRoutines && S.ready && !(D.linked && D.linked()) && !D.synced()) D.runRoutines(); }, 0); };
  /* the screen follows at once, and goes back when the change could not be stored */
  A.saveWs = async (patch, msg) => {
    if (!guard() || !loaded('config/workspace')) { emit(); return false; } const was = S.ws, next = Object.assign({}, S.ws, patch, { v: WS_V }), shown = readWs(next); S.ws = shown; emit(); let stored = false;
    const days = ['workdays', 'tz', 'weekStart'].some((k) => patch[k] !== undefined && !M.util.same(was[k], shown[k]));
    const ok = await save(async () => { await D.db.set('config/workspace', next); stored = true; if (days) newDates(); if (patch.spaces && S.deleted && S.deleted.alias) await editDel((d) => noAlias(d, arr(patch.spaces).map((x) => 'space/' + x.id))); }, msg || '');
    if (!stored && S.ws === shown) { S.ws = was; emit(); } return ok;
  };
  A.saveCats = (items, msg) => { if (!guard() || !loaded('config/categories')) return Promise.resolve(false); const n = (L) => arr(L).map((c) => M.util.norm(c && c.name)), g = goneNow(n(S.catsDoc && S.catsDoc.items), n(items)), next = Object.assign({}, S.catsDoc || {}, { items, updated: D.TODAY }); return showList('catsDoc', '', next, (r) => save(async () => { await D.db.set('config/categories', next); r.stored = true; await editDel((d) => noAlias(M.unbury(g.out.length ? M.bury(d, g.out.map((x) => 'cats/' + x), D.nowISO()) : d, g.back.map((x) => 'cats/' + x)), items.map((c) => 'cat/' + c.name))); }, msg == null ? 'Categories saved' : msg)); };
  /* A category or a space changes its name, joins another or goes away ("to" empty): everything that names it follows. */
  const swapIn = (list, from, to) => { const out = []; for (const x of arr(list)) { const y = x === from ? to : x; if (y && !out.includes(y)) out.push(y); } return out; };
  /* The connection can drop half-way. The new name is remembered first, and the old one leaves its list last, so doing the same again finishes it.
     Returns how many tasks moved, or -1 when it stopped */
  const stopped = (e) => { console.error(e); D.toast(e && e.code === 'full' ? 'That change was not saved: the storage of this device is full or turned off. Settings, Data and backup shows how to free some space.' : 'It stopped half-way, because the connection was lost. Do the same once more: it goes on where it stopped.', null, true); return -1; }, must = async (p) => { if (!(await p)) throw new Error('not saved'); };
  A.recat = async (from, to, items) => {
    if (!guard() || !loaded('config/workspace', 'config/categories')) return -1;
    const list = [];
    for (const t of S.tasks) if (t.cat === from) list.push(['tasks/' + t.id, { cat: to }]);
    for (const r of S.series) if (r.cat === from) list.push(['series/' + r.id, { cat: to }]);
    for (const a of S.alerts) if (a.cat === from) list.push(['alerts/' + a.id, { cat: to }]);
    for (const m of S.mailDocs) if (arr(m.rows).some((r) => r.cat === from)) list.push(['mail/' + m.id, { rows: m.rows.map((r) => (r.cat === from ? Object.assign({}, r, { cat: to }) : r)) }]);
    const n = list.filter((x) => x[0].indexOf('tasks/') === 0).length, cc = Object.assign({}, S.ws.catColors);
    if (cc[from]) { if (to && !cc[to]) cc[to] = cc[from]; delete cc[from]; }
    const views = arr(S.ws.views); if (D.ui) D.ui.filt.cat = swapIn(D.ui.filt.cat, from, to);
    try { await setAlias('cat', from, to); await D.db.many(list); await must(A.saveWs({ catColors: cc, catImportant: swapIn(S.ws.catImportant, from, to), views: views.map((v) => (v.filt && arr(v.filt.cat).includes(from) ? Object.assign({}, v, { filt: Object.assign({}, v.filt, { cat: swapIn(v.filt.cat, from, to) }) }) : v)) }, '')); if (items) await must(A.saveCats(items, '')); } catch (e) { return stopped(e); }
    return n;
  };
  /* spaces: the list as it should be afterwards */
  A.respace = async (from, to, spaces) => {
    if (!guard() || !loaded('config/workspace')) return -1;
    const list = [];
    for (const [c, rows] of [['tasks', S.tasks], ['events', S.events], ['series', S.series], ['alerts', S.alerts]]) for (const x of rows) if (x.area === from) list.push([c + '/' + x.id, { area: to }]);
    for (const m of S.mailDocs) if (arr(m.rows).some((r) => r.area === from)) list.push(['mail/' + m.id, { rows: m.rows.map((r) => (r.area === from ? Object.assign({}, r, { area: to }) : r)) }]);
    const n = list.filter((x) => x[0].indexOf('tasks/') === 0).length;
    if (D.ui) { D.ui.filt.space = swapIn(D.ui.filt.space, from, to); if (D.ui.space === from) { D.ui.space = to || 'All'; D.savePrefs({ space: D.ui.space }); } }
    const views = arr(S.ws.views).map((v) => Object.assign({}, v, { space: v.space === from ? to : v.space, filt: Object.assign({}, v.filt || {}, { space: swapIn(v.filt && v.filt.space, from, to) }) }));
    const accounts = arr(S.ws.accounts).map((a) => (a && a.area === from ? Object.assign({}, a, { area: to }) : a));
    try { await setAlias('space', from, to); await D.db.many(list); await must(A.saveWs(Object.assign({ views, accounts }, spaces ? { spaces } : {}), '')); } catch (e) { return stopped(e); }
    return n;
  };
  A.saveLogo = async (doc, msg) => { if (!guard() || !loaded()) return false; const was = S.logo; S.logo = doc; emit(); const ok = await save(() => (doc ? D.db.set('config/logo', doc) : D.db.del('config/logo')), msg || ''); if (!ok && S.logo === doc) { S.logo = was; emit(); } return ok; };
  /* a holiday that is taken out is remembered, so no collection and no file puts it back */
  A.saveHolidays = (items, msg, undo) => { if (!guard() || !loaded('config/holidays')) return Promise.resolve(false); const n = (L) => arr(L).map((x) => x && x.date), g = goneNow(n(S.holidays), n(items)), next = Object.assign({}, S.holDoc || {}, { items, updated: D.TODAY }); return showList('holDoc', 'holidays', next, (r) => save(async () => { await D.db.set('config/holidays', next); r.stored = true; newDates(); await editDel((d) => M.unbury(g.out.length ? M.bury(d, g.out.map((x) => 'holidays/' + x), D.nowISO()) : d, g.back.map((x) => 'holidays/' + x))); }, msg || 'Holidays saved', undo)); };

  /* ---------- backup, import, a file for Claude ---------- */
  const isDocs = (x) => !!x && typeof x === 'object' && !Array.isArray(x), NOT_DATA = /^(procedure|helper)/;
  const dataOf = (obj) => (isDocs(obj) && isDocs(obj.data) ? obj.data : isDocs(obj) ? obj : null);
  /* A file of DueDesk holds at least one document in a place that DueDesk has. "config" is in the files of many programs, so there the name of the document counts too */
  D.isFile = (obj) => { const d = dataOf(obj), docs = (c) => (d && isDocs(d[c]) ? Object.keys(d[c]).filter((k) => isDocs(d[c][k])) : []); return !!d && ((obj.app === 'duedesk' && COLLS.some((c) => isDocs(d[c]))) || ['tasks', 'events', 'series', 'mail', 'news', 'alerts', 'inbox'].some((c) => docs(c).length) || docs('config').some((k) => ['workspace', 'categories', 'rules', 'holidays', 'additions'].includes(k))); };
  /* What of a file can come in. An id is part of a path, so it holds no slash, and a few words belong to the language of this page itself. A day that does not exist is left out and its item comes in without it; an event is nothing without its day. left says what stayed out */
  const usable = function (obj) {
    const src = dataOf(obj) || {}, data = {}, left = [], note = (d, id, v) => left.push((v ? v + ' in ' : '') + '"' + (clean(d && d.title) || id).slice(0, 60) + '"');
    for (const c of COLLS) { if (!isDocs(src[c])) continue; data[c] = {}; for (const id of Object.keys(src[c])) { const d = src[c][id]; if (!isDocs(d)) continue; if (id.includes('/') || id in {}) { note(d, id); continue; }
      const x = (data[c][id] = JSON.parse(JSON.stringify(d))); for (const k of c === 'tasks' ? DAYS : c === 'events' || c === 'alerts' ? ['date', 'due'] : []) { const v = clean(x[k]); if (!v || dayIn(v)) continue; note(d, id, v.slice(0, 30)); delete x[k]; if (c === 'events' && !dayIn(x.start)) { delete data[c][id]; break; } } } }
    return { data, left };
  };
  D.exportAll = async function (o) { let data = JSON.parse(JSON.stringify(await D.db.all())); for (const k of Object.keys(data.config || {})) if (NOT_DATA.test(k)) delete data.config[k];
    if (o && o.noDemo) {
      data = M.withoutSample(data); if (data.config && data.config.workspace) data.config.workspace.demo = false;
    }
    return { app: 'duedesk', kind: 'backup', version: 3, exported: D.nowISO(), data }; };
  /* A backup holds a whole DueDesk; an update from Claude holds only what a review found. Files from before 3.1 do not say which, but only a backup has the workspace in it. */
  D.fileKind = (obj) => { const d = dataOf(obj); if (!d) return ''; if (obj.kind === 'backup' || obj.kind === 'update') return obj.kind; if (obj.kind) return 'update'; return isDocs(d.config) && isDocs(d.config.workspace) ? 'backup' : 'update'; };
  /* what an import would do, without doing it */
  D.planImport = async function (obj) {
    if (!D.isFile(obj)) throw new Error('Not a DueDesk file'); const { data, left } = usable(obj);
    const base = await D.db.all(), P = M.plan(base, data, { kind: D.fileKind(obj), now: D.nowISO(), exported: String((obj && obj.exported) || ''), tz: D.tz }), sum = (o) => Object.keys(o).reduce((a, k) => a + o[k], 0);
    let writes = P.writes; if (S.mode === 'local') { const old = new Set(M.stale(P.data, D.TODAY)); writes = writes.filter((w) => !old.has(w.path)); }
    const isNew = (w) => w.op === 'set' && !(base[w.path.split('/')[0]] || {})[w.path.slice(w.path.indexOf('/') + 1)], added = writes.filter(isNew);
    return { writes, n: writes.length, added: added.length, updated: writes.length - added.length, tasks: added.filter((w) => w.path.indexOf('tasks/') === 0).length, same: P.stats.same, kept: P.stats.kept.length, gone: P.stats.deleted.length, joined: P.stats.joined.length, maybe: P.stats.maybe.map((x) => x.title), left, all: sum(P.stats.added) + sum(P.stats.updated) + P.stats.same };
  };
  D.importSays = (r) => (r.replaced ? plural(r.n, 'item') + ' loaded from the backup.' : r.n ? [r.added ? r.added + ' added' : '', r.updated ? r.updated + ' updated' : ''].filter(Boolean).join(', ') + '.' : 'Nothing new. Everything in this file is already here.') + (r.gone ? ' ' + plural(r.gone, 'item') + ' you deleted stayed out.' : '') + (r.kept ? ' Your own changes were kept.' : '') + (r.maybe && r.maybe.length ? ' ' + plural(r.maybe.length, 'new task') + (r.maybe.length === 1 ? ' looks' : ' look') + ' like one you had, so both are here.' : '');
  /* mode "replace" puts a backup in the place of everything here (this device only); any other mode merges, and a merge never removes anything */
  D.importAll = async function (obj, mode) {
    if (!D.isFile(obj)) throw new Error('Not a DueDesk file'); if (D.synced() && mode !== 'own') { D.toast('This phone follows your DueDesk in Claude. Import the file there.', null, true); throw new Error('This phone follows DueDesk in Claude'); }
    const was = S.mode === 'local' ? Object.assign({}, local.data) : null, undo = was ? async () => { local.write(COLLS, (d) => { for (const c of COLLS) d[c] = was[c] || {}; }); } : null;
    if (mode === 'replace' && S.mode === 'local') {
      if (D.fileKind(obj) !== 'backup') throw new Error('Only a backup can replace what is here');
      let n = 0; const next = {}, { data } = usable(obj); for (const c of COLLS) { next[c] = {}; for (const id of Object.keys(data[c] || {})) if (!(c === 'config' && NOT_DATA.test(id))) { next[c][id] = data[c][id]; n++; } }
      local.write(COLLS, (d) => { for (const c of COLLS) d[c] = next[c]; });
      return { n, added: n, updated: 0, gone: 0, kept: 0, replaced: true, undo };
    }
    const r = await D.planImport(obj);
    if (S.mode === 'local') { if (r.n) { const cols = Array.from(new Set(r.writes.map((w) => local.split(w.path)[0]))); local.write(cols, (d) => { M.apply(d, r.writes); }); } } else for (const w of r.writes) { if (w.op === 'set') await remote.set(w.path, w.data); else await remote.update(w.path, w.data); }
    return Object.assign(r, { undo });
  };
  /* The installed copy cannot be reached by Claude, so it hands over one file: what is open, what was closed lately, 30 days of mail,
     the owner's rules and messages, and the instructions Claude follows (14-procedure). The answer comes back as an update file. */
  D.fileForClaude = async function () {
    const all = M.withoutSample(await D.db.all()), T = D.TODAY, day = (x) => String(x || '').slice(0, 10), pick = (c, f) => { const o = {}; for (const id of Object.keys(all[c] || {})) if (f(all[c][id], id)) o[id] = all[c][id]; return o; }, ws = Object.assign({}, (all.config || {}).workspace);
    const cfg = {}; for (const k of ['rules', 'categories', 'holidays', 'additions']) if ((all.config || {})[k]) cfg[k] = all.config[k];
    cfg.workspace = { name: ws.name, owner: ws.owner, tz: D.tz, spaces: S.ws.spaces, accounts: S.ws.accounts, workdays: S.ws.workdays };
    if (!cfg.categories) cfg.categories = { items: S.catNames.map((n) => ({ name: n, about: S.catAbout[n] || '' })) };
    const data = { tasks: pick('tasks', (t) => (!t.status || t.status === 'open' || day(t.closed) >= D.addDays(T, -60))), events: pick('events', (e) => day(e.date || e.start) >= D.addDays(T, -7)), series: all.series || {}, mail: pick('mail', (m) => day(m.date) >= D.addDays(T, -30)), alerts: pick('alerts', (a) => a.status !== 'resolved' || day(a.date) >= D.addDays(T, -30)), inbox: all.inbox || {}, config: cfg, meta: { review: (all.meta || {}).review || {}, deleted: (all.meta || {}).deleted || {} } };
    return { app: 'duedesk', kind: 'for-claude', version: 3, exported: D.nowISO(), read_me_first: D.BY_HAND || '', data };
  };
  /* the way out when the device is full: mail summaries older than a week, except those an open task needs */
  D.freeSpace = function () { const old = M.stale(local.data, D.TODAY, 7); try { if (old.length && D.synced()) D.syncLet(old); if (old.length) local.write(['mail', 'news'], (d) => { for (const p of old) { const [c, id] = local.split(p); delete d[c][id]; } }); D.toast(old.length ? plural(old.length, 'day') + ' of older summaries removed.' : 'There is nothing older than a week to remove.'); } catch (e) { failed(e); } };
  D.wipeLocal = function () { for (const c of COLLS) { local.data[c] = {}; try { localStorage.removeItem(LS + c); } catch (e) { /* ignore */ } } pull(); };
  D.WS_D = WS_D; D.CATS_D = CATS_D;
  derive();
})();
