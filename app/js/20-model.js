/* DueDesk model: one definition for every number on screen.
   "Overdue" always means: open, opened, not snoozed, past due, and yours to do. Waiting tasks past due are counted on their own. */
(function () {
  'use strict';
  const D = window.D, S = D.store, { arr, clean, lc } = D;

  const ui = (D.ui = {
    tab: 'today', space: D.prefs.space || 'All', sel: null, kb: -1, view: '',
    filt: { cat: [], pri: [], src: [], kind: [], who: [], space: [], due: '', pin: false, q: '' },
    draft: {}, multi: null, calMonth: '', calDay: '', pop: null, dlg: null, pal: null, drawer: false, setTab: '',
  });
  D.blankFilt = () => ({ cat: [], pri: [], src: [], kind: [], who: [], space: [], due: '', pin: false, q: '' });
  D.filtCount = (f) => (f = f || ui.filt, f.cat.length + f.pri.length + f.src.length + f.kind.length + f.who.length + arr(f.space).length + (f.due ? 1 : 0) + (f.pin ? 1 : 0));

  /* ---------- task state ---------- */
  const live = (t) => t.status === 'open' && (!t.opens || t.opens <= D.TODAY);
  const notYet = (t) => t.status === 'open' && !!t.opens && t.opens > D.TODAY;
  const snoozed = (t) => !!t.snooze && t.snooze > D.TODAY;
  const mine = (t) => t.kind !== 'waiting';
  const late = (t) => live(t) && !snoozed(t) && !!t.due && t.due < D.TODAY;
  const overdue = (t) => late(t) && mine(t);
  const srcOf = (t) => (t.source === 'slack' || t.via === 'slack' || (t.source === 'email' && t.mail.length > 0 && t.mail.every((m) => /-K\d+$/.test(String(m)))) ? 'slack' : t.source);
  Object.assign(D, { live, notYet, snoozed, mine, late, overdue, srcOf });
  D.inScope = (area) => ui.space === 'All' || area === ui.space;

  /* names in a "who" field. What stands in brackets goes first, so "A&B Bank (Tom and Priya)" stays one name; "&" only separates when it has spaces around it. */
  D.people = (who) => clean(String(who == null ? '' : who).replace(/\([^()]*\)/g, ' ')).split(/\s*[\/,;]\s*|\s+&\s+|\s+and\s+/).map(clean).filter((x) => x.length > 1);
  D.guessCat = (txt) => {
    const x = lc(txt), names = S.catNames || [];
    for (const n of names) if (n.length > 3 && x.includes(lc(n).replace(/s$/, ''))) return n;
    const about = S.catAbout || {}; let best = '', score = 0;
    for (const n of names) { let sc = 0; for (const w of lc(about[n] || '').split(/[^a-z0-9]+/)) if (w.length > 3 && x.includes(w)) sc++; if (sc > score) { score = sc; best = n; } }
    return best || (names.includes('Admin') ? 'Admin' : names[names.length - 1] || '');
  };

  /* ---------- search: short words (VAT, HR) match whole words only; longer words match word starts ---------- */
  const words = (q) => lc(q).split(/\s+/).filter(Boolean);
  const hit = (hay, toks) => toks.every((t) => { const e = t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); return new RegExp(t.length <= 3 ? '(^|[^a-z0-9])' + e + '($|[^a-z0-9])' : '(^|[^a-z0-9])' + e).test(hay); });
  const hayTask = (t) => lc([t.title, t.who, t.next, t.period, t.cat, t.area, t.id, t.hint, t.log.map((l) => l.t).join(' ')].join(' '));
  const hayEvent = (e) => lc([e.title, e.who, e.where, e.cal, e.ecat, e.area, e.note].join(' '));
  const hayMail = (r) => lc([r.from, r.subject, r.summary, r.action, r.files, r.task, r.area].concat(arr(r.att).map((a) => (a ? [a.name, a.summary].concat(arr(a.people).map((p) => p && p.name)).join(' ') : ''))).join(' '));
  const hayAlert = (a) => lc([a.title, a.advice, a.type, a.cat, a.area].join(' '));
  D.mark = (text, q) => {
    const toks = words(q || ui.filt.q); const s = String(text || ''); if (!toks.length) return s;
    const re = new RegExp('(^|[^A-Za-z0-9])(' + toks.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + (t.length <= 3 ? '(?![A-Za-z0-9])' : '')).join('|') + ')', 'gi');
    const out = []; let last = 0, m;
    while ((m = re.exec(s))) { const a = m.index + m[1].length; if (a > last) out.push(s.slice(last, a)); out.push(D.h('mark', { text: m[2] })); last = a + m[2].length; if (m.index === re.lastIndex) re.lastIndex++; }
    if (last < s.length) out.push(s.slice(last));
    return out;
  };

  /* ---------- due dates: ONE definition, used by the slicer, the groups, the board and the counts ----------
     Every task sits in exactly one of these, so the numbers on the slicer add up to the number on the tab. */
  D.DUE_S = { overdue: 'Overdue', today: 'Today', week: 'This week', nextweek: 'Next week', later: 'Later', nodue: 'No date' };
  D.dueBucket = (t) => {
    const T = D.TODAY, d = t.due;
    if (t.status !== 'open') return '';
    if (snoozed(t)) return 'later';
    if (!d) return 'nodue';
    if (d < T) return 'overdue';
    if (d === T) return 'today';
    const e = D.weekEnd(T);
    return d <= e ? 'week' : d <= D.addDays(e, 7) ? 'nextweek' : 'later';
  };
  /* closed tasks are sliced by the day they were closed */
  D.CLOSED_S = { 'c-today': 'Today', 'c-week': 'This week', 'c-last': 'Last week', 'c-old': 'Earlier' };
  D.closedBucket = (t) => { const c = t.closed, w = D.weekStart(D.TODAY); return t.status === 'open' || !c ? '' : c >= D.TODAY ? 'c-today' : c >= w ? 'c-week' : c >= D.addDays(w, -7) ? 'c-last' : 'c-old'; };
  /* ---------- filters ---------- */
  const dueHit = (t, p) => {
    if (D.DUE_S[p]) return D.dueBucket(t) === p;
    if (D.CLOSED_S[p]) return D.closedBucket(t) === p;
    if (p === 'tomorrow') return t.due === D.addDays(D.TODAY, 1); /* these two are kept for views saved with an earlier version */
    if (p === 'month') return !!t.due && t.due.slice(0, 7) === D.TODAY.slice(0, 7);
    if (D.isYMD(p)) return t.due === p;
    return true;
  };
  D.DUE_L = { overdue: 'Overdue', today: 'Due today', tomorrow: 'Due tomorrow', week: 'Due this week', nextweek: 'Due next week', month: 'Due this month', later: 'Due later', nodue: 'No due date', 'c-today': 'Closed today', 'c-week': 'Closed this week', 'c-last': 'Closed last week', 'c-old': 'Closed earlier' };
  const kindOf = (t) => (t.kind === 'waiting' ? 'waiting' : t.kind === 'reply' ? 'reply' : 'action');
  D.kindOf = kindOf;
  /* skip names one field to leave out, so a slicer can count what each of its own values would show */
  D.matchTask = (t, f, noQ, skip) => {
    f = f || ui.filt;
    if (!D.inScope(t.area)) return false;
    if (skip !== 'cat' && f.cat.length && !f.cat.includes(t.cat)) return false;
    if (skip !== 'pri' && f.pri.length && !f.pri.includes(t.priority)) return false;
    if (skip !== 'src' && f.src.length && !f.src.includes(srcOf(t))) return false;
    if (skip !== 'kind' && f.kind.length && !f.kind.includes(kindOf(t))) return false;
    if (skip !== 'space' && arr(f.space).length && !f.space.includes(t.area)) return false;
    if (skip !== 'who' && f.who.length) { const p = D.people(t.who); if (!f.who.some((w) => p.includes(w))) return false; }
    if (skip !== 'due' && f.due && !dueHit(t, f.due)) return false;
    if (skip !== 'pin' && f.pin && !t.pin) return false;
    if (!noQ && f.q && !hit(hayTask(t), words(f.q))) return false;
    return true;
  };
  /* which Tasks tab a task belongs to. Each task is in exactly one: Open is live and yours to do, Waiting is live but with someone else,
     Upcoming has not opened yet, Done is closed. */
  D.inTab = (t, sub) => (sub === 'waiting' ? live(t) && !mine(t) : sub === 'upcoming' ? notYet(t) : sub === 'done' ? t.status !== 'open' && (!!ui.filt.q || (!!t.closed && D.diff(t.closed, D.TODAY) <= D.prefs.doneDays)) : live(t) && mine(t));
  D.TAB_N = { open: 'Started and yours to do. Nothing you are waiting on is counted here.', waiting: 'Started, but someone else has to move first.', upcoming: 'The start date is still ahead, so these stay out of your way.', done: 'Closed lately, newest first.' };
  /* slicer values with counts. Each field is counted with every other slicer applied, so a count is what one more click would show. */
  D.SLICERS = [['due', 'Due'], ['pri', 'Priority'], ['cat', 'Category'], ['kind', 'Type'], ['who', 'Person'], ['src', 'Source'], ['space', 'Space']];
  D.KIND_L = { action: 'To do', reply: 'Reply owed', waiting: 'Waiting' };
  D.facets = (sub) => {
    const f = ui.filt, base = S.tasks.filter((t) => D.inTab(t, sub)), out = {}, rows = (k) => base.filter((t) => D.matchTask(t, f, false, k));
    { const r = rows('due'), L = sub === 'done' ? D.CLOSED_S : D.DUE_S; out.due = Object.keys(L).map((k) => ({ v: k, label: L[k], n: r.filter((t) => dueHit(t, k)).length, on: f.due === k, tone: k === 'overdue' ? 'late' : '' })); if (f.due && !L[f.due]) out.due.push({ v: f.due, label: D.isYMD(f.due) ? D.pretty(f.due) : D.DUE_L[f.due] || f.due, n: r.filter((t) => dueHit(t, f.due)).length, on: true, tone: '' }); }
    { const r = rows('pri'); out.pri = D.PRI.map((p) => ({ v: p, label: p, n: r.filter((t) => t.priority === p).length, on: f.pri.includes(p), pri: p })); }
    { const r = rows('cat'), names = (S.catNames || []).slice(); /* a category with nothing in this tab takes no room; one that another slicer emptied stays, so buttons do not jump */ const held = new Set(base.map((t) => t.cat)); out.cat = names.filter((c) => held.has(c) || f.cat.includes(c)).map((c) => ({ v: c, label: c, n: r.filter((t) => t.cat === c).length, on: f.cat.includes(c), dot: D.catColor(c) })); const none = r.filter((t) => !t.cat).length; if (none || f.cat.includes('')) out.cat.push({ v: '', label: 'No category', n: none, on: f.cat.includes('') }); }
    { const r = rows('kind'), ks = sub === 'waiting' ? [] : sub === 'open' ? ['action', 'reply'] : Object.keys(D.KIND_L); out.kind = ks.map((k) => ({ v: k, label: D.KIND_L[k], n: r.filter((t) => kindOf(t) === k).length, on: f.kind.includes(k) })); }
    { const r = rows('who'), pc = {}; for (const t of r) for (const p of D.people(t.who)) pc[p] = (pc[p] || 0) + 1; const names = Object.keys(pc).sort((a, b) => pc[b] - pc[a] || a.localeCompare(b)); for (const p of f.who) if (!names.includes(p)) names.push(p); out.who = names.map((p) => ({ v: p, label: p, n: pc[p] || 0, on: f.who.includes(p) })); }
    { const r = rows('src'); out.src = Object.keys(D.SRCL).map((k) => ({ v: k, label: D.SRCL[k], n: r.filter((t) => srcOf(t) === k).length, on: f.src.includes(k) })).filter((x) => x.n || x.on); }
    { const r = rows('space'); out.space = (S.spaces || []).map((sp) => ({ v: sp.id, label: sp.id, n: r.filter((t) => t.area === sp.id).length, on: arr(f.space).includes(sp.id), dot: D.spaceColor(sp.id) })); }
    out.pinned = rows('pin').filter((t) => t.pin).length;
    return out;
  };
  D.pool = () => S.tasks.filter((t) => D.matchTask(t));
  D.hitTask = (t, q) => hit(hayTask(t), words(q));

  const byDue = (a, b) => (a.due || '9').localeCompare(b.due || '9') || D.PR[a.priority] - D.PR[b.priority] || a.title.localeCompare(b.title);
  const byPri = (a, b) => D.PR[a.priority] - D.PR[b.priority] || (a.due || '9').localeCompare(b.due || '9') || a.title.localeCompare(b.title);
  const SORTS = { smart: byDue, priority: byPri, title: (a, b) => a.title.localeCompare(b.title), newest: (a, b) => (b.opened || '').localeCompare(a.opened || '') || byDue(a, b), oldest: (a, b) => (a.opened || '9').localeCompare(b.opened || '9') || byDue(a, b) };
  D.SORT_L = { smart: 'Due date', priority: 'Priority', title: 'Title A to Z', newest: 'Newest first', oldest: 'Longest open' };
  D.sorter = () => SORTS[D.prefs.sort] || byDue;

  /* the fixed buckets behind the Tasks tabs */
  D.buckets = (pool) => {
    pool = pool || D.pool();
    const T = D.TODAY, srt = D.sorter(), mineL = pool.filter((t) => live(t) && mine(t)), by = { overdue: [], today: [], week: [], nextweek: [], later: [], nodue: [] };
    for (const t of mineL) by[D.dueBucket(t)].push(t);
    for (const k in by) by[k].sort(k === 'today' && D.prefs.sort === 'smart' ? byPri : srt);
    return Object.assign(by, {
      open: mineL,
      waiting: pool.filter((t) => live(t) && !mine(t)).sort((a, b) => (a.opened || '9').localeCompare(b.opened || '9')),
      upcoming: pool.filter(notYet).sort((a, b) => a.opens.localeCompare(b.opens) || byPri(a, b)),
      done: pool.filter((t) => t.status !== 'open' && (ui.filt.q || (t.closed && D.diff(t.closed, T) <= D.prefs.doneDays))).sort((a, b) => (b.closed || '').localeCompare(a.closed || '')),
    });
  };
  D.BUCKET_L = { open: 'Open', overdue: 'Overdue', today: 'Today', week: 'This week', nextweek: 'Next week', later: 'Later', nodue: 'No date', waiting: 'Waiting', upcoming: 'Upcoming', done: 'Done' };
  D.BUCKET_N = { overdue: 'Past the due date, oldest first', today: '', week: '', nextweek: '', later: 'After next week, or snoozed', nodue: '', waiting: 'Someone else has to move first. Longest wait first.', upcoming: 'The start date is still ahead.', done: 'Closed lately, newest first.' };
  D.DUE_KEYS = ['overdue', 'today', 'week', 'nextweek', 'later', 'nodue'];

  /* groups for the open list */
  D.groupsOf = (rows, by) => {
    const B = D.buckets(rows), out = [];
    if (by === 'due' || !by) { for (const k of D.DUE_KEYS) if (B[k].length) out.push({ k, label: D.BUCKET_L[k], rows: B[k], late: k === 'overdue' }); return out; }
    const L = B.open.slice().sort(D.sorter()), map = new Map();
    const keyOf = by === 'cat' ? (t) => t.cat || 'No category' : by === 'pri' ? (t) => t.priority : by === 'space' ? (t) => t.area || 'No space' : by === 'who' ? (t) => D.people(t.who)[0] || 'Nobody named' : by === 'src' ? (t) => D.SRCL[srcOf(t)] || 'Other' : () => 'All open';
    for (const t of L) { const k = keyOf(t); if (!map.has(k)) map.set(k, []); map.get(k).push(t); }
    let keys = Array.from(map.keys());
    if (by === 'pri') keys = D.PRI.filter((p) => map.has(p)); else if (by === 'cat') keys = (S.catNames || []).filter((c) => map.has(c)).concat(keys.filter((k) => !(S.catNames || []).includes(k))); else if (by !== 'none') keys.sort((a, b) => map.get(b).length - map.get(a).length || a.localeCompare(b));
    for (const k of keys) out.push({ k: by + ':' + k, label: k, rows: map.get(k), color: by === 'cat' ? D.catColor(k) : by === 'space' ? D.spaceColor(k) : '' });
    return out;
  };
  D.GROUP_L = { due: 'Due date', cat: 'Category', pri: 'Priority', space: 'Space', who: 'Person', src: 'Source', none: 'No grouping' };

  /* ---------- quadrants ---------- */
  const QUAD_D = [['q1', 'Do first', 'Urgent and important'], ['q2', 'Schedule', 'Important, not urgent'], ['q3', 'Quick or delegate', 'Urgent, not important'], ['q4', 'Later or drop', 'Neither']];
  D.QUAD_D = QUAD_D;
  /* names, notes and colours come from the workspace, so the matrix, the task menu and Today always agree */
  D.quads = () => QUAD_D.map(([id, name, note]) => { const m = S.ws.matrix; return [id, clean(m.names[id]) || name, clean(m.notes[id]) || note, D.isHex(m.colors[id]) ? m.colors[id] : '']; });
  Object.defineProperty(D, 'QUADS', { get: () => D.quads() });
  D.important = (t) => { const m = S.ws.matrix; return (m.critical && t.priority === 'Critical') || (m.high && t.priority === 'High') || (m.cats && !!t.cat && arr(S.ws.catImportant).includes(t.cat)) || (m.deadline && !!t.deadline) || (m.pin && !!t.pin); };
  D.urgent = (t) => !!t.due && D.diff(D.TODAY, t.due) <= S.ws.matrix.urgDays; /* 0 means today; overdue is always urgent */
  D.quadOf = (t) => {
    if (/^q[1-4]$/.test(t.quad)) return { q: t.quad, manual: true };
    const imp = D.important(t), urg = D.urgent(t);
    return { q: imp ? (urg ? 'q1' : 'q2') : urg ? 'q3' : 'q4', manual: false };
  };

  /* ---------- events ---------- */
  D.eventsIn = () => S.events.filter((e) => e.status !== 'cancelled' && D.inScope(e.area) && (!ui.filt.q || hit(hayEvent(e), words(ui.filt.q))));
  D.evTime = (e) => (e.all_day || !e.start || D.isYMD(e.start) ? '' : D.hmOf(e.start));
  D.evEnd = (e) => (e.all_day || !e.end ? '' : D.hmOf(e.end));
  D.evSort = (a, b) => a.date.localeCompare(b.date) || (D.evTime(a) || '00:00').localeCompare(D.evTime(b) || '00:00') || a.title.localeCompare(b.title);

  /* ---------- mail ---------- */
  const needsAction = (r) => !!clean(r.action) && r.kind !== 'auto';
  const outstanding = (r) => { if (!needsAction(r)) return false; const t = r.task && S.taskById[r.task]; return !(t ? t.status !== 'open' : r.task && D.merge.isGone(S.deleted, 'tasks/' + r.task)); }; /* a task the owner deleted was dealt with */
  /* the space of a mail row: its own, or that of its mailbox. Every list and every count asks here, so a badge never says more than the list shows */
  D.mailArea = (r) => { if (clean(r.area)) return r.area; const a = arr(S.ws.accounts).find((x) => x && x.id === r.box); return (a && clean(a.area)) || (r.box === 'personal' ? 'Personal' : r.box === 'school' ? 'School' : 'Work'); };
  D.mailIn = () => S.mailRows.filter((r) => D.inScope(D.mailArea(r)) && (!ui.filt.q || hit(hayMail(r), words(ui.filt.q))));
  D.mailTabs = (rows) => {
    rows = rows || D.mailIn();
    const newsRows = []; for (const n of S.news) for (const r of arr(n.rows)) newsRows.push(Object.assign({ date: D.isYMD(n.date) ? n.date : D.isYMD(String(n.id).slice(0, 10)) ? String(n.id).slice(0, 10) : '', news: true }, r));
    newsRows.sort((a, b) => (b.date + (b.time || '')).localeCompare(a.date + (a.time || '')));
    return {
      action: rows.filter(outstanding), people: rows.filter((r) => r.kind === 'people' && r.box !== 'slack'), sent: rows.filter((r) => r.kind === 'mine'),
      auto: rows.filter((r) => r.kind === 'auto' || r.kind === 'phish'), slack: rows.filter((r) => r.box === 'slack'), news: ui.filt.q ? newsRows.filter((r) => hit(lc([r.title, r.sender, r.line, r.topic].join(' ')), words(ui.filt.q))) : newsRows,
    };
  };
  D.MAIL_L = { action: 'Needs action', people: 'From people', sent: 'Sent', auto: 'Automated', slack: 'Slack', news: 'Newsletters' };
  D.outstanding = outstanding;

  /* ---------- alerts ---------- */
  const isDl = (a) => a.type === 'deadline';
  D.alertsIn = () => S.alerts.filter((a) => (ui.space === 'All' || !a.area || a.area === ui.space) && (!ui.filt.q || hit(hayAlert(a), words(ui.filt.q)))).sort((a, b) => ((b.date || '') + (b.time || '')).localeCompare((a.date || '') + (a.time || '')));
  /* over: resolved, or a deadline whose work is closed or whose day went by (05-merge). A status this page does not know counts as open, so no warning is ever out of sight */
  D.alertDone = (a) => a.status === 'resolved' || D.merge.alertOver(a, S.taskById || {}, D.TODAY);
  D.alertTabs = (rows) => { rows = rows || D.alertsIn(); return { open: rows.filter((a) => !isDl(a) && a.status !== 'watching' && a.status !== 'resolved'), watching: rows.filter((a) => a.status === 'watching' && !isDl(a)), deadlines: rows.filter((a) => isDl(a) && !D.alertDone(a)), resolved: rows.filter(D.alertDone) }; };
  D.ALERT_L = { open: 'Open', watching: 'Watching', deadlines: 'Deadlines', resolved: 'Resolved' };

  /* ---------- counts used by navigation: scope only, never the search box or filters ---------- */
  D.counts = () => {
    const ts = S.tasks.filter((t) => D.inScope(t.area)), L = ts.filter(live);
    const od = L.filter(overdue).length, td = L.filter((t) => mine(t) && !snoozed(t) && t.due === D.TODAY).length;
    const mailRows = S.mailRows.filter((r) => D.inScope(D.mailArea(r)));
    return {
      overdue: od, today: td, needs: od + td, open: L.filter(mine).length, live: L.length, waitingLate: L.filter((t) => late(t) && !mine(t)).length, waiting: L.filter((t) => !mine(t)).length,
      mail: mailRows.filter(outstanding).length, alerts: S.alerts.filter((a) => a.status !== 'watching' && a.status !== 'resolved' && !isDl(a) && (ui.space === 'All' || !a.area || a.area === ui.space)).length,
      events: S.events.filter((e) => !e.merged && e.status !== 'cancelled' && e.date === D.TODAY && D.inScope(e.area)).length,
    };
  };
  D.spaceCounts = () => { const out = { All: 0 }; for (const t of S.tasks) if (live(t) && mine(t)) { out.All++; out[t.area] = (out[t.area] || 0) + 1; } return out; };

  /* next deadlines: tasks and events in one line of time */
  D.upcoming = (n) => {
    const T = D.TODAY, items = [];
    for (const t of S.tasks) if (t.status === 'open' && mine(t) && t.due && t.due >= T && D.inScope(t.area)) items.push({ type: 'task', id: t.id, date: t.due, time: '', title: t.title, pri: t.priority, cat: t.cat });
    for (const e of S.events) if (!e.merged && e.status !== 'cancelled' && e.date >= T && D.inScope(e.area)) items.push({ type: 'event', id: e.id, date: e.date, time: D.evTime(e), title: e.title, pri: e.priority, kind: e.kind });
    items.sort((a, b) => a.date.localeCompare(b.date) || (a.time || '99').localeCompare(b.time || '99'));
    return items.slice(0, n || 6);
  };
  D.dayLoad = (y) => { let due = 0, lateN = 0, ev = 0; for (const t of S.tasks) if (t.status === 'open' && t.due === y && D.inScope(t.area)) { if (y < D.TODAY) lateN++; else due++; } for (const e of S.events) if (!e.merged && e.date === y && e.status !== 'cancelled' && D.inScope(e.area)) ev++; return { due, late: lateN, ev }; };

  /* ---------- saved views ---------- */
  /* a view saved for waiting tasks opens the Waiting tab, wherever it was saved */
  D.viewSub = (v) => { const k = arr(v.filt && v.filt.kind); return (v.sub === 'open' || !v.sub) && k.length === 1 && k[0] === 'waiting' ? 'waiting' : ['waiting', 'upcoming', 'done'].includes(v.sub) ? v.sub : 'open'; };
  D.viewCount = (v) => { const f = Object.assign(D.blankFilt(), v.filt || {}); const keep = ui.space; if (v.space) ui.space = v.space; const sub = D.viewSub(v), n = S.tasks.filter((t) => D.inTab(t, sub) && D.matchTask(t, f, true)).length; ui.space = keep; return n; };

  /* ---------- global search (palette) ---------- */
  D.searchAll = (q, limit) => {
    const toks = words(q); if (!toks.length) return [];
    const out = [];
    for (const t of S.tasks) if (hit(hayTask(t), toks)) out.push({ type: 'task', id: t.id, title: t.title, sub: (t.status === 'open' ? (t.due ? 'Due ' + D.pretty(t.due) : 'No due date') : 'Done') + (t.cat ? ' · ' + t.cat : ''), rank: t.status === 'open' ? 0 : 3 });
    for (const e of S.events) if (!e.merged && hit(hayEvent(e), toks)) out.push({ type: 'event', id: e.id, title: e.title, sub: D.pretty(e.date) + (D.evTime(e) ? ' ' + D.evTime(e) : ''), rank: e.date >= D.TODAY ? 1 : 4 });
    for (const a of S.alerts) if (hit(hayAlert(a), toks)) out.push({ type: 'alert', id: a.id, title: a.title, sub: 'Alert · ' + (a.status || ''), rank: a.status === 'resolved' ? 5 : 1 });
    for (const r of S.mailRows) if (hit(hayMail(r), toks)) out.push({ type: 'mail', id: r.id, title: r.subject || r.summary, sub: r.from + ' · ' + D.shortD(r.date), rank: 2 });
    out.sort((a, b) => a.rank - b.rank);
    return out.slice(0, limit || 40);
  };

  /* ---------- weekly numbers for Insights ---------- */
  D.weekly = (n) => {
    const T = D.TODAY, ws0 = D.weekStart(T), out = [], stored = (S.stats && S.stats.weeks) || {};
    const ts = S.tasks.filter((t) => D.inScope(t.area));
    for (let i = n - 1; i >= 0; i--) {
      const ws = D.addDays(ws0, -7 * i), we = D.addDays(ws, 6), key = D.isoWeek(D.addDays(ws, 3)); /* the middle of the week, so a week that starts on Sunday or Saturday finds its own numbers */
      let opened = ts.filter((t) => (t.opened || t.opens) >= ws && (t.opened || t.opens) <= we && (t.opened || t.opens) <= T).length, closed = ts.filter((t) => t.status === 'done' && t.closed >= ws && t.closed <= we).length;
      const st = stored[key]; if (i > 0 && st && ui.space === 'All') { opened = Math.max(opened, Number(st.opened) || 0); closed = Math.max(closed, Number(st.closed) || 0); }
      out.push({ ws, we, key, opened, closed, now: i === 0 });
    }
    return out;
  };
})();
