/* DueDesk merge rules: one engine for every way data comes in.
   The app's Import uses it, and so does Claude's refresh (tools/build-helper.mjs puts this same file into the helper Claude runs).
   Pure functions: no page, no storage, no clock. Both sides pass plain objects: { tasks: { id: doc }, mail: { id: doc }, ... }.

   What it promises:
   1. What the owner changed stays, field by field. A newer change by the owner always wins over Claude.
   2. A task the owner closed is never reopened, and what the owner deleted never comes back.
   3. Notes, mail links and checklist steps are joined. A ticked step is never unticked. An owner's note is never dropped.
   4. The same piece of work is one task, even when it arrives under another id. Two different ones never share an id.
   5. Nothing is ever removed by a merge.

   Owner marks: the page writes mine: { field: time } on every change. Version 3.0 kept one time per document (me_at);
   mine['*'] carries that old time, and stands for "any field may be the owner's". */
(function (root) {
  'use strict';
  const M = {};
  M.VERSION = '3.9.0';
  M.COLLS = ['tasks', 'events', 'series', 'mail', 'news', 'alerts', 'inbox', 'config', 'meta', 'stats'];

  /* ---------- small helpers ---------- */
  const isObj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
  const arr = (x) => (Array.isArray(x) ? x : x == null || x === '' ? [] : [x]);
  const str = (x) => String(x == null ? '' : x).replace(/\s+/g, ' ').trim();
  const norm = (x) => str(x).toLowerCase().replace(/^((re|fw|fwd):\s*)+/, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  const copy = (x) => (x === undefined ? undefined : JSON.parse(JSON.stringify(x)));
  const same = (a, b) => a === b || JSON.stringify(sorted(a)) === JSON.stringify(sorted(b));
  const sorted = (x) => (Array.isArray(x) ? x.map(sorted) : isObj(x) ? Object.keys(x).sort().reduce((o, k) => { o[k] = sorted(x[k]); return o; }, {}) : x);
  const ms = (t) => { const n = Date.parse(String(t || '')); return isFinite(n) ? n : 0; };
  const later = (a, b) => (ms(b) > ms(a) ? b : a) || '';
  const blank = (v) => v == null || v === '' || (Array.isArray(v) && !v.length);
  const YMD = /^\d{4}-\d{2}-\d{2}$/;
  /* What a title says. "Reminder:" in front, and a last day such as "by 5 January", say nothing about which work it is.
     w: its words, c: those that carry the meaning, no: the ones that tell two alike pieces of work apart: numbers, months, days, "first", the B of "plan B" */
  const MON = '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)', WDAY = '(?:mon|tues|wednes|thurs|fri|satur|sun)day';
  const AGAIN = /^\s*((re|fw|fwd|((gentle|kind|friendly|first|second|final|last|\d+(st|nd|rd|th)) )?reminder)\s*[:\u2013\u2014-]\s*)+/i, BYDAY = new RegExp('\\b(?:by|before|until|till|due|no later than)\\s+(?:on\\s+)?(?:the\\s+)?(?:\\d{4}-\\d{2}-\\d{2}|\\d{1,2}[./]\\d{1,2}(?:[./]\\d{2,4})?|\\d{1,2}(?:st|nd|rd|th)?\\s+(?:of\\s+)?' + MON + '\\b(?:\\s+\\d{4})?|' + MON + '\\s+\\d{1,2}(?:st|nd|rd|th)?\\b(?:,?\\s+\\d{4})?|' + WDAY + ')', 'gi');
  const TELLS = new RegExp('^(?:' + MON + '|' + WDAY + '|first|second|third|fourth|fifth)$'), SMALL = new Set('a an the to of for and or in on at by with from your our my his her their this that it is be as about again please'.split(' ')), read = new Map();
  const plain = (t) => str(t).replace(AGAIN, '');
  const says = function (t) {
    const k = str(t); let x = read.get(k); if (x) return x; const w = new Set(norm(plain(k)).split(' ').filter((y) => y.length > 1 || /\p{N}/u.test(y))), rest = plain(k).replace(BYDAY, ' '), no = new Set();
    for (const y of norm(rest).split(' ')) if (/\p{N}/u.test(y) || TELLS.test(y)) no.add(new RegExp('^' + MON + '$').test(y) ? y.slice(0, 3) : y); for (const y of rest.match(/(?<=\s)[A-HJ-Z](?=\s|$)/g) || []) no.add(y);
    x = { w, c: new Set(Array.from(w).filter((y) => !SMALL.has(y))), no }; if (read.size > 2e4) read.clear(); read.set(k, x); return x;
  };
  const share = (A, B) => { let n = 0; for (const w of A) if (B.has(w)) n++; return n; };
  /* how alike two titles are, 0 to 1 */
  M.alike = (a, b) => { const A = says(a).w, B = says(b).w; if (!A.size || !B.size) return 0; const n = share(A, B); return n / (A.size + B.size - n); };
  /* the same by the words that carry the meaning; 1 when one title only says more than the other */
  const fits = (a, b) => { const A = says(a).c, B = says(b).c, n = share(A, B); return !n ? 0 : n > 1 && n === Math.min(A.size, B.size) ? 1 : n / (A.size + B.size - n); };
  /* "invoice 7" and "invoice 8", "November" and "December": each names something that the other does not */
  const apartBy = (a, b) => { const A = says(a).no, B = says(b).no, n = share(A, B); return n < A.size && n < B.size; };
  const hit = (a, b) => { const B = new Set(arr(b).map(String)); return arr(a).some((x) => B.has(String(x))); };
  /* ---------- the day and the time of an event ----------
     Kept as day + T + time. A calendar may give "12:00", "2027-01-08 12:00" or a time in UTC; the day is always the owner's own day. */
  const BARE = /^(\d{1,2}):(\d{2})(?::\d{2})?$/, ZONED = /(Z|[+-]\d{2}:?\d{2})$/i, MIDNIGHT = /[T ]00:00(:00(\.0+)?)?(Z|[+-]00:?00)$/i;
  M.fullTime = function (day, v) {
    const s = str(v), b = BARE.exec(s); if (b) return Number(b[1]) < 24 && Number(b[2]) < 60 && YMD.test(str(day)) ? day + 'T' + b[1].padStart(2, '0') + ':' + b[2] : s;
    return /^\d{4}-\d{2}-\d{2} \d/.test(s) ? s.replace(' ', 'T').replace(/\s+(?=[+-]\d{2}:?\d{2}$|Z$)/i, '') : s;
  };
  /* The day of a text in the zone tz. Midnight in UTC is how some programs write a plain day, unless the event is known to have a time (timed). '' when there is no day in it */
  M.dayOf = function (v, tz, timed) {
    const s = str(v); if (YMD.test(s)) return s; const m = /^(\d{4}-\d{2}-\d{2})[T ]\d/.exec(s); if (!m) return ''; const f = M.fullTime('', s), at = Date.parse(f); if (!ZONED.test(f) || (!timed && MIDNIGHT.test(f)) || !isFinite(at)) return m[1];
    try { const p = {}; for (const x of new Intl.DateTimeFormat('en-US', { timeZone: tz || undefined, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(at))) p[x.type] = x.value; return p.year + '-' + p.month + '-' + p.day; } catch (e) { return m[1]; }
  };
  /* a plain day, or midnight in UTC, in "start", and nobody said that it is not an all-day event. Midnight in UTC is also 8 in the morning in Singapore: an end at an hour of its own says that it has a time */
  M.allDay = (e) => { if (e.all_day != null && e.all_day !== '') return !!e.all_day; const s = str(e.start), z = str(e.end); return YMD.test(s) || (MIDNIGHT.test(s) && (!z || YMD.test(z) || MIDNIGHT.test(z))); };
  /* puts date, start and end of an event in that form. day: the day it has in the tracker already. A start with a zone decides the day of an event with a time */
  M.placeTimes = function (e, tz, day) {
    const whole = M.allDay(e), own = M.dayOf(e.start, tz, !whole); if (own && (!str(e.date) || (!whole && ZONED.test(str(e.start))))) e.date = own;
    const d = YMD.test(str(e.date)) ? e.date : day || ''; for (const f of ['start', 'end']) if (typeof e[f] === 'string' && e[f]) e[f] = M.fullTime(d, e[f]); return e;
  };
  /* the same hour n days later */
  M.shiftDay = (v, n) => { const s = str(v), m = /^(\d{4}-\d{2}-\d{2})(.*)$/.exec(s); return m && n && isFinite(ms(m[1])) ? new Date(ms(m[1]) + n * 864e5).toISOString().slice(0, 10) + m[2] : s; };
  const sameStart = (a, b) => { const x = M.fullTime(a.date, a.start), y = M.fullTime(b.date, b.start); return x.slice(0, 16) === y.slice(0, 16) || (ZONED.test(x) && ZONED.test(y) && ms(x) === ms(y)); };
  const union = (a, b) => { const out = arr(a).slice(), seen = new Set(out.map((x) => JSON.stringify(sorted(x)))); for (const x of arr(b)) { const k = JSON.stringify(sorted(x)); if (!seen.has(k)) { seen.add(k); out.push(x); } } return out; };

  /* ---------- the owner's marks ---------- */
  /* when did the owner last set this field? { t: time, sure: true } when the page marked the field itself */
  const own = (d, f, outer) => { const m = isObj(d.mine) ? d.mine : null; if (m && m[f]) return { t: ms(m[f]), sure: true }; if (m && m['*']) return { t: ms(m['*']), sure: false }; const t = m ? 0 : ms(d.me_at || (outer && !isObj(outer.mine) && outer.me_at)); return { t, sure: false }; };
  M.ownerTime = (d, f) => own(d || {}, f).t;
  const NOT_OWN = { mine: 1, me_at: 1, claude_at: 1, hint: 1 }; /* the hint is Claude's remark, even when the page clears it */
  /* what the page stores with an owner's change. A document from 3.0 keeps its old time under '*'. */
  M.mark = function (doc, fields, at) {
    const was = isObj(doc && doc.mine) ? doc.mine : doc && doc.me_at ? { '*': doc.me_at } : {}, mine = Object.assign({}, was);
    for (const f of fields) if (!NOT_OWN[f]) mine[f] = at;
    return mine;
  };

  /* ---------- sample data ----------
     The sample carries a mark of its own, demo: true. Up to 3.8.2 only its ids told: they begin with "demo-". A routine gets its id from its title, so there
     "Demo for the client" looked like sample too: an old routine is sample only under one of these four ids, and not when its own title makes that id. */
  const SAMPLE = { 'demo-weekly-report': 'Weekly sales report', 'demo-monthly-statement': 'Monthly statement to Accounts', 'demo-timesheet': 'Submit the timesheet', 'demo-backup-check': 'Check that the weekly backup ran' };
  const slug = (t) => str(t).toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40).replace(/^-|-$/g, '') || 'routine';
  /* ser(name): the routine of that name, for a task that one opened */
  M.isSample = function (c, id, d, ser) {
    if (isObj(d) && d.demo) return true; const k = str(id); if (c === 'series') return !!SAMPLE[k] && slug(d && d.title) !== k; if (/^(tasks|events|mail|news|alerts)$/.test(c) && k.indexOf('demo-') === 0) return true;
    const s = c === 'tasks' && isObj(d) ? str(d.series) : '', r = s && ser ? ser(s) : null; return !!SAMPLE[s] && (r ? M.isSample('series', s, r) : str(d.title) === SAMPLE[s]);
  };
  /* the same by the path alone */
  M.samplePath = (p) => { const m = /^(\w+)\/(.+)$/.exec(str(p)); if (!m) return false; const r = /^R-(.+)-\d{4}(?:-.+)?$/.exec(m[2]); return m[1] === 'series' ? !!SAMPLE[m[2]] : /^(tasks|events|mail|news|alerts)$/.test(m[1]) && (m[2].indexOf('demo-') === 0 || (!!r && !!SAMPLE[r[1]])); };
  /* the data as if the sample were not there. Up to 3.8.2 its New Year's Day had no mark: while the sample is here, and it is the only holiday, it is the sample's */
  M.withoutSample = function (data) {
    const out = {}; let here = !!(((data && data.config) || {}).workspace || {}).demo; const R = (data && data.series) || {}, ser = (s) => R[s] || Object.keys(R).map((k) => R[k]).find((r) => isObj(r) && r.key === s); for (const c of Object.keys(data || {})) { out[c] = {}; for (const id of Object.keys(data[c] || {})) { const d = data[c][id]; if (c !== 'config' && M.isSample(c, id, d, ser)) { here = true; continue; } out[c][id] = d; } }
    const C = out.config || {}, h = C.holidays, only = h && arr(h.items).length === 1 ? h.items[0] : null; if (here && only && str(only.name) === 'New Year\'s Day' && !str(h.source) && /-01-01$/.test(str(only.date))) delete C.holidays; for (const k of ['rules', 'holidays']) if (C[k] && arr(C[k].items).some((x) => x && x.demo)) C[k] = Object.assign({}, C[k], { items: C[k].items.filter((x) => !(x && x.demo)) });
    return out;
  };

  /* ---------- notes and history ---------- */
  const lineKey = (l) => (isObj(l) ? str(l.d) + '|' + str(l.by || '') + '|' + norm(l.t) : '|' + norm(l));
  M.lineKey = lineKey;
  const KEEP_AUTO = 60;
  /* the owner's notes are never dropped; only the oldest automatic lines go when there are very many */
  M.trimLog = function (log) { const rows = arr(log).filter((l) => isObj(l) && str(l.t)); let over = rows.filter((l) => l.by !== 'me').length - KEEP_AUTO; return over > 0 ? rows.filter((l) => l.by === 'me' || over-- <= 0) : rows; };
  M.joinLog = function (a, b) {
    const seen = new Set(arr(a).map(lineKey)), add = arr(b).filter((l) => isObj(l) && str(l.t) && !seen.has(lineKey(l)) && seen.add(lineKey(l)));
    if (!add.length) return arr(a);
    return M.trimLog(arr(a).concat(add).map((l, i) => [l, i]).sort((x, y) => ms(x[0].d) - ms(y[0].d) || x[1] - y[1]).map((x) => x[0]));
  };
  /* steps are joined by their words; a tick from either side stays */
  const joinSubs = (a, b) => { const out = arr(a).map((x) => Object.assign({}, x)), at = new Map(out.map((x, i) => [norm(x.t), i])); for (const x of arr(b)) { if (!isObj(x) || !str(x.t)) continue; const i = at.get(norm(x.t)); if (i == null) { at.set(norm(x.t), out.length); out.push({ t: str(x.t), d: !!x.d }); } else if (x.d && !out[i].d) out[i].d = true; } return out; };

  /* ---------- one document into another ---------- */
  /* fields that travel together: the first one decides for the rest */
  const GROUPS = { tasks: [['status', 'closed', 'closed_by']], alerts: [['status', 'resolved_at']], events: [['date', 'start', 'end', 'all_day']] };
  /* set by the owner or the page only: taken over once, never changed by an update */
  const OWNERS = { tasks: ['pin', 'quad', 'snooze', 'due0'], events: ['quad'], series: ['since', 'next'] };
  /* identity: kept once it is there */
  const FIXED = { tasks: ['key', 'source', 'opened', 'series', 'period'], events: ['source'], series: ['key'], alerts: ['date'] };
  const JOIN = { tasks: ['mail'], events: ['gids'], alerts: [] };
  const LIVES = { hint: 1 }; /* Claude's own remark: an empty one clears it */
  const closedByOwner = (d) => !!d.status && d.status !== 'open' && d.closed_by === 'me';

  /* whose value wins for one field? true = take the incoming one */
  const takes = function (f, cur, inc, o) {
    const cv = cur[f], iv = inc[f], c = own(cur, f, o.outerCur), i = own(inc, f, o.outerInc);
    if (LIVES[f]) return !o.older;
    if (c.sure) return i.sure && i.t > c.t; /* the owner set it here: only a newer change by the owner elsewhere beats that */
    if (i.sure) return i.t >= c.t; /* the owner set it elsewhere, after anything done here */
    if (iv === null) return !c.t || i.t >= c.t; /* an explicit "clear this" from Claude */
    if (blank(iv) && !blank(cv)) return false; /* an empty field never erases a filled one */
    if (c.t && i.t < c.t) return false; /* 3.0 document: the owner touched it after the incoming copy was made */
    return !o.older || blank(cv); /* a file older than what is here only fills gaps */
  };
  const takesStatus = function (coll, cur, inc, o) {
    const c = own(cur, 'status'), i = own(inc, 'status'), curOpen = coll === 'tasks' ? cur.status === 'open' || !cur.status : cur.status !== 'resolved', incOpen = coll === 'tasks' ? inc.status === 'open' || !inc.status : inc.status !== 'resolved';
    if (c.sure) return i.sure && i.t > c.t;
    if (i.sure) return i.t >= c.t;
    if (coll === 'tasks') {
      if (closedByOwner(cur)) return false;
      if (curOpen && !incOpen) return inc.closed_by === 'me' ? i.t >= c.t : !o.older && (!c.t || i.t >= c.t || o.at > c.t); /* the owner's tick on another copy, or proof that the work is done */
      return !o.older && (!c.t || i.t >= c.t);
    }
    if (!curOpen && incOpen && c.t) return false; /* the owner resolved it */
    return !(c.t && i.t < c.t) && !o.older;
  };

  /* returns only what changes in cur; {} when nothing does. kept lists the fields where the owner's word stood against the incoming one. */
  M.mergeDoc = function (coll, cur, inc, o) {
    o = Object.assign({}, o); const patch = {}, kept = [], held = new Set(), ci = ms(inc.claude_at) || ms(o.exported), cc = ms(cur.claude_at); o.older = !!(ci && cc && ci < cc); o.at = ci;
    const done = new Set(['id', 'mine', 'me_at', 'claude_at']), put = (f, v) => { if (!same(cur[f], v)) patch[f] = copy(v); };
    for (const g of GROUPS[coll] || []) {
      const lead = g[0]; for (const f of g) done.add(f);
      /* an update names only what changed: a new hour on the same day comes without the day */
      if (coll === 'events' && inc[lead] === undefined && g.some((f) => inc[f] !== undefined)) inc = Object.assign({}, inc, { [lead]: cur[lead] });
      /* the day and the hours belong together: one that the owner set here, and that the other side does not answer with a newer word, keeps them all. The newer marks of what was not taken stay out, else both copies would claim their own day for good */
      const diff = coll === 'events' ? g.filter((f) => inc[f] !== undefined && !same(cur[f] == null ? '' : cur[f], inc[f] == null ? '' : inc[f])) : [];
      if (diff.some((f) => { const c = own(cur, f), i = own(inc, f); return c.sure && !(i.sure && i.t > c.t); })) { kept.push(lead); for (const f of diff) held.add(f); continue; }
      if (inc[lead] === undefined || g.every((f) => inc[f] === undefined || same(cur[f] == null ? '' : cur[f], inc[f] == null ? '' : inc[f]))) continue;
      if (lead === 'status' ? takesStatus(coll, cur, inc, o) : takes(lead, cur, inc, o)) { for (const f of g) if (inc[f] !== undefined) put(f, inc[f]); else if (lead === 'status' && cur[f]) put(f, ''); } else kept.push(lead);
      /* only a new day was given: the hours stay, on that day */
      if (coll === 'events' && patch.date && YMD.test(str(cur.date))) { const n = Math.round((ms(patch.date) - ms(cur.date)) / 864e5); for (const f of ['start', 'end']) if (inc[f] === undefined && str(cur[f])) put(f, M.shiftDay(M.fullTime(cur.date, cur[f]), n)); }
    }
    for (const f of Object.keys(inc)) {
      if (done.has(f)) continue; const iv = inc[f], cv = cur[f]; if (iv === undefined || same(cv, iv)) continue;
      if (f === 'log') { const j = M.joinLog(cv, iv); if (j.length !== arr(cv).length || !same(j, arr(cv))) put(f, j); continue; }
      if (f === 'subs') { const c = own(cur, f), i = own(inc, f); if (c.sure && !(i.sure && i.t > c.t)) { if (!same(joinSubs(cv, iv), arr(cv))) kept.push(f); } else if (i.sure && i.t > c.t) put(f, iv); else put(f, joinSubs(cv, iv)); continue; }
      if ((JOIN[coll] || []).includes(f)) { const u = union(cv, iv); if (u.length !== arr(cv).length) put(f, u); continue; }
      if ((OWNERS[coll] || []).includes(f)) { const c = own(cur, f), i = own(inc, f); if (i.sure && i.t > c.t) put(f, iv); else if (blank(cv) && !blank(iv) && iv !== false && !c.t) put(f, iv); continue; }
      if ((FIXED[coll] || []).includes(f)) { if (blank(cv) && !blank(iv)) put(f, iv); continue; }
      if (takes(f, cur, inc, o)) put(f, iv === null ? '' : iv); else if (!blank(iv)) kept.push(f);
    }
    /* marks from both sides, the newest time for each field */
    const real = Object.keys(patch).length > 0;
    if (isObj(inc.mine)) { const m = Object.assign({}, isObj(cur.mine) ? cur.mine : cur.me_at ? { '*': cur.me_at } : {}); for (const f in inc.mine) if (!held.has(f)) m[f] = later(m[f], inc.mine[f]); if (!same(m, cur.mine)) patch.mine = m; }
    else if (isObj(cur.mine) && inc.me_at && real && ms(inc.me_at) > ms(cur.mine['*'])) patch.mine = Object.assign({}, cur.mine, { '*': inc.me_at });
    if (inc.me_at && ms(inc.me_at) > ms(cur.me_at) && (real || patch.mine)) patch.me_at = inc.me_at;
    if (inc.claude_at && ms(inc.claude_at) > ms(cur.claude_at) && real) patch.claude_at = inc.claude_at; /* a new stamp alone is not a change */
    return { patch, kept };
  };

  /* ---------- routines and their periods ---------- */
  M.sameSeries = (t, r) => { const s = str(t && t.series); return !!s && (s === str(r.id) || s === str(r.key)); };
  const PERIOD = /(\d{4}-W\d{2}|\d{4}-\d{2}-\d{2}|\d{4}-\d{2}(?:-w(?:\d{1,2}|last))?)$/;
  const shape = (k) => (/W\d{2}$/.test(k) ? 'week' : YMD.test(k) ? 'day' : /^\d{4}-\d{2}$/.test(k) ? 'month' : k ? 'wd' : '');
  /* the period a routine task stands for, read from its id or its label */
  M.periodOf = (t) => { for (const s of [t && t.key, t && t.id]) { const m = PERIOD.exec(str(s)); if (m) return m[1]; } return ''; };
  const firstDue = (t) => str(t.due0) || str(t.due);
  /* is this task the one for period p { key, label, due } of routine r? The period in its id decides; without one, the first due date or the label does. */
  /* A rule that names one day in each week, month or year: moving that day does not make a second task for the same week, month or year */
  const once = (r) => { const u = isObj(r && r.rule) ? r.rule : null; return !!u && (u.unit === 'week' ? arr(u.days).length < 2 : (u.unit === 'month' || u.unit === 'year') && (u.by === 'weekday' || u.by === 'workday' || arr(u.dates).length < 2)); };
  M.isPeriod = function (t, r, p) {
    if (!M.sameSeries(t, r)) { const k = str(t.key), id = str(t.id); if (![r.key, r.id].some((x) => str(x) && (k === x + '-' + p.key || id === 'R-' + x + '-' + p.key || id === 'S-' + x + '-' + p.key))) return false; }
    const tp = M.periodOf(t); if (tp && p.key && shape(tp) === shape(p.key)) return tp === p.key || (once(r) && !!p.label && norm(t.period) === norm(p.label));
    return (!!p.due && firstDue(t) === p.due) || (!!p.label && norm(t.period) === norm(p.label));
  };

  /* What the owner wants to remember each time: the next step of the task that opens. Up to 3.6 a routine that Claude proposed kept the reason for
     proposing it in "note" ("why" holds it now). Such a routine was taken over in one save, so its marks for "suggested" and "note" are of one time: that note is no next step */
  M.routineNote = function (r) { const m = isObj(r.mine) ? r.mine : {}, reason = !str(r.why) && (!!r.suggested || (!!m.suggested && (!m.note || m.note === m.suggested))); return reason ? '' : str(r.note).slice(0, 300); };
  /* A deadline alert is over when its work is closed, or when its day has passed and no open task still carries it. What the owner said about the alert stands. */
  M.alertOver = function (a, tasks, today) {
    if (!isObj(a) || a.type !== 'deadline' || a.status === 'resolved' || own(a, 'status').sure) return false; const T = isObj(tasks) ? tasks : {}, shut = (t) => t.status === 'done' || t.status === 'dropped', t = T[str(a.task)];
    if (t) return shut(t); if (!YMD.test(str(a.due)) || a.due >= today) return false; return !(arr(a.mail).length && Object.keys(T).some((k) => isObj(T[k]) && !shut(T[k]) && hit(T[k].mail, a.mail)));
  };
  /* the task a routine opens for one period; the page and the helper make the same one */
  M.routineTask = (r, p) => { const sk = r.key || r.id; return Object.assign(r.demo ? { demo: true } : {}, { title: r.title, source: 'routine', area: r.area || '', kind: 'action', status: 'open', priority: r.priority || 'Normal', opens: p.opens, due: p.due, deadline: '', period: p.label || '', series: sk, key: sk + '-' + p.key, who: r.who || '', next: M.routineNote(r), log: [], mail: [], opened: p.opens, closed: '', closed_by: '', snooze: '', hint: '', cat: r.cat || '', quad: '', bin: '', event: '', me_at: '', claude_at: '' }); };
  /* ---------- the dates of a routine ----------
     One engine for the page and for the helper Claude runs, so a routine keeps opening for somebody who uses only the phone for months: the helper counts the dates itself.
     x is what it has to know of the place it runs in: today(), workdays(), workday(y), weekStart() and short(y), a day as it is written there. */
  const utc = (y) => new Date(y + 'T12:00:00Z'), iso = (d) => d.toISOString().slice(0, 10), pad2 = (n) => String(n).padStart(2, '0'), isDay = (y) => typeof y === 'string' && YMD.test(y) && utc(y).getUTCDate() === Number(y.slice(8)), DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], MONL = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const addDays = (y, n) => { const d = utc(y); d.setUTCDate(d.getUTCDate() + n); return iso(d); }, addMonths = (y, n) => { const d = utc(y.slice(0, 7) + '-01'); d.setUTCMonth(d.getUTCMonth() + n); return iso(d); }, monthEnd = (y) => addDays(addMonths(y, 1), -1), diff = (a, b) => Math.round((utc(b) - utc(a)) / 864e5), dow = (y) => utc(y).getUTCDay(), monthName = (y) => MONL[Number(y.slice(5, 7)) - 1] + ' ' + y.slice(0, 4);
  /* the name of a week, as D.weekKey has it (00-util.js says why it counts one more in 2027) */
  const weekKey = (y) => { const d = utc(y); d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7)); const yr = d.getUTCFullYear(); return yr + '-W' + pad2(Math.ceil(((d - Date.UTC(yr, 0, 1)) / 864e5 + 1) / 7)); };
  const num = (v, d) => (isFinite(Number(v)) && v !== '' && v != null ? Number(v) : d), uniq = (a) => Array.from(new Set(a)).sort((p, q) => p - q);
  M.dates = function (x) {
    const E = {}, pretty = (y) => DOW[dow(y)] + ' ' + x.short(y);
    const workBack = (E.workBack = (y) => { let d = y; for (let i = 0; i < 31 && !x.workday(d); i++) d = addDays(d, -1); return d; }), workNext = (E.workNext = (y) => { let d = y; for (let i = 0; i < 31 && !x.workday(d); i++) d = addDays(d, 1); return d; });

    /* which days does a rule name? */
    const len = (y) => Number(monthEnd(y).slice(8)), monIx = (y) => Number(y.slice(0, 4)) * 12 + Number(y.slice(5, 7)) - 1;
    const inMonth = function (r, y) {
      const d = Number(y.slice(8)), L = len(y);
      if (r.by === 'weekday') { if (dow(y) !== r.wd) return false; return r.nth === -1 ? d + 7 > L : Math.ceil(d / 7) === r.nth; }
      if (r.by === 'workday') { if (!x.workday(y)) return false; const ym = y.slice(0, 8); let n = 0; if (r.nwd === -1) { for (let i = d + 1; i <= L; i++) if (x.workday(ym + pad2(i))) return false; return true; } for (let i = 1; i <= d; i++) if (x.workday(ym + pad2(i))) n++; return n === r.nwd; }
      return r.dates.some((n) => (n === -1 ? L : Math.min(n, L)) === d); /* the 31st in a short month is its last day */
    };
    E.occursOn = function (r, y) {
      if (r.unit === 'day') return r.work ? x.workday(y) : diff(r.from, y) >= 0 && diff(r.from, y) % r.every === 0;
      if (r.unit === 'week') { if (!r.days.includes(dow(y))) return false; if (r.every === 1) return true; const ws = (z) => addDays(z, -((dow(z) - r.wkst + 7) % 7)); const w = Math.round(diff(ws(r.from), ws(y)) / 7); return w >= 0 && w % r.every === 0; }
      if (r.unit === 'month') { const m = monIx(y) - monIx(r.from || y); if (r.every > 1 && (m < 0 || m % r.every)) return false; return inMonth(r, y); }
      const yr = Number(y.slice(0, 4)) - Number((r.from || y).slice(0, 4)); if (r.every > 1 && (yr < 0 || yr % r.every)) return false; return r.months.includes(Number(y.slice(5, 7))) && inMonth(r, y);
    };
    /* a rule from storage, made safe */
    E.cleanRule = function (d) {
      d = isObj(d) ? d : {}; const ints = (a, lo, hi, or) => { const v = uniq(arr(a).map(Number).filter((n) => Number.isInteger(n) && ((n >= lo && n <= hi) || (or && n === -1)))); return v; };
      const r = { unit: ['day', 'week', 'month', 'year'].includes(d.unit) ? d.unit : 'month', every: Math.max(1, Math.min(52, Math.round(num(d.every, 1)))), from: isDay(d.from) ? d.from : x.today() };
      if (r.unit === 'day') { r.work = !!d.work; return r; }
      if (r.unit === 'week') { r.days = ints(d.days, 0, 6); if (!r.days.length) r.days = [dow(r.from)]; r.wkst = [0, 1, 6].includes(d.wkst) ? d.wkst : x.weekStart(); return r; }
      r.by = ['date', 'weekday', 'workday'].includes(d.by) ? d.by : 'date';
      if (r.by === 'date') { r.dates = ints(d.dates, 1, 31, true); if (!r.dates.length) r.dates = [Number(r.from.slice(8))]; } else if (r.by === 'weekday') { r.nth = [1, 2, 3, 4, 5, -1].includes(Number(d.nth)) ? Number(d.nth) : 1; r.wd = [0, 1, 2, 3, 4, 5, 6].includes(Number(d.wd)) ? Number(d.wd) : 1; } else r.nwd = Number(d.nwd) === -1 ? -1 : Math.max(1, Math.min(23, Math.round(num(d.nwd, 1))));
      if (r.unit === 'year') { r.months = ints(d.months, 1, 12); if (!r.months.length) r.months = [Number(r.from.slice(5, 7))]; }
      return r;
    };
    const onWeekend = (r) => (r.unit === 'week' ? r.days.some((d) => !x.workdays().includes(d)) : r.by === 'weekday' && !x.workdays().includes(r.wd));
    E.shiftFor = (r) => (onWeekend(r) || (r.unit === 'day' && !r.work) ? 'keep' : 'prior');

    /* the dates that follow from a routine */
    const moved = (y, s) => (s === 'prior' ? workBack(y) : s === 'next' ? workNext(y) : y);
    const back = (y, n, work) => { if (!work) return addDays(y, -n); let d = y; for (let i = 0; i < n; i++) d = workBack(addDays(d, -1)); return d; };
    /* how many months one time of a routine is about: 12 once a year, 3 every quarter. Anything without an even step is about a month */
    E.spanOf = (r) => { const m = r.months || [], n = r.unit === 'month' ? r.every : r.unit === 'year' ? 12 / m.length : 1; return Number.isInteger(n) && 12 % n === 0 && m.every((v, i) => v === m[0] + i * n) ? n : 1; };
    const label = function (r, y, covers) {
      if (r.unit === 'month' || r.unit === 'year') {
        const n = E.spanOf(r), yr = Number(y.slice(0, 4)); if (covers !== 'closed') return n === 12 ? String(yr) : monthName(y); if (n === 12) return String(yr - 1); if (n === 1) return monthName(addMonths(y, -1));
        const a = addMonths(y.slice(0, 5) + '01-01', (Math.ceil(Number(y.slice(5, 7)) / n) - 2) * n), z = addMonths(a, n - 1); return MONL[Number(a.slice(5, 7)) - 1] + ' to ' + monthName(z); /* the quarter before the one it is due in */
      }
      if (r.unit === 'week' && r.days.length === 1) { const ws = addDays(y, -((dow(y) - x.weekStart() + 7) % 7)); return 'Week of ' + x.short(covers === 'closed' ? addDays(ws, -7) : ws); }
      return pretty(y);
    };
    /* key = the date the rule names, before any move, so a holiday added later can never open the same task twice */
    const occKey = (r, y) => (r.by === 'workday' && r.unit !== 'week' && r.unit !== 'day' ? y.slice(0, 7) + '-w' + (r.nwd === -1 ? 'last' : r.nwd) : y);
    E.occurrences = function (s, a, b) {
      const r = E.cleanRule(isObj(s.rule) && !isDay(s.rule.from) && isDay(s.since) ? Object.assign({}, s.rule, { from: s.since }) : s.rule), sh = /* "every 2 weeks" has to count from a day that stays the same */ ['prior', 'next', 'keep'].includes(s.shift) ? s.shift : E.shiftFor(r), n = Math.max(0, Math.min(90, num(s.lead, 0))), out = [];
      for (let y = a, i = 0; y <= b && i < 2400; y = addDays(y, 1), i++) { if (s.until && y > s.until) break; if (!E.occursOn(r, y)) continue; const due = moved(y, sh); out.push({ key: occKey(r, y), on: y, due, opens: back(due, n, s.leadWorking), label: label(r, y, s.covers) }); }
      return out;
    };
    /* the old schedules, day by day: the period(s) open on day T. The name of a period follows the day it is due, its key the day it opens: tasks are stored under that key */
    E.periodsFor = function (r, T) {
      const out = [], fix = (due) => (r.weekend === 'keep' ? due : workBack(due)), mk = (key, lab, opens, due) => { due = fix(due); out.push({ key, label: lab, opens: opens > due ? due : opens, due }); };
      if (r.cadence === 'daily') { if (x.workday(T)) mk(T, pretty(T), T, T); }
      else if (r.cadence === 'weekly') { const ws = addDays(T, -((dow(T) + 6) % 7)), od = (num(r.open_dow, 1) + 6) % 7, dd = (num(r.due_dow, 5) + 6) % 7; let opens = addDays(ws, od); if (opens > T) opens = addDays(opens, -7); const base = addDays(opens, -od); let due = addDays(base, dd); if (due < opens) due = addDays(due, 7); const cl = r.covers === 'closed' ? 7 : 0; mk(weekKey(addDays(base, -cl)), 'Week of ' + x.short(addDays(due, -dd - cl)), opens, due); }
      else if (r.cadence === 'monthly') { const dayIn = (ym, n) => { const L = len(ym + '-01'), v = Math.round(num(n, 1)); return ym + '-' + pad2(v < 1 || v > L ? L : v); }; let ym = T.slice(0, 7), opens = dayIn(ym, r.open_day); if (opens > T) { ym = addMonths(ym + '-01', -1).slice(0, 7); opens = dayIn(ym, r.open_day); } let due = dayIn(ym, r.due_day); if (due < opens) due = dayIn(addMonths(ym + '-01', 1).slice(0, 7), r.due_day); const cl = r.covers === 'closed' ? 1 : 0; mk(addMonths(ym + '-01', -cl).slice(0, 7), monthName(addMonths(due, -cl)), opens, due); }
      return out;
    };
    /* the next n due dates of any routine, from day T on */
    E.nextDue = function (s, n, T) {
      T = T || x.today(); const out = [];
      if (s.cadence === 'custom') { const far = E.cleanRule(s.rule).unit === 'year' ? 2300 : 800; for (const o of E.occurrences(s, addDays(T, -5), addDays(T, far))) { if (o.due >= T) out.push(o); if (out.length >= n) break; } return out; }
      const seen = new Set(); for (let y = T, i = 0; out.length < n && i < (s.cadence === 'monthly' ? 62 + n * 31 : 14 + n * 7); y = addDays(y, 1), i++) for (const p of E.periodsFor(s, y)) if (!seen.has(p.key) && p.due >= T) { seen.add(p.key); out.push(p); } return out;
    };
    /* the periods whose task has to be there on day T. Of a daily routine only the last one: yesterday's is not opened any more */
    E.openOn = function (r, T) {
      if (r.cadence !== 'custom') return E.periodsFor(r, T).filter((p) => p.opens <= T && (!r.since || p.due >= r.since));
      const since = isDay(r.since) ? r.since : T, L = Math.max(0, Math.min(90, num(r.lead, 0)));
      return E.occurrences(r, addDays(T, -75), addDays(T, L * (r.leadWorking ? 2 : 1) + 8)).filter((o) => o.opens <= T && o.due >= since).slice(E.cleanRule(r.rule).unit === 'day' ? -1 : -2);
    };
    return E;
  };
  /* the same engine for data that was read from files: the days come from its own settings. Whether its owner writes 26 Dec or Dec 26 shows in the coming dates the page wrote down */
  M.datesOf = function (data, today) {
    const C = (data && data.config) || {}, ws = isObj(C.workspace) ? C.workspace : {}, wd = uniq(arr(ws.workdays).map(Number).filter((n) => n >= 0 && n <= 6)), days = wd.length ? wd : [1, 2, 3, 4, 5], off = new Set(arr(C.holidays && C.holidays.items).map((h) => h && h.date)), us = Object.values((data && data.series) || {}).some((r) => arr(r && r.next).some((p) => / [A-Z][a-z]{2} \d{1,2}$/.test(str(p && p.label))));
    return M.dates({ today: () => today, workdays: () => days, workday: (y) => days.includes(dow(y)) && !off.has(y), weekStart: () => ([0, 1, 6].includes(ws.weekStart) ? ws.weekStart : 1), short: (y) => { const m = MONL[Number(y.slice(5, 7)) - 1].slice(0, 3), d = Number(y.slice(8)); return us ? m + ' ' + d : d + ' ' + m; } });
  };
  /* Routines due by today. It gives the same tasks as the page, so whichever comes first wins and the other finds them. */
  M.openRoutines = function (data, today) {
    const T = (data && data.tasks) || {}, R = (data && data.series) || {}, del = data && data.meta && data.meta.deleted, list = Object.keys(T).map((id) => Object.assign({}, T[id], { id })), out = [], E = M.datesOf(data, today);
    for (const rid of Object.keys(R)) {
      const r = Object.assign({}, R[rid], { id: rid }); if (!r.active) continue; const sk = r.key || rid;
      for (const p of E.openOn(r, today)) { const id = 'R-' + sk + '-' + p.key; if (T[id] || M.isGone(del, 'tasks/' + id) || list.some((t) => M.isPeriod(t, r, p))) continue; out.push({ path: 'tasks/' + id, op: 'set', data: M.routineTask(r, p) }); }
    }
    return out;
  };

  /* ---------- is it the same thing? ---------- */
  const routineish = (t) => t.source === 'routine' || t.source === 'return' || !!str(t.series), openT = (t) => !t.status || t.status === 'open', stem = (k) => str(k).toLowerCase().replace(/\d+/g, '#');
  /* one routine can hold two pieces of work a month, such as two returns: other words, and keys of which neither is the routine's own */
  const twoOfOne = (a, b, ser) => { const k = [a, b].map((t) => (PERIOD.test(str(t.key)) ? str(t.key).replace(PERIOD, '').replace(/-$/, '') : '')); return !!k[0] && !!k[1] && k[0] !== k[1] && !k.some((x) => ser.includes(x)) && fits(a.title, b.title) < 0.6; };
  const sameRoutine = function (a, b, canon) {
    if (!routineish(a) || !routineish(b)) return false; const sa = canon(str(a.series)), sb = canon(str(b.series)), ka = str(a.key), kb = str(b.key), pa = M.periodOf(a), pb = M.periodOf(b);
    if (ka && ka === kb && PERIOD.test(ka)) return true;
    if (!((sa && sa === sb) || (ka && ka === kb) || (!sa && !sb && M.alike(a.title, b.title) >= 0.8))) return false;
    if (twoOfOne(a, b, [sa, str(a.series), str(b.series)])) return false;
    if (pa && pb && shape(pa) === shape(pb)) return pa === pb;
    return (!!firstDue(a) && firstDue(a) === firstDue(b)) || (!!str(a.period) && norm(a.period) === norm(b.period));
  };
  /* Two tasks with different ids, a is here and b comes in: 1 the same work, 0.5 ask, 0 nothing says so, -1 surely two. A wrong join hides a task, so a doubt is a question.
     x: { canon: a routine's name into its id, talk: one conversation, strangers: other people or another conversation, newer: was b asked after a was closed? null when nobody can tell } */
  const sameWork = function (a, b, x) {
    if (routineish(a) || routineish(b)) return sameRoutine(a, b, x.canon) ? 1 : 0;
    if (a.source === 'mine' && b.source === 'mine') return 0; /* two tasks the owner typed are two tasks */
    const key = !!str(a.key) && a.key === b.key, keys = !key && !!str(a.key) && !!str(b.key) && a.source !== 'mine' && b.source !== 'mine', mail = hit(a.mail, b.mail), talk = x.talk(a, b), link = key || mail || talk, like = M.alike(a.title, b.title), due = !!str(a.due) && a.due === b.due;
    /* Closed here and open there: a later message is a new round of work. What the owner removed stays removed for the whole conversation. */
    if (!openT(a) && openT(b) && !(a.status === 'dropped' && closedByOwner(a) && talk)) { const n = x.newer(a, b); if (n) return 0; if (n === null) return like >= 0.4 ? 0.5 : 0; }
    /* Signs of two: another number or month in the title, another number in the key, last days a week or more apart. One sign is a doubt, two are proof */
    const week = YMD.test(str(a.due)) && YMD.test(str(b.due)) && Math.abs(ms(a.due) - ms(b.due)) >= 7 * 864e5 && !own(a, 'due').sure && !(key && (mail || /\d/.test(a.key)));
    const other = apartBy(a.title, b.title), signs = [other, keys && stem(a.key) === stem(b.key), week].filter(Boolean).length; if (signs > 1 || (other && !link)) return -1;
    if (signs) return like >= (link ? 0.4 : 0.5) ? 0.5 : 0; /* without a shared key, mail or conversation, another last day rather says that they are two */
    if (key) return like >= 0.5 || mail || talk || due ? 1 : 0.5;
    if ((mail || talk) && fits(a.title, b.title) >= 0.6) return 1;
    if ((like >= 0.9 && due) || (like === 1 && !str(a.due) && !str(b.due))) return !link && (keys || x.strangers(a, b)) ? 0.5 : 1;
    return 0;
  };
  /* one id, two different things: numbers such as T101 or A7 get used again when a file was made without the current data */
  const NUMBERED = /^[A-Za-z]{1,2}\d{1,5}$/;
  const clash = function (id, a, b) { if (!NUMBERED.test(id) || !str(a.title) || !str(b.title)) return false; if (str(a.key) && a.key === b.key) return false; if (hit(a.mail, b.mail)) return false; if (M.alike(a.title, b.title) >= 0.34) return !!str(a.key) && !!str(b.key) && apartBy(a.title, b.title); return str(a.opened || a.date) !== str(b.opened || b.date) || (!!str(a.key) && !!str(b.key)); };
  /* Claude calls new documents new-1, new-2: the merge gives them the next free number, so a number is never used twice */
  const FRESH = /^new-/i;
  const freeId = (id, taken, letter) => { const m = FRESH.test(id) ? [id, letter] : /^([A-Za-z]{1,2})(\d{1,5})$/.exec(id); if (m) { const top = taken.top || (taken.top = {}); if (top[m[1]] === undefined) { top[m[1]] = 0; for (const k of taken) { const x = /^([A-Za-z]{1,2})(\d{1,5})$/.exec(k); if (x && x[1] === m[1]) top[m[1]] = Math.max(top[m[1]], Number(x[2])); } } return m[1] + (++top[m[1]]); } for (let i = 2; ; i++) if (!taken.has(id + '-' + i)) return id + '-' + i; };

  const sameRow = (a, b) => (str(a.thread) && str(b.thread) ? a.thread === b.thread : (norm(a.subject) === norm(b.subject) && norm(a.from) === norm(b.from)) || (norm(a.subject) === norm(b.subject) && !!str(a.time) && a.time === b.time));
  const rowClash = (a, b) => (str(a.thread) && str(b.thread) ? a.thread !== b.thread : !!norm(a.subject) && !!norm(b.subject) && !sameRow(a, b) && M.alike(a.subject, b.subject) < 0.34 && norm(a.from) !== norm(b.from));

  /* ---------- one mail day into another ---------- */
  const joinAtt = (a, b) => { const out = arr(a).map((x) => Object.assign({}, x)); for (const x of arr(b)) { if (!isObj(x)) continue; const i = out.findIndex((y) => norm(y.name) === norm(x.name)); if (i < 0) { out.push(x); continue; } const old = out[i]; out[i] = old.read === true && x.read !== true ? old : Object.assign({}, old, x); for (const k of ['tasks', 'events', 'people']) if (arr(old[k]).length || arr(x[k]).length) out[i][k] = union(old[k], x[k]); } return out; };
  const mergeRow = function (cur, inc, o) {
    const out = Object.assign({}, cur);
    for (const f of Object.keys(inc)) {
      if (f === 'id' || f === 'mine') continue; const iv = inc[f], cv = cur[f]; if (same(cv, iv)) continue;
      if (f === 'att') { out.att = joinAtt(cv, iv); continue; }
      if (f === 'n') { out.n = Math.max(Number(cv) || 0, Number(iv) || 0) || 1; continue; }
      if (takes(f, cur, inc, o)) out[f] = iv === null ? '' : iv;
    }
    if (isObj(inc.mine)) { out.mine = Object.assign({}, cur.mine); for (const f in inc.mine) out.mine[f] = later(out.mine[f], inc.mine[f]); }
    return out;
  };
  const mergeMail = function (cur, inc, o) {
    const patch = {}, older = !!(inc.read_to && cur.read_to && ms(inc.read_to) < ms(cur.read_to)), oo = Object.assign({}, o, { outerCur: cur, outerInc: inc, older }), rows = arr(cur.rows).slice(), at = new Map(rows.map((r, i) => [String(r.id), i]));
    for (const r of arr(inc.rows)) { if (!isObj(r)) continue; const i = at.get(String(r.id)); if (i == null) { at.set(String(r.id), rows.length); rows.push(copy(r)); } else rows[i] = mergeRow(rows[i], r, oo); }
    if (!same(rows, arr(cur.rows))) patch.rows = rows;
    for (const f of Object.keys(inc)) { if (['id', 'rows', 'mine', 'me_at', 'box', 'date', 'read_to', 'counts'].includes(f)) continue; if (!blank(inc[f]) && !same(cur[f], inc[f]) && (!older || blank(cur[f]))) patch[f] = copy(inc[f]); }
    if (inc.read_to && ms(inc.read_to) > ms(cur.read_to)) patch.read_to = inc.read_to;
    if (isObj(inc.counts) && !older && !same(cur.counts, inc.counts)) patch.counts = inc.counts;
    if (inc.me_at && ms(inc.me_at) > ms(cur.me_at)) patch.me_at = inc.me_at;
    return patch;
  };

  /* ---------- what was deleted, and what was renamed ---------- */
  /* meta/deleted: { ids: { "tasks/M1": time }, alias: { "cat/Study": "Learning" } } */
  M.isGone = (del, path) => !!(isObj(del) && isObj(del.ids) && del.ids[path]);
  M.bury = function (del, paths, at) { /* returns the new meta/deleted document; the oldest entries go after a year or past 3,000 */
    const ids = Object.assign({}, isObj(del) && isObj(del.ids) ? del.ids : {}); for (const p of paths) ids[p] = at;
    const list = Object.keys(ids).filter((p) => ms(at) - ms(ids[p]) < 366 * 864e5).sort((a, b) => ms(ids[b]) - ms(ids[a])).slice(0, 3000), out = {}; for (const p of list) out[p] = ids[p];
    return Object.assign({}, isObj(del) ? del : {}, { ids: out });
  };
  M.unbury = (del, paths) => { const ids = Object.assign({}, isObj(del) && isObj(del.ids) ? del.ids : {}); if (!paths.some((p) => ids[p])) return isObj(del) ? del : {}; for (const p of paths) delete ids[p]; return Object.assign({}, isObj(del) ? del : {}, { ids }); };
  const follow = (alias, kind, v) => { let x = v; for (let i = 0; i < 8 && alias[kind + '/' + x] !== undefined; i++) x = alias[kind + '/' + x]; return x; };

  /* ---------- everything ---------- */
  /* opt: { kind: 'update' | 'backup' | 'run', now, exported, tz: the owner's time zone }
     Returns { writes: [{ path, op: 'set' | 'merge', data }], stats }. Applying the writes to base gives the merged data. */
  M.plan = function (base, incoming, opt) {
    opt = Object.assign({ kind: 'update', now: '', exported: '', tz: '' }, opt); base = base || {}; const today = YMD.test(str(opt.now).slice(0, 10)) ? str(opt.now).slice(0, 10) : str(opt.exported).slice(0, 10);
    const inc = copy(incoming || {}), B = (c) => (isObj(base[c]) ? base[c] : {}), I = (c) => (isObj(inc[c]) ? inc[c] : {}), withId = (id, d) => Object.assign({}, d, { id });
    const writes = [], stats = { added: {}, updated: {}, same: 0, kept: [], deleted: [], joined: [], renumbered: [], skipped: [], maybe: [] }, bump = (o, c) => { o[c] = (o[c] || 0) + 1; }, wrote = new Map();
    const del = isObj(B('meta').deleted) ? B('meta').deleted : {}, alias = isObj(del.alias) ? del.alias : {}, gone = (p) => M.isGone(del, p), o = { exported: opt.exported };
    const live = {}; /* what each collection will hold, so two incoming documents are checked against each other too */
    for (const c of M.COLLS) live[c] = Object.assign({}, B(c));
    const sample = (c, id, d) => M.isSample(c, id, d, (s) => live.series[s] || I('series')[s]); /* sample data meets nothing but itself: it is not joined to real work, in either direction */
    const add = (c, id, d) => { const doc = copy(d); delete doc.id; for (const k of Object.keys(doc)) if (doc[k] === null) doc[k] = ''; writes.push({ path: c + '/' + id, op: 'set', data: doc }); wrote.set(c + '/' + id, writes[writes.length - 1]); live[c][id] = doc; bump(stats.added, c); };
    const change = (c, id, patch) => { if (!Object.keys(patch).length) { stats.same++; return; } const w = wrote.get(c + '/' + id); if (w) Object.assign(w.data, patch); else { writes.push({ path: c + '/' + id, op: 'merge', data: patch }); wrote.set(c + '/' + id, writes[writes.length - 1]); bump(stats.updated, c); } live[c][id] = Object.assign({}, live[c][id], patch); };

    /* names the owner changed since: an old name follows to the new one */
    if (Object.keys(alias).length) { const fix = (d) => { if (d.cat) d.cat = follow(alias, 'cat', d.cat); if (d.area) d.area = follow(alias, 'space', d.area); }; for (const c of ['tasks', 'events', 'series', 'alerts']) for (const id in I(c)) if (isObj(I(c)[id])) fix(I(c)[id]); for (const id in I('mail')) for (const r of arr(I('mail')[id].rows)) if (isObj(r)) fix(r); }

    /* mail first: rows get their final ids, so tasks can point at them */
    const rowMap = {}, dayMap = {};
    for (const id of Object.keys(I('mail'))) {
      const d = I('mail')[id]; if (!isObj(d)) continue; let to = id;
      if (!live.mail[id] && d.box && d.date && !sample('mail', id, d)) { const hitId = Object.keys(live.mail).find((k) => live.mail[k].box === d.box && live.mail[k].date === d.date && !sample('mail', k, live.mail[k])); if (hitId) to = hitId; else if (FRESH.test(id)) to = d.date + '_' + d.box; }
      dayMap[id] = to; const have = arr(live.mail[to] && live.mail[to].rows), ids = new Set(have.map((r) => String(r.id)));
      d.rows = arr(d.rows).filter(isObj).map((r, n) => { const rid = str(r.id) || to + '#' + (n + 1), old = have.find((x) => String(x.id) === rid); let nid = rid;
        if (!old || rowClash(old, r)) { const twin = have.find((x) => sameRow(x, r)); if (twin) nid = String(twin.id); else if (old) { for (let i = 2; ids.has(nid); i++) nid = rid + '-' + i; stats.renumbered.push(rid + ' is now ' + nid); } }
        ids.add(nid); if (nid !== rid) rowMap[rid] = nid; return Object.assign({}, r, { id: nid }); });
    }
    const refs = (list) => arr(list).map((x) => rowMap[x] || x);

    /* tasks: which one here is it? */
    const isOpen = (t) => !t.status || t.status === 'open', taskMap = {}, used = new Set(), T = I('tasks'), ids = Object.keys(T).filter((id) => isObj(T[id]));
    const apart = {}; for (const id of ids) { apart[id] = new Set(arr(T[id].not_same).map(String)); delete T[id].not_same; } /* whoever made the file read both and says they are two */
    const rowTask = {}; for (const m of Object.values(live.mail)) for (const r of arr(m.rows)) if (r && r.task) rowTask[r.id] = r.task;
    for (const k in live.tasks) for (const r of arr(live.tasks[k].mail)) if (!rowTask[r] || !live.tasks[rowTask[r]]) rowTask[r] = k;
    /* a new task without the day it was found: a file from Claude is of today. Without it, a new request about work that is closed would count as the closed work */
    if (opt.kind === 'update') { const day = YMD.test(str(opt.exported).slice(0, 10)) ? str(opt.exported).slice(0, 10) : today; for (const id of ids) if (!live.tasks[id] && !str(T[id].opened) && day) T[id].opened = day; }
    for (const id of ids) { const t = T[id]; if (t.mail !== undefined) t.mail = refs(t.mail); if ((sample('tasks', id, t) && !FRESH.test(id)) || (live.tasks[id] && !FRESH.test(id) && !clash(id, live.tasks[id], t))) { taskMap[id] = id; used.add(id); } }
    const named = new Set(used); /* tasks the file calls by their own id: whoever made it knows them, so a new one beside them is meant */
    const serOf = {}; for (const src of [I('series'), live.series]) for (const k of Object.keys(src)) if (isObj(src[k])) { if (str(src[k].key)) serOf[str(src[k].key)] = k; serOf[k] = k; } const canon = (x) => serOf[x] || x;
    const loose = ids.filter((id) => !taskMap[id]), index = Object.keys(live.tasks).filter((k) => !sample('tasks', k, live.tasks[k])).map((k) => withId(k, live.tasks[k])), byId = new Map(index.map((x) => [x.id, x]));
    /* what the mail rows say about a task: its conversations, who wrote, and when */
    const rowOf = {}, rowsOf = {}; for (const src of [live.mail, I('mail')]) for (const m of Object.values(src)) for (const r of arr(m && m.rows)) if (isObj(r)) rowOf[r.id] = Object.assign({}, rowOf[r.id], r, { day: str(m.date) });
    for (const r in rowTask) (rowsOf[rowTask[r]] = rowsOf[rowTask[r]] || []).push(r);
    const facts = (rows) => { const f = { rows: new Set(rows), th: new Set(), from: new Set(), sub: new Set(), again: new Set() }; for (const id of f.rows) { const r = rowOf[id]; if (!r) continue; if (str(r.thread)) f.th.add(str(r.thread)); if (!str(r.from)) continue; f.from.add(norm(r.from)); const k = norm(r.from) + '|' + norm(plain(r.subject)); f.sub.add(k); if (norm(plain(r.subject)) && AGAIN.test(str(r.subject))) f.again.add(k); } return f; };
    const fact = new Map(index.map((x) => [x.id, facts(arr(x.mail).concat(rowsOf[x.id] || []))])); for (const id of loose) fact.set('in ' + id, facts(arr(T[id].mail)));
    const F = (t) => fact.get(t.in ? 'in ' + t.id : t.id), clockOf = (t) => { try { return new Date(t).toLocaleString('sv-SE', { timeZone: opt.tz || undefined }).slice(0, 16); } catch (e) { return new Date(t).toISOString().slice(0, 16).replace('T', ' '); } };
    const talk = (a, b) => { const A = F(a), B = F(b); return share(A.th, B.th) > 0 || share(B.again, A.sub) > 0; }; /* the same thread, or a "Re:" or "Reminder:" that came as a mail of its own */
    const strangers = (a, b) => { const A = F(a), B = F(b), x = says(a.who).w, y = says(b.who).w; return (x.size > 0 && y.size > 0 && !share(x, y)) || (A.th.size > 0 && B.th.size > 0 && !talk(a, b)) || (A.from.size > 0 && B.from.size > 0 && !share(A.from, B.from)); };
    /* on the day of the tick itself the clock decides: was the mail there when the owner ticked it off? */
    const newer = (a, b) => { const fresh = arr(b.mail).filter((r) => !arr(a.mail).includes(r)); if (arr(b.mail).length ? !fresh.length : str(a.key) && a.key === b.key) return false; if (str(b.opened) !== str(a.closed) || !fresh.length) return str(b.opened) > str(a.closed); const tick = own(a, 'status').t || ms(a.claude_at), at = fresh.map((r) => (rowOf[r] && str(rowOf[r].time) ? rowOf[r].day + ' ' + str(rowOf[r].time).padStart(5, '0') : '')); return !tick || at.includes('') ? null : at.some((t) => t > clockOf(tick)); };
    const rules = { canon, talk, strangers, newer };
    /* only what shares a key, a mail, a conversation, a routine or enough words is compared, so two large trackers join in a moment */
    const by = new Map(), tagsOf = (t) => { const f = F(t); return [].concat(str(t.key) ? 'k ' + t.key : [], Array.from(f.rows, (r) => 'r ' + r), Array.from(f.th, (r) => 't ' + r), Array.from(f.sub, (r) => 's ' + r), routineish(t) ? (str(t.series) ? 'q ' + canon(str(t.series)) : []) : []); }, file = (k, id) => { const l = by.get(k); if (l) l.push(id); else by.set(k, [id]); };
    for (const x of index) { for (const k of new Set(tagsOf(x))) file(k, x.id); for (const w of says(x.title).w) file('w ' + w, x.id); }
    const near = {}, pairs = [], unsure = new Set(), sure = new Set(), isTwo = (id, x) => sure.has(id + '|' + x.id); /* near: what has at least four words in ten in common */
    for (const id of loose) { const t = Object.assign(withId(id, T[id]), { in: true }), n = new Map(), W = says(t.title).w, c = new Set(); for (const k of tagsOf(t)) for (const x of by.get(k) || []) c.add(x); for (const w of W) for (const x of by.get('w ' + w) || []) n.set(x, (n.get(x) || 0) + 1);
      near[id] = index.filter((x) => n.has(x.id) && n.get(x.id) / (W.size + says(x.title).w.size - n.get(x.id)) >= 0.4); for (const x of near[id]) c.add(x.id);
      for (const k of c) { const x = byId.get(k); if (apart[id].has(k)) continue; const v = sameWork(x, t, rules); if (v < 1 && v) unsure.add(id + '|' + k); if (v < 0) sure.add(id + '|' + k); if (v > 0) pairs.push({ id, k, v, s: (str(t.key) && t.key === x.key ? 4 : 0) + (hit(x.mail, t.mail) ? 2 : 0) + (talk(x, t) ? 1 : 0) + 2 * M.alike(x.title, t.title) + (str(t.due) && t.due === x.due ? 1 : 0) + (isOpen(x) ? 0.5 : 0) }); } }
    pairs.sort((a, b) => b.s - a.s); /* the best pair first, not the first that fits */
    const asked = new Set(), ask = (id, k, why) => { asked.add(id); const x = live.tasks[k]; stats.maybe.push({ id, title: str(T[id].title), like: k, why: why + ' ' + k + ' "' + str(x.title) + '"' + (YMD.test(str(x.due)) && x.due !== T[id].due ? ', due ' + x.due : '') + (isOpen(x) ? '' : x.status === 'dropped' ? ', which was removed' : ', which is closed') }); };
    for (const p of pairs) { if (p.v < 1 || taskMap[p.id] || asked.has(p.id) || used.has(p.k)) continue; const x = live.tasks[p.k], twin = pairs.find((q) => q !== p && q.id === p.id && q.v === 1 && q.s === p.s && !used.has(q.k) && str(live.tasks[q.k].key) !== str(x.key)); if (twin && isOpen(x)) { ask(p.id, p.k, 'it fits ' + twin.k + ' as well as'); continue; } taskMap[p.id] = p.k; used.add(p.k); }
    /* The same mail read again, in other words. One task came from it and one comes in: the same work, if the words fit a little, or if the owner made, closed or removed that task. */
    for (const id of loose) { if (taskMap[id] || asked.has(id) || routineish(T[id])) continue; const m = arr(T[id].mail).map((r) => rowTask[r]).find((k) => k && live.tasks[k] && !used.has(k) && !apart[id].has(k) && !unsure.has(id + '|' + k) && !routineish(live.tasks[k]) && (live.tasks[k].source === 'mine' || !isOpen(live.tasks[k]) || fits(T[id].title, live.tasks[k].title) >= 0.3) && !(!isOpen(live.tasks[k]) && arr(T[id].mail).some((r) => !arr(live.tasks[k].mail).includes(r)))); if (!m) continue; const rivals = loose.filter((x) => !taskMap[x] && hit(T[x].mail, live.tasks[m].mail)), others = index.filter((x) => x.id !== m && !routineish(x) && hit(x.mail, T[id].mail)); if (rivals.length === 1 && !others.length) { taskMap[id] = m; used.add(m); } }
    /* What is left is said out loud, and stays two until somebody decides. A task the file calls by its own id is known to whoever made it, so a new one beside it is meant. */
    const left = (id) => !taskMap[id] && !asked.has(id) && !routineish(T[id]) && isOpen(T[id]);
    for (const p of pairs) if (p.v < 1 && left(p.id) && !used.has(p.k)) { const x = byId.get(p.k), t = T[p.id]; ask(p.id, p.k, hit(x.mail, t.mail) ? 'from the same mail as' : talk(x, { id: p.id, in: true }) ? 'the same mail thread as' : str(x.key) && x.key === t.key ? 'the same key as' : 'the same words as'); }
    for (const id of loose) { const m = arr(T[id].mail); if (!left(id) || !m.length) continue; const c = (by.get('r ' + m[0]) || []).map((k) => byId.get(k)).filter((x) => !routineish(x) && !apart[id].has(x.id) && !used.has(x.id) && !isTwo(id, x) && m.every((r) => arr(x.mail).includes(r))).sort((a, b) => M.alike(b.title, T[id].title) - M.alike(a.title, T[id].title))[0]; if (c) ask(id, c.id, 'from the same mail as'); }
    for (const id of loose) { if (!left(id)) continue; const c = Array.from(new Set([].concat(...Array.from(F({ id, in: true }).th, (t) => by.get('t ' + t) || [])))).map((k) => byId.get(k)).filter((x) => isOpen(x) && !routineish(x) && !apart[id].has(x.id)); if (c.length === 1 && !named.has(c[0].id) && !isTwo(id, c[0])) ask(id, c[0].id, 'the same mail thread as'); }
    for (const id of loose) { if (!left(id)) continue; const m = near[id].find((x) => isOpen(x) && !routineish(x) && !apart[id].has(x.id) && !isTwo(id, x) && (M.alike(x.title, T[id].title) >= 0.5 || (!!str(x.who) && norm(x.who) === norm(T[id].who)))); if (m) ask(id, m.id, 'almost the same words as'); }
    const buried = (c) => Object.keys(isObj(del.ids) ? del.ids : {}).filter((p) => p.indexOf(c + '/') === 0).map((p) => p.slice(c.length + 1));
    const takenT = new Set(Object.keys(live.tasks).concat(ids, buried('tasks')));
    for (const id of loose) if (!taskMap[id] && !gone('tasks/' + id)) { if (live.tasks[id] || FRESH.test(id)) { const n = freeId(id, takenT, 'T'); if (!FRESH.test(id)) stats.renumbered.push(id + ' is now ' + n); taskMap[id] = n; takenT.add(n); } else { taskMap[id] = id; takenT.add(id); } }

    /* events, routines, alerts: the same question */
    const eventMap = {}, E = I('events'), usedE = new Set(), takenE = new Set(Object.keys(live.events).concat(Object.keys(E), buried('events')));
    if (opt.kind !== 'backup') for (const id of Object.keys(E)) if (isObj(E[id])) M.placeTimes(E[id], opt.tz, live.events[id] && live.events[id].date);
    for (const id of Object.keys(E)) { const e = E[id], isNew = FRESH.test(id); if (!isObj(e)) continue; if (!isNew && (live.events[id] || sample('events', id, e))) { eventMap[id] = id; usedE.add(id); continue; } const m = Object.keys(live.events).find((k) => { const x = live.events[k]; return !usedE.has(k) && !sample('events', k, x) && (hit(x.gids, e.gids) || (norm(x.title) && norm(x.title) === norm(e.title) && x.date === e.date && (sameStart(x, e) || x.all_day || e.all_day))); }); eventMap[id] = m || (isNew ? freeId(id, takenE, 'E') : id); takenE.add(eventMap[id]); if (m) { usedE.add(m); if (opt.kind !== 'backup' && !str(e.date)) M.placeTimes(e, opt.tz, live.events[m].date); } }
    /* "new-1" is the first new thing of one file, not a name: a routine proposed under it is found by its title, and gets an id made of its title */
    const R = I('series'), serMap = {}, takenS = new Set(Object.keys(live.series).concat(Object.keys(R))), name = (t) => slug(t).replace(/^demo-/, 'my-demo-');
    for (const id of Object.keys(R)) { const r = R[id], isNew = FRESH.test(id); if (!isObj(r)) continue; if (FRESH.test(str(r.key))) delete r.key; serMap[id] = !isNew && (live.series[id] || sample('series', id, r)) ? id : Object.keys(live.series).find((k) => { const x = live.series[k]; return !sample('series', k, x) && ((str(r.key) && (x.key === r.key || k === r.key)) || (!isNew && x.key === id) || (norm(x.title) && norm(x.title) === norm(r.title))); }) || (!isNew ? id : takenS.has(name(r.title)) ? freeId(name(r.title), takenS, 'S') : name(r.title)); takenS.add(serMap[id]); if (isNew && !live.series[serMap[id]] && !str(r.key)) r.key = serMap[id]; }
    for (const id of ids) if (FRESH.test(str(T[id].series)) && serMap[T[id].series]) T[id].series = serMap[T[id].series];
    const deadSeries = (t) => { const s = str(t.series); if (!s) return ''; if (Object.keys(live.series).some((k) => k === s || live.series[k].key === s)) return ''; return gone('series/' + s) ? del.ids['series/' + s] : ''; };
    /* A last day has one alert, however often a reminder comes: the same task, or the same words or mail, and the same day. On a task with an open alert a new day moves it. */
    const sameAlert = (x, a) => { const words = !!norm(x.title) && norm(x.title) === norm(a.title); if ((str(x.mail) && str(x.mail) === str(a.mail) && x.type === a.type) || (words && x.date === a.date)) return true; if (x.type !== 'deadline' || a.type !== 'deadline' || (x.due === a.due && apartBy(x.title, a.title))) return false;
      const task = str(a.task) && str(x.task) === (taskMap[str(a.task)] || str(a.task)), day = !!str(a.due) && x.due === a.due; return day ? !!task || words : !!task && x.status !== 'resolved' && !!str(a.due); };
    const alertMap = {}, usedA = new Set(), L = I('alerts'), takenA = new Set(Object.keys(live.alerts).concat(Object.keys(L), buried('alerts')));
    for (const id of Object.keys(L)) { const a = L[id]; if (!isObj(a)) continue; if (a.mail !== undefined) a.mail = Array.isArray(a.mail) ? refs(a.mail) : rowMap[a.mail] || a.mail; if (!FRESH.test(id) && (sample('alerts', id, a) || (live.alerts[id] && !clash(id, live.alerts[id], a)))) { alertMap[id] = id; continue; } const m = Object.keys(live.alerts).find((k) => !usedA.has(k) && !sample('alerts', k, live.alerts[k]) && sameAlert(live.alerts[k], a)); if (m) usedA.add(m); const n = m || (live.alerts[id] || FRESH.test(id) ? freeId(id, takenA, 'A') : id); alertMap[id] = n; takenA.add(n); }

    /* links follow the final ids; a link to something the owner deleted is dropped */
    const toTask = (x) => { const k = str(x); if (!k) return x; const n = taskMap[k] || k; return gone('tasks/' + n) && !live.tasks[n] ? '' : n; }, toEvent = (x) => eventMap[x] || x;
    for (const id in I('mail')) for (const r of arr(I('mail')[id].rows)) { if (r.task) r.task = toTask(r.task); for (const a of arr(r.att)) if (isObj(a)) { if (arr(a.tasks).length) a.tasks = arr(a.tasks).map(toTask).filter(Boolean); if (arr(a.events).length) a.events = arr(a.events).map(toEvent); } }
    for (const id in E) if (isObj(E[id]) && E[id].task) E[id].task = toTask(E[id].task);
    for (const id in L) if (isObj(L[id])) { if (L[id].task) L[id].task = toTask(L[id].task); if (L[id].event) L[id].event = toEvent(L[id].event); }
    for (const id of ids) if (T[id].event) T[id].event = toEvent(T[id].event);

    const bring = function (c, id, to, d) {
      if (gone(c + '/' + to) || (!FRESH.test(id) && gone(c + '/' + id))) { if (!live[c][to]) { stats.deleted.push(c + '/' + id); return; } }
      if (id !== to && live[c][to]) stats.joined.push(c + '/' + id + ' is ' + to);
      if (!live[c][to]) { add(c, to, d); return; }
      const m = M.mergeDoc(c, live[c][to], d, o); for (const f of m.kept) stats.kept.push(c + '/' + to + '.' + f); change(c, to, m.patch);
    };
    for (const id of ids) { const t = T[id], to = taskMap[id] || id; if (!live.tasks[to]) { const dead = deadSeries(t); if (dead && ms(t.opens || t.opened || opt.now) >= ms(String(dead).slice(0, 10))) { stats.deleted.push('tasks/' + id); continue; } if (!str(t.title)) { stats.skipped.push('tasks/' + id + ': no title'); continue; } } bring('tasks', id, to, t); }
    for (const id of Object.keys(eventMap)) { if (!live.events[eventMap[id]] && arr(E[id].gids).some((g) => gone('gid/' + g))) { stats.deleted.push('events/' + id); continue; } bring('events', id, eventMap[id], E[id]); } /* a calendar entry the owner removed stays out, whatever number it comes with */
    for (const id of Object.keys(serMap)) { if (R[id].key && gone('series/' + R[id].key) && !live.series[serMap[id]]) { stats.deleted.push('series/' + id); continue; } 
      /* a proposal of a routine that is here already is no news about it: it never switches the owner's routine off or gives it another rhythm. And no file but a backup switches a routine */
      const x = live.series[serMap[id]]; if (x && opt.kind !== 'backup') { if (R[id].suggested && !(x.suggested && !x.active)) for (const f of ['suggested', 'cadence', 'rule', 'open_dow', 'due_dow', 'open_day', 'due_day', 'lead', 'leadWorking', 'shift', 'weekend', 'covers', 'until']) delete R[id][f]; delete R[id].active; }
      bring('series', id, serMap[id], R[id]); }
    for (const id of Object.keys(alertMap)) bring('alerts', id, alertMap[id], L[id]);
    for (const id of Object.keys(dayMap)) { const d = I('mail')[id], to = dayMap[id]; if (live.mail[to]) change('mail', to, mergeMail(live.mail[to], d, o)); else add('mail', to, d); }

    /* newsletters: rows of one day are joined */
    for (const id0 of Object.keys(I('news'))) { const d = I('news')[id0]; if (!isObj(d)) continue; let id = id0; /* one document for each day, under that day */ if (!YMD.test(str(d.date)) && opt.kind !== 'backup') d.date = YMD.test(id0.slice(0, 10)) ? id0.slice(0, 10) : today; if (FRESH.test(id0) && YMD.test(str(d.date))) id = d.date;
      const cur = live.news[id]; if (!cur) { add('news', id, d); continue; } const key = (r) => norm(r.sender) + '|' + norm(r.title), rows = arr(cur.rows).slice(); for (const r of arr(d.rows)) { if (!isObj(r)) continue; const i = rows.findIndex((x) => key(x) === key(r)); if (i < 0) rows.push(r); else rows[i] = Object.assign({}, rows[i], r); } const p = same(rows, arr(cur.rows)) ? {} : { rows }; if (!str(cur.date) && YMD.test(str(d.date))) p.date = d.date; change('news', id, p); }

    /* messages to Claude: the words stay the owner's, the answer is Claude's */
    for (const id of Object.keys(I('inbox'))) { const d = I('inbox')[id]; if (!isObj(d)) continue; const cur = live.inbox[id]; if (!cur) { if (opt.kind === 'backup' && !gone('inbox/' + id)) add('inbox', id, d); else stats.skipped.push('inbox/' + id + ': not a message here'); continue; } const p = {}; for (const f of ['reply', 'status', 'replied_at']) if (!blank(d[f]) && d[f] !== cur[f] && !(f === 'status' && d[f] === 'new')) p[f] = d[f]; change('inbox', id, p); }

    /* settings */
    const C = I('config');
    const joinItems = (id, key, tomb) => { const d = C[id]; if (!isObj(d) || !arr(d.items).length) return; const cur = live.config[id], dead = (x) => tomb && (gone(tomb + '/' + key(x)) || alias['cat/' + x.name] !== undefined); if (!cur) { const items = arr(d.items).filter((x) => isObj(x) && !dead(x)); if (items.length) add('config', id, Object.assign({}, d, { items })); return; } const items = arr(cur.items).slice(), seen = new Set(items.map(key)); for (const x of arr(d.items)) if (isObj(x) && key(x) && !seen.has(key(x)) && !dead(x)) { seen.add(key(x)); items.push(x); } change('config', id, items.length === arr(cur.items).length ? {} : { items }); };
    joinItems('rules', (x) => norm(x.text), 'rules'); joinItems('categories', (x) => norm(x.name), 'cats'); 
    /* Holidays: a date the owner removed stays out. A date that was marked as "may move" makes room for the final one. "updated" says when the list was last looked at */
    if (isObj(C.holidays) && arr(C.holidays.items).length) {
      const d = C.holidays, cur = live.config.holidays, near = (a, b) => Math.abs(ms(a) - ms(b)) <= 10 * 864e5, was = arr(cur && cur.items), items = was.slice();
      for (const x of arr(d.items)) { if (!isObj(x) || !YMD.test(str(x.date)) || !str(x.name) || gone('holidays/' + x.date)) continue; let i = items.findIndex((y) => y && y.date === x.date); if (i >= 0 && !items[i].tentative) continue; if (i < 0) i = items.findIndex((y) => y && y.tentative && norm(y.name) === norm(x.name) && near(y.date, x.date)); if (i >= 0) items[i] = Object.assign({}, items[i], x, { tentative: !!x.tentative }); else items.push(x); }
      const p = same(items, was) ? {} : { items }; if (opt.kind === 'run' && today && !(cur && cur.updated === today)) p.updated = today; if (opt.kind === 'run') for (const f of ['source', 'title']) if (str(d[f]) && !(cur && str(cur[f]))) p[f] = d[f];
      if (!cur) { if (items.length) add('config', 'holidays', Object.assign({}, d, { items }, p)); } else change('config', 'holidays', p);
    }
    /* config/additions: what this owner wants on top of the procedure. An update of DueDesk never touches it; Claude adds a line when the owner asks for one, and never takes one away */
    if (isObj(C.additions)) { const cur = live.config.additions, have = norm(cur && cur.text), more = arr(C.additions.add).map(str).filter((x) => x && !(' ' + have + ' ').includes(' ' + norm(x) + ' ')); if (opt.kind === 'backup') { if (!cur) add('config', 'additions', C.additions); else if (!same(cur, C.additions)) stats.skipped.push('config/additions: your own settings stay'); } else if (more.length) { const p = { text: (cur && String(cur.text || '').trim() ? String(cur.text).replace(/\s+$/, '') + '\n' : '') + more.map((x) => '- ' + x).join('\n'), updated: today }; if (cur) change('config', 'additions', p); else add('config', 'additions', p); } }
    if (isObj(C.app)) { const cur = live.config.app; if (!cur) { if (opt.kind !== 'run') { const d = Object.assign({}, C.app); for (const k of M.APP_OWN) delete d[k]; if (Object.keys(d).length) add('config', 'app', d); } else add('config', 'app', C.app); } else { const p = {}; for (const k in C.app) if (!blank(C.app[k]) && !same(cur[k], C.app[k]) && (opt.kind === 'run' || !M.APP_OWN.includes(k))) p[k] = C.app[k]; change('config', 'app', p); } }
    if (opt.kind === 'backup') for (const id of ['workspace', 'logo']) if (isObj(C[id]) && (!live.config[id] || (id === 'workspace' && !live.config[id].setupDone))) { if (live.config[id]) change('config', id, C[id]); else add('config', id, C[id]); }
    for (const id of Object.keys(C)) if (!['rules', 'categories', 'holidays', 'additions', 'app'].includes(id) && !(opt.kind === 'backup' && ['workspace', 'logo'].includes(id))) stats.skipped.push('config/' + id + ': your own settings stay');

    /* the last review, the weather and the weekly counts: the newest */
    const X = I('meta'), newest = (id, f) => { const d = X[id], cur = live.meta[id]; if (!isObj(d) || (d.demo && cur && !cur.demo)) return; if (!cur) add('meta', id, d); else if ((ms(d[f]) >= ms(cur[f]) || (cur.demo && !d.demo)) && !same(cur, d)) { writes.push({ path: 'meta/' + id, op: 'set', data: d }); live.meta[id] = d; bump(stats.updated, 'meta'); } };
    /* two collections can fill one tracker, one in the cloud and one on a computer. Each speaks for the accounts it read:
       what the other one read, and how far, stays */
    if (isObj(X.review) && !X.review.demo) { const cur = live.meta.review && !live.meta.review.demo ? live.meta.review : null, was = (cur && isObj(cur.sources) && cur.sources) || {}, now = isObj(X.review.sources) ? X.review.sources : {}, all = Object.assign({}, was); for (const id in now) all[id] = M.source(was[id], now[id]); X.review = Object.assign({}, X.review, { sources: all });
      /* the same for what was left out or not reached: { account, what, why }, or only the account's id */
      for (const f of ['skipped', 'unreachable']) { const old = arr(cur && cur[f]).filter((x) => { const a = isObj(x) ? str(x.account) : str(x); return !!was[a] && !now[a]; }); if (old.length || X.review[f] !== undefined) X.review[f] = union(X.review[f], old); } if (cur && ms(X.review.at) < ms(cur.at) && !same(all, was)) change('meta', 'review', { sources: all }); }
    newest('review', 'at'); newest('weather', 'date'); if (opt.kind === 'run') newest('refresh', 'finished_at');
    if (isObj(X.deleted) && isObj(X.deleted.ids)) { const add2 = Object.keys(X.deleted.ids).filter((p) => { const [c, k] = [p.slice(0, p.indexOf('/')), p.slice(p.indexOf('/') + 1)]; return !(live[c] && live[c][k]) && !gone(p); }); if (add2.length) { const next = Object.assign({}, del, { ids: Object.assign({}, del.ids, add2.reduce((a, p) => { a[p] = X.deleted.ids[p]; return a; }, {})) }); if (live.meta.deleted) change('meta', 'deleted', { ids: next.ids }); else add('meta', 'deleted', next); } }
    const wk = I('stats').weeks; if (isObj(wk) && isObj(wk.weeks)) { const cur = live.stats.weeks; if (!cur || (cur.demo && !wk.demo)) add('stats', 'weeks', wk); else if (!wk.demo || cur.demo) { const w = Object.assign({}, cur.weeks); for (const k in wk.weeks) w[k] = Object.assign({}, w[k], wk.weeks[k]); change('stats', 'weeks', same(w, cur.weeks) ? {} : { weeks: w }); } }
    stats.writes = writes.length;
    return { writes, stats, data: live };
  };
  /* how far an account was read, after one more run: never backwards, and "waiting" (not this run's to read) says nothing new */
  M.source = (was, now) => { if (!isObj(now)) return was; if (!isObj(was)) return now; if (now.state === 'waiting') return was; const d = Object.assign({}, now); if (ms(was.read_to) > ms(d.read_to) || (!d.read_to && was.read_to)) d.read_to = was.read_to; return d; };
  /* config/app fields that belong to one tracker: a file never changes them */
  M.APP_OWN = ['trigger_id', 'cron', 'schedule', 'work_trigger_id', 'work_cron', 'work_schedule', 'work_now', 'work_missed', 'left_on', 'connectors', 'chat_url', 'link', 'procedure', 'names', 'helper', 'sync'];

  /* two tasks for one routine and one period, as [id, id] */
  M.doubles = function (data) {
    const T = (data && data.tasks) || {}, R = (data && data.series) || {}, name = {}, seen = {}, out = []; for (const k in R) { name[k] = k; if (R[k] && str(R[k].key)) name[str(R[k].key)] = k; } const canon = (x) => name[x] || x;
    for (const id of Object.keys(T).sort()) { const t = Object.assign({}, T[id], { id }), p = M.periodOf(t); if (!routineish(t) || !p || !str(t.series)) continue; const k = canon(str(t.series)) + '|' + p, list = seen[k] = seen[k] || [], x = list.find((y) => !twoOfOne(y, t, [canon(str(t.series)), str(t.series), str(y.series)])); if (x) out.push([id, x.id]); else list.push(t); }
    return out;
  };

  /* ---------- after a write: was anything of the owner's lost? Returns plain sentences, empty when all is well. ---------- */
  M.verify = function (before, after) {
    const out = [], B = (c) => (before && before[c]) || {}, A = (c) => (after && after[c]) || {}, del = A('meta').deleted;
    for (const c of ['tasks', 'events', 'series', 'alerts']) for (const id in B(c)) {
      const b = B(c)[id], a = A(c)[id]; if (!a) { if (!M.isGone(del, c + '/' + id)) out.push(c + '/' + id + ' is missing'); continue; }
      let again = false; if (c === 'tasks') { again = closedByOwner(b) && a.status === 'open'; if (closedByOwner(b) && a.status === 'open' && !(own(a, 'status').sure && own(a, 'status').t > own(b, 'status').t)) out.push('tasks/' + id + ' was closed by the owner and is open again'); const have = new Set(arr(a.log).map(lineKey)); for (const l of arr(b.log)) if (isObj(l) && l.by === 'me' && !have.has(lineKey(l))) out.push('tasks/' + id + ' lost the note "' + str(l.t).slice(0, 60) + '"'); for (const x of arr(b.subs)) if (x && x.d) { const y = arr(a.subs).find((z) => norm(z.t) === norm(x.t)); if (y && !y.d && !(own(a, 'subs').t > own(b, 'subs').t)) out.push('tasks/' + id + ' has a ticked step that is open again'); } }
      /* A mark without a time is a claim the owner took back (Undo). "next" of a routine is worked out by the page again and again. A name the owner changed for everything is the same name */
      const alias = isObj(del) && isObj(del.alias) ? del.alias : {}, renamed = (f) => (f === 'cat' || f === 'area') && !!str(b[f]) && follow(alias, f === 'cat' ? 'cat' : 'space', b[f]) === str(a[f]);
      if (isObj(b.mine)) for (const f in b.mine) if (b.mine[f] && f !== '*' && f !== 'log' && f !== 'subs' && !(c === 'series' && f === 'next') && !renamed(f) && !(again && /^(status|closed|closed_by)$/.test(f)) && !same(a[f] == null ? '' : a[f], b[f] == null ? '' : b[f]) && !(isObj(a.mine) && ms(a.mine[f]) > ms(b.mine[f]))) out.push(c + '/' + id + ': the owner set ' + f + ', and it changed');
    }
    /* what the owner told Claude to do in every run, and the rules: only checked when the settings were listed again */
    if (Object.keys(A('config')).length) { const words = (d) => norm(d && d.text), b = B('config').additions, a = A('config').additions; if (words(b) && words(a).indexOf(words(b)) !== 0) out.push('config/additions: the owner\'s own instructions changed or are gone'); const have = new Set(arr((A('config').rules || {}).items).map((x) => norm(x && x.text))); for (const r of arr((B('config').rules || {}).items)) if (r && str(r.text) && !have.has(norm(r.text)) && !M.isGone(del, 'rules/' + norm(r.text))) out.push('config/rules lost "' + str(r.text).slice(0, 60) + '"'); }
    /* a double that was there before this write is not this write's doing, so it stops nothing; whoever shows the result names it (M.doubles) */
    const was = new Set(M.doubles(before).map((x) => x.join('|'))); for (const x of M.doubles(after)) if (!was.has(x.join('|'))) out.push('tasks/' + x[0] + ' and tasks/' + x[1] + ' are the same routine and period');
    return out;
  };
  /* mail summaries older than 30 days (or than keep days) and newsletters older than 7 go, except mail an open task still points at. The messages themselves stay in the mailbox. */
  M.stale = function (data, today, keep) {
    const age = (d) => (YMD.test(str(d)) ? (ms(today) - ms(d)) / 864e5 : 0), need = new Set(), D = (c) => (data && data[c]) || {}; for (const t of Object.values(D('tasks'))) if (t && (t.status === 'open' || !t.status)) for (const r of arr(t.mail)) need.add(String(r));
    const open = new Set(Object.keys(D('tasks')).filter((id) => D('tasks')[id] && (D('tasks')[id].status === 'open' || !D('tasks')[id].status)));
    return Object.keys(D('mail')).filter((id) => age(D('mail')[id].date) > (keep || 30) && !arr(D('mail')[id].rows).some((r) => r && (need.has(String(r.id)) || open.has(r.task)))).map((id) => 'mail/' + id).concat(Object.keys(D('news')).filter((id) => age(D('news')[id].date || id) > 7).map((id) => 'news/' + id));
  };
  /* writes onto data, for a home that keeps everything in one object */
  M.apply = function (data, writes) { for (const w of writes) { const i = w.path.indexOf('/'), c = w.path.slice(0, i), id = w.path.slice(i + 1); data[c] = data[c] || {}; data[c][id] = w.op === 'set' ? copy(w.data) : Object.assign({}, data[c][id], copy(w.data)); } return data; };
  M.util = { isObj, arr, str, norm, ms, same, blank };

  if (typeof module === 'object' && module && module.exports) module.exports = M;
  if (root && root.D) root.D.merge = M;
})(typeof window !== 'undefined' ? window : null);
