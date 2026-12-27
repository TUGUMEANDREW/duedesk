/* DueDesk data layer.
   Two homes for the same documents:
   - "claude": the artifact database that Claude's refresh runs write to (window.claude.use('db')).
   - "local":  this device's browser storage, for the standalone, installed and Android builds.
   Collections and field names are the ones the refresh procedure already uses, so either home can hold either data. */
(function () {
  'use strict';
  const D = window.D, { arr, clean, uid } = D;

  /* ---------- per-device preferences ---------- */
  /* storage keys keep the 2.1 name (DueDesk) so nothing has to move; the app is called DueDesk from 3.0 */
  const PREF_KEY = 'cairn.prefs', OLD_PREF_KEY = 'docket.prefs', PREF_V = 22, PREF_D = {
    v: PREF_V,
    theme: 'system', accent: '#1D4ED8', side: 'slab', density: 'roomy', font: 'figtree', fontHead: 'same', nums: 'tab', caps: true, tone: 'tint', shade: 'medium', contrast: 'strong', radius: 'soft', text: 16, motion: true, rail: false,
    /* own colours, used when a tone is set to "custom"; an empty sidebar colour follows the accent */
    lightBg: '#EEF1F8', darkBg: '#10141F', dtone: 'tint', dshade: 'dark', sideColor: '', sep: 'lines', weight: 'regular',
    tab: '', startTab: 'today', space: 'All', sub: {}, group: 'due', sort: 'smart', layout: 'list', collapsed: {}, cal: 'agenda',
    calLayers: { events: true, tasks: true, holidays: true, done: false }, doneDays: 14, upDays: 14, confirmDel: true, showMeta: true, weekRail: true,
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
  };
  /* A saved copy holds every setting, so a better default never reached people who already had the app. Once per version,
     a value still equal to the OLD default moves to the new one; anything the person chose stays. */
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
    app: null, catsDoc: null, holidays: [], rules: [], rulesDoc: null, ws: readWs(null), wsLoaded: false, review: null, refresh: null, stats: null,
    loaded: {}, logo: null, weather: null,
  });
  const subs = [];
  D.onData = (fn) => subs.push(fn);
  let emitQ = false;
  const emit = () => { if (emitQ) return; emitQ = true; Promise.resolve().then(() => { emitQ = false; derive(); for (const f of subs) { try { f(); } catch (e) { console.error(e); } } }); };

  const normTask = (id, d) => Object.assign({ title: '', source: 'mine', area: '', kind: 'action', status: 'open', priority: 'Normal', opens: '', due: '', deadline: '', period: '', series: '', key: '', who: '', next: '', opened: '', closed: '', closed_by: '', snooze: '', hint: '', cat: '', quad: '', bin: '', event: '', via: '', link: '', due0: '', pin: false, me_at: '', claude_at: '' },
    d, { id, log: arr(d.log), mail: arr(d.mail), subs: arr(d.subs).filter((x) => x && typeof x === 'object' && clean(x.t)), priority: D.PR[d.priority] != null ? d.priority : 'Normal', status: d.status === 'done' || d.status === 'dropped' ? d.status : 'open' });
  const normEvent = (id, d) => { const e = Object.assign({ title: '', date: '', start: '', end: '', all_day: false, kind: 'event', ecat: '', area: '', source: 'mine', cal: '', where: '', link: '', gcal_link: '', who: '', rsvp: '', status: 'confirmed', priority: 'Normal', task: '', merged: false, series: '', note: '', quad: '', me_at: '', claude_at: '' }, d, { id, log: arr(d.log), gids: arr(d.gids) }); if (!D.isYMD(e.date)) e.date = String(e.start || '').slice(0, 10); return e; };

  /* derived lookups, rebuilt once per data change */
  function derive() {
    const ws = S.ws;
    D.setZone(ws.tz || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC');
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
  D.workBack = (y) => { let d = y; for (let i = 0; i < 31 && !D.workday(d); i++) d = D.addDays(d, -1); return d; };
  D.workNext = (y) => { let d = y; for (let i = 0; i < 31 && !D.workday(d); i++) d = D.addDays(d, 1); return d; };
  D.workBetween = (a, b) => { let n = 0; for (let d = a; d <= b; d = D.addDays(d, 1)) if (D.workday(d)) n++; return n; };
  D.catColor = (c) => (S.catColor && S.catColor[c]) || '#8A93A6';
  D.spaceColor = (a) => (S.spaceColor && S.spaceColor[a]) || '#8A93A6';

  /* ---------- local home ---------- */
  const LS = 'cairn.v1.', OLD_LS = 'docket.v1.', COLLS = ['tasks', 'events', 'series', 'mail', 'news', 'alerts', 'inbox', 'config', 'meta', 'stats'];
  /* data saved under the app's earlier name is carried over once, then left alone */
  try { if (!COLLS.some((c) => localStorage.getItem(LS + c)) && COLLS.some((c) => localStorage.getItem(OLD_LS + c))) for (const c of COLLS) { const v = localStorage.getItem(OLD_LS + c); if (v) localStorage.setItem(LS + c, v); } } catch (e) { /* storage off */ }
  const local = {
    data: {},
    load() { for (const c of COLLS) { try { this.data[c] = JSON.parse(localStorage.getItem(LS + c) || '{}') || {}; } catch (e) { this.data[c] = {}; } } },
    save(c) { try { localStorage.setItem(LS + c, JSON.stringify(this.data[c] || {})); return true; } catch (e) { D.toast && D.toast('This device is out of storage space. Export a backup, then clear old mail in Settings.', null, true); return false; } },
    split(path) { const i = path.indexOf('/'); return [path.slice(0, i), path.slice(i + 1)]; },
    async set(path, doc) { const [c, id] = this.split(path); (this.data[c] = this.data[c] || {})[id] = JSON.parse(JSON.stringify(doc)); this.save(c); pull(); },
    async update(path, patch) { const [c, id] = this.split(path); const cur = (this.data[c] = this.data[c] || {})[id]; if (!cur) throw new Error('missing ' + path); this.data[c][id] = Object.assign({}, cur, JSON.parse(JSON.stringify(patch))); this.save(c); pull(); },
    async del(path) { const [c, id] = this.split(path); if (this.data[c]) delete this.data[c][id]; this.save(c); pull(); },
    async all() { return JSON.parse(JSON.stringify(this.data)); },
    /* many small changes, one save per collection */
    async many(list) { const hit = {}; for (const [path, patch] of list) { const [c, id] = this.split(path), cur = (this.data[c] = this.data[c] || {})[id]; if (!cur) continue; this.data[c][id] = Object.assign({}, cur, JSON.parse(JSON.stringify(patch))); hit[c] = 1; } for (const c in hit) this.save(c); pull(); },
  };
  function pull() { /* local home -> state */
    const g = (c) => local.data[c] || {}, list = (c) => Object.keys(g(c)).map((id) => ({ id, data: g(c)[id] || {} }));
    S.tasks = list('tasks').map((x) => normTask(x.id, x.data));
    S.events = list('events').map((x) => normEvent(x.id, x.data));
    S.series = list('series').map((x) => Object.assign({ active: false, suggested: false }, x.data, { id: x.id }));
    S.mailDocs = list('mail').map((x) => Object.assign({}, x.data, { id: x.id }));
    S.news = list('news').map((x) => Object.assign({}, x.data, { id: x.id }));
    S.alerts = list('alerts').map((x) => Object.assign({ status: 'open' }, x.data, { id: x.id }));
    S.inbox = list('inbox').map((x) => Object.assign({}, x.data, { id: x.id }));
    const cfg = g('config'), meta = g('meta');
    S.app = cfg.app || null; S.catsDoc = cfg.categories || null; S.rulesDoc = cfg.rules || null; S.rules = arr(cfg.rules && cfg.rules.items);
    S.holidays = arr(cfg.holidays && cfg.holidays.items); S.ws = readWs(cfg.workspace); S.wsLoaded = true; S.logo = cfg.logo || null; S.weather = meta.weather || null;
    S.review = meta.review || null; S.weather = meta.weather || null; S.refresh = meta.refresh || null; S.stats = g('stats').weeks || null;
    emit();
  }

  /* ---------- claude home ---------- */
  let cdb = null;
  const remote = {
    set: (path, doc) => cdb.doc(path).set(doc), update: (path, patch) => cdb.doc(path).update(patch), del: (path) => cdb.doc(path).delete(),
    async many(list) { for (const [path, patch] of list) await cdb.doc(path).update(patch); },
    async all() { const out = {}; for (const c of COLLS) { const s = await cdb.collection(c).get(); out[c] = {}; for (const d of s.docs) out[c][d.id] = d.data(); } return out; },
  };
  function listen() {
    const fail = (what) => (e) => { if (e && e.code === 'revoked') { S.mode = 'none'; S.err = 'Access to the tracker database was removed.'; emit(); } else D.toast && D.toast('Could not load ' + what + '. Reopen the page to retry.', null, true); };
    const coll = (name, fn) => cdb.collection(name).onSnapshot((s) => { fn(s.docs.map((d) => ({ id: d.id, data: d.data() || {} }))); S.loaded[name] = true; if (S.loaded.tasks) S.ready = true; emit(); }, fail(name));
    const one = (path, fn) => cdb.doc(path).onSnapshot((s) => { fn(s.exists ? s.data() : null); S.loaded[path] = true; emit(); }, fail(path));
    coll('tasks', (a) => { S.tasks = a.map((x) => normTask(x.id, x.data)); });
    coll('events', (a) => { S.events = a.map((x) => normEvent(x.id, x.data)); });
    coll('series', (a) => { S.series = a.map((x) => Object.assign({ active: false, suggested: false }, x.data, { id: x.id })); });
    coll('mail', (a) => { S.mailDocs = a.map((x) => Object.assign({}, x.data, { id: x.id })); });
    coll('news', (a) => { S.news = a.map((x) => Object.assign({}, x.data, { id: x.id })); });
    coll('alerts', (a) => { S.alerts = a.map((x) => Object.assign({ status: 'open' }, x.data, { id: x.id })); });
    coll('inbox', (a) => { S.inbox = a.map((x) => Object.assign({}, x.data, { id: x.id })); });
    one('config/rules', (d) => { S.rulesDoc = d; S.rules = arr(d && d.items); });
    one('config/app', (d) => { S.app = d; });
    one('config/categories', (d) => { S.catsDoc = d; });
    one('config/holidays', (d) => { S.holidays = arr(d && d.items); });
    one('config/workspace', (d) => { S.ws = readWs(d); S.wsLoaded = true; });
    one('config/logo', (d) => { S.logo = d; });
    one('meta/weather', (d) => { S.weather = d; });
    one('stats/weeks', (d) => { S.stats = d; });
    one('meta/refresh', (d) => { S.refresh = d; });
    one('meta/weather', (d) => { S.weather = d; });
    one('meta/review', (d) => { const prev = S.review; S.review = d; if (prev && d && d.at && d.at !== prev.at && D.toast) D.toast('Claude finished a refresh at ' + D.hmOf(d.at) + '.'); });
  }

  const home = () => (S.mode === 'claude' ? remote : local);
  D.db = {
    set: (path, doc) => home().set(path, doc), update: (path, patch) => home().update(path, patch), del: (path) => home().del(path), all: () => home().all(), many: (list) => home().many(list),
  };

  D.boot = async function () {
    derive();
    const inClaude = !!(window.claude && typeof window.claude.use === 'function');
    if (inClaude) {
      let db = null;
      try { db = await Promise.race([window.claude.use('db'), new Promise((r) => setTimeout(() => r(undefined), 20000))]); } catch (e) { db = null; }
      if (db) {
        cdb = db; S.mode = 'claude'; listen();
        setTimeout(() => { if (!S.ready) { S.ready = true; emit(); } }, 10000);
        try { const user = await window.claude.use('user'); if (user) { const c = await user.can('data.write'); let own = false; try { own = !!(await user.isOwner()); } catch (e2) { /* older runtime */ } S.canWrite = own || c === true ? true : c === false ? false : true; } } catch (e) { /* keep default */ }
        try { S.mcp = await window.claude.use('mcp'); } catch (e) { S.mcp = null; }
        try { S.downloads = await window.claude.use('downloads'); } catch (e) { S.downloads = null; }
        try { S.desktop = await window.claude.use('desktop'); } catch (e) { S.desktop = null; }
        emit(); return;
      }
      S.err = db === undefined ? 'The tracker database did not answer.' : 'This view is not signed in to the tracker database.';
    }
    local.load(); S.mode = 'local'; S.ready = true; pull();
  };

  /* ---------- writes, each with undo ---------- */
  const guard = () => { if (!S.canWrite) { D.toast('You can view this tracker but not change it.', null, true); return false; } return true; };
  async function save(fn, okMsg, undo) {
    if (!guard()) return false;
    try { await fn(); if (okMsg) D.toast(okMsg, undo || null); return true; } catch (e) { console.error(e); D.toast('That change was not saved. Check the connection and try again.', null, true); return false; }
  }
  const stamp = (p) => Object.assign({}, p, { me_at: D.nowISO() });
  const bare = (o) => { const c = Object.assign({}, o); delete c.id; return c; };
  const A = (D.act = {});
  /* the first due date is remembered when a date is pushed back, so the score cannot be improved by moving dates */
  const keepDue = (t, patch) => (patch.due !== undefined && t.due && !t.due0 && (!patch.due || patch.due > t.due) ? Object.assign({ due0: t.due }, patch) : patch);
  /* one change to many tasks, one message, one undo */
  A.patchMany = async (ts, patch, msg) => {
    if (!guard() || !ts.length) return false;
    const prev = ts.map((t) => { const p = {}; for (const k in keepDue(t, patch)) p[k] = t[k] === undefined ? '' : t[k]; return [t.id, p]; });
    try { if (patch.status === 'done' && D.scoreBefore) D.scoreBefore(); for (const t of ts) await D.db.update('tasks/' + t.id, stamp(keepDue(t, patch))); if (patch.status === 'done') msg = await cheer(msg); D.toast(msg, async () => { try { for (const [id, p] of prev) await D.db.update('tasks/' + id, stamp(p)); D.toast('Undone'); } catch (e) { D.toast('The undo did not finish. Check the tasks.', null, true); } }); return true; }
    catch (e) { console.error(e); D.toast('Some of those changes were not saved. Check the connection and try again.', null, true); return false; }
  };
  A.patchTask = (t, patch, msg, noUndo) => { patch = noUndo ? patch : keepDue(t, patch); const prev = {}; for (const k in patch) prev[k] = t[k] === undefined ? '' : t[k]; return save(() => D.db.update('tasks/' + t.id, stamp(patch)), msg, noUndo ? null : () => A.patchTask(t, prev, 'Undone', true)); };
  /* finishing a task says what it did for the score, in the same small message */
  const cheer = async (msg) => { await Promise.resolve(); const x = D.cheerText ? D.cheerText() : ''; return x ? (msg === 'Marked complete' ? 'Done. ' : msg + '. ') + x : msg; };
  A.done = async (t) => {
    if (D.guideDone) D.guideDone('done'); if (D.scoreBefore) D.scoreBefore();
    const prev = { status: t.status, closed: t.closed, closed_by: t.closed_by, snooze: t.snooze, hint: t.hint }, ok = await save(() => D.db.update('tasks/' + t.id, stamp({ status: 'done', closed: D.TODAY, closed_by: 'me', snooze: '', hint: '' })), '');
    if (ok) { const live = S.tasks.find((x) => x.id === t.id); if (live && live.status !== 'done') { live.status = 'done'; live.closed = D.TODAY; } D.toast(await cheer('Marked complete'), () => A.patchTask(t, prev, 'Undone', true)); }
    return ok;
  };
  A.reopen = (t) => A.patchTask(t, { status: 'open', closed: '', closed_by: '' }, 'Reopened');
  A.snooze = (t, date) => A.patchTask(t, { snooze: date || '' }, date ? 'Snoozed until ' + D.pretty(date) : 'Snooze cleared');
  A.note = (t, text) => { text = clean(text); if (!text) return Promise.resolve(false); return A.patchTask(t, { log: t.log.concat([{ d: D.nowISO(), t: text, by: 'me' }]).slice(-30) }, 'Note added'); };
  A.delTask = (t) => {
    /* routine and return tasks keep a closed record, otherwise the next refresh would create them again */
    if (t.source === 'routine' || t.source === 'return' || clean(t.series)) return A.patchTask(t, { status: 'dropped', closed: D.TODAY, closed_by: 'me', snooze: '', hint: '' }, 'Task removed');
    const prev = bare(t);
    return save(() => D.db.del('tasks/' + t.id), 'Task deleted', () => save(() => D.db.set('tasks/' + t.id, stamp(prev)), 'Task restored'));
  };
  A.addTask = (f, msg) => {
    const id = uid('M');
    const doc = Object.assign({ title: '', source: 'mine', area: D.ui && D.ui.space !== 'All' ? D.ui.space : (S.spaces[0] && S.spaces[0].id) || '', kind: 'action', status: 'open', priority: D.PR[prefs.newPri] != null ? prefs.newPri : 'Normal', opens: '', due: prefs.newDue === 'today' ? D.TODAY : prefs.newDue === 'tomorrow' ? D.addDays(D.TODAY, 1) : '', deadline: '', period: '', series: '', key: '', who: '', next: '', log: [], mail: [], subs: [], link: '', pin: false, opened: D.TODAY, closed: '', closed_by: '', snooze: '', hint: '', cat: '', quad: '', bin: '', event: '', claude_at: '' }, f, { me_at: D.nowISO() });
    if (!doc.cat) doc.cat = D.guessCat ? D.guessCat(doc.title) : '';
    if (!doc.key) doc.key = 'm-' + D.lc(doc.title).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48);
    if (D.guideDone) D.guideDone('add');
    return save(() => D.db.set('tasks/' + id, doc), msg || 'Task added', () => save(() => D.db.del('tasks/' + id), 'Removed')).then((ok) => (ok ? id : null));
  };
  A.patchEvent = (e, patch, msg, noUndo) => { const prev = {}; for (const k in patch) prev[k] = e[k] === undefined ? '' : e[k]; return save(() => D.db.update('events/' + e.id, stamp(patch)), msg, noUndo ? null : () => A.patchEvent(e, prev, 'Undone', true)); };
  A.addEvent = (f) => { const id = uid('E'); const doc = Object.assign({ title: '', date: '', start: '', end: '', all_day: true, kind: 'event', ecat: '', area: D.ui && D.ui.space !== 'All' ? D.ui.space : (S.spaces[0] && S.spaces[0].id) || '', source: 'mine', cal: '', where: '', link: '', gcal_link: '', who: '', rsvp: '', status: 'confirmed', priority: 'Normal', task: '', merged: false, series: '', note: '', quad: '', log: [], gids: [], claude_at: '' }, f, { me_at: D.nowISO() }); return save(() => D.db.set('events/' + id, doc), 'Event added', () => save(() => D.db.del('events/' + id), 'Removed')).then((ok) => (ok ? id : null)); };
  A.delEvent = (e) => { const prev = bare(e); return save(() => D.db.del('events/' + e.id), 'Event deleted', () => save(() => D.db.set('events/' + e.id, stamp(prev)), 'Event restored')); };
  A.patchAlert = (a, patch, msg) => { const prev = {}; for (const k in patch) prev[k] = a[k] === undefined ? '' : a[k]; return save(() => D.db.update('alerts/' + a.id, stamp(patch)), msg, () => save(() => D.db.update('alerts/' + a.id, stamp(prev)), 'Undone')); };
  A.patchMailRow = (row, patch, msg) => { const doc = S.mailDocs.find((d) => d.id === row.docId); if (!doc) return Promise.resolve(false); const put = (p) => arr(doc.rows).map((r) => (r.id === row.id ? Object.assign({}, r, p) : r)); const prev = {}; for (const k in patch) prev[k] = row[k] === undefined ? '' : row[k]; return save(() => D.db.update('mail/' + doc.id, stamp({ rows: put(patch) })), msg, () => save(() => D.db.update('mail/' + doc.id, stamp({ rows: put(prev) })), 'Undone')); };
  A.patchSeries = (r, patch, msg) => save(() => D.db.update('series/' + r.id, stamp(patch)), msg);
  A.addSeries = (f) => { const id = D.lc(f.title).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || uid('s'); const sid = S.series.some((x) => x.id === id) ? id + '-' + Date.now().toString(36) : id; return save(() => D.db.set('series/' + sid, Object.assign({ key: sid, active: true, suggested: false, last_done: '', cadence: 'weekly', open_dow: 1, due_dow: 5, open_day: 1, due_day: 5, covers: 'closed', weekend: 'prior', area: '', cat: '', priority: 'Normal', who: '', note: '', match: '' }, f, { me_at: D.nowISO() })), 'Routine added'); };
  A.delSeries = (r) => { const prev = bare(r); return save(() => D.db.del('series/' + r.id), 'Routine deleted', () => save(() => D.db.set('series/' + r.id, prev), 'Routine restored')); };
  A.saveRules = (items) => save(() => D.db.set('config/rules', Object.assign({}, S.rulesDoc || {}, { items })), 'Rules saved');
  A.tell = (text) => { const id = uid('I'); return save(() => D.db.set('inbox/' + id, { text: clean(text), at: D.nowISO(), target: '', status: 'new', reply: '', replied_at: '' }), S.mode === 'claude' ? 'Sent. Claude reads it at the next refresh.' : 'Saved for the next review.'); };
  A.untell = (m) => save(() => D.db.del('inbox/' + m.id), 'Message withdrawn');
  A.saveWs = (patch, msg) => { const next = Object.assign({}, S.ws, patch, { v: WS_V }); S.ws = readWs(next); emit(); return save(() => D.db.set('config/workspace', next), msg || ''); };
  A.saveCats = (items, msg) => save(() => D.db.set('config/categories', Object.assign({}, S.catsDoc || {}, { items, updated: D.TODAY })), msg == null ? 'Categories saved' : msg);
  /* A category or a space changes its name, joins another or goes away ("to" empty): everything that names it follows. */
  const swapIn = (list, from, to) => { const out = []; for (const x of arr(list)) { const y = x === from ? to : x; if (y && !out.includes(y)) out.push(y); } return out; };
  A.recat = async (from, to) => {
    const list = [];
    for (const t of S.tasks) if (t.cat === from) list.push(['tasks/' + t.id, { cat: to }]);
    for (const r of S.series) if (r.cat === from) list.push(['series/' + r.id, { cat: to }]);
    for (const a of S.alerts) if (a.cat === from) list.push(['alerts/' + a.id, { cat: to }]);
    for (const m of S.mailDocs) if (arr(m.rows).some((r) => r.cat === from)) list.push(['mail/' + m.id, { rows: m.rows.map((r) => (r.cat === from ? Object.assign({}, r, { cat: to }) : r)) }]);
    const n = list.filter((x) => x[0].indexOf('tasks/') === 0).length, cc = Object.assign({}, S.ws.catColors);
    if (cc[from]) { if (to && !cc[to]) cc[to] = cc[from]; delete cc[from]; }
    if (D.ui) D.ui.filt.cat = swapIn(D.ui.filt.cat, from, to);
    await D.db.many(list);
    await A.saveWs({ catColors: cc, catImportant: swapIn(S.ws.catImportant, from, to), views: arr(S.ws.views).map((v) => (v.filt && arr(v.filt.cat).includes(from) ? Object.assign({}, v, { filt: Object.assign({}, v.filt, { cat: swapIn(v.filt.cat, from, to) }) }) : v)) }, '');
    return n;
  };
  A.respace = async (from, to) => {
    const list = [];
    for (const [c, rows] of [['tasks', S.tasks], ['events', S.events], ['series', S.series], ['alerts', S.alerts]]) for (const x of rows) if (x.area === from) list.push([c + '/' + x.id, { area: to }]);
    for (const m of S.mailDocs) if (arr(m.rows).some((r) => r.area === from)) list.push(['mail/' + m.id, { rows: m.rows.map((r) => (r.area === from ? Object.assign({}, r, { area: to }) : r)) }]);
    const n = list.filter((x) => x[0].indexOf('tasks/') === 0).length;
    if (D.ui) { D.ui.filt.space = swapIn(D.ui.filt.space, from, to); if (D.ui.space === from) { D.ui.space = to || 'All'; D.savePrefs({ space: D.ui.space }); } }
    await D.db.many(list);
    const views = arr(S.ws.views).map((v) => Object.assign({}, v, { space: v.space === from ? to : v.space, filt: Object.assign({}, v.filt || {}, { space: swapIn(v.filt && v.filt.space, from, to) }) }));
    await A.saveWs({ views }, '');
    return n;
  };
  A.saveLogo = (doc, msg) => { S.logo = doc; emit(); return save(() => (doc ? D.db.set('config/logo', doc) : D.db.del('config/logo')), msg || ''); };
  A.saveHolidays = (items) => save(() => D.db.set('config/holidays', { items, updated: D.TODAY }), 'Holidays saved');

  /* ---------- backup, restore, merge ---------- */
  D.exportAll = async function () { const data = await D.db.all(); for (const k of Object.keys(data.config || {})) if (/^procedure/.test(k)) delete data.config[k]; return { app: 'duedesk', version: 2, exported: D.nowISO(), data }; };
  D.importAll = async function (obj, mode) {
    /* mode "replace" wipes this home first (local only); "merge" writes each document over the one with the same id */
    const data = obj && obj.data && typeof obj.data === 'object' ? obj.data : obj; let n = 0;
    if (!data || typeof data !== 'object') throw new Error('Not a DueDesk backup');
    if (mode === 'replace' && S.mode === 'local') { for (const c of COLLS) { local.data[c] = {}; local.save(c); } }
    for (const c of COLLS) { const docs = data[c]; if (!docs || typeof docs !== 'object') continue; for (const id of Object.keys(docs)) { if (c === 'config' && /^procedure/.test(id)) continue; const d = docs[id]; if (!d || typeof d !== 'object') continue; if (S.mode === 'local') { (local.data[c] = local.data[c] || {})[id] = d; } else { await remote.set(c + '/' + id, d); } n++; } if (S.mode === 'local') local.save(c); }
    if (S.mode === 'local') pull();
    return n;
  };
  D.wipeLocal = function () { for (const c of COLLS) { local.data[c] = {}; try { localStorage.removeItem(LS + c); } catch (e) { /* ignore */ } } pull(); };
  D.WS_D = WS_D; D.CATS_D = CATS_D;
  derive();
})();
