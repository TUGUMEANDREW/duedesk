#!/usr/bin/env node
/* DueDesk helper 3.9.1. Built from app/js/05-merge.js, app/js/06-sync-rules.js and claude-setup/helper-cli.js. */
const M = (function () { const module = { exports: {} };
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
  M.VERSION = '3.9.1';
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

return module.exports; })();
const Y = (function () { const module = { exports: {} };
/* DueDesk: how two copies of the same DueDesk become equal again. Pure functions, used by the page inside Claude, by the Android app and by the helper Claude runs.
   05-merge.js joins a file into a tracker. This file is stricter: whichever side does the work, and in whatever order, both sides end with the same text, so
   two copies that meet in one Google Sheet come to rest. The rules, field by field:
   1. A field the owner changed (it has a time in "mine") beats one that only Claude wrote. Of two changes by the owner the later one wins. Undo counts as a change
      too: its time is in "void", and it takes the claim on the field away again. In the same second Undo wins: it always comes after what it undoes.
   2. A field without such a time comes from the copy with the newer claude_at. When times are equal, the page inside Claude is right: Claude is the first home.
   3. Notes, mail links and calendar links of both are kept. Checklists that changed on both sides are joined with the help of the last common list.
   4. A deletion has a time too. It wins, unless the owner changed the item later.
   Settings only travel from Claude to the phone. */
(function (root) {
  'use strict';
  const make = function (M) {
    const Y = (M.sync = {}), { isObj, arr, str, norm, ms, same } = M.util;
    Y.FORMAT = '~duedesk-sync 1'; Y.TITLE = 'DueDesk sync (do not edit)'; Y.PIECE = 30000; Y.PIECES = 9;
    const BOTH = ['tasks', 'events', 'series', 'alerts', 'inbox'], MAIL = ['mail', 'news'];
    Y.DOWN = ['config/workspace', 'config/categories', 'config/rules', 'config/holidays', 'config/logo', 'meta/review', 'meta/weather', 'stats/weeks']; Y.COLLS = BOTH.concat(MAIL, ['config', 'meta', 'stats']);
    const coll = (p) => p.slice(0, p.indexOf('/')), down = (p) => Y.DOWN.includes(p);
    /* sample data never travels, nor do the tasks that its routines opened (15-sample.js); mail summaries only when the owner wants them there */
    Y.sample = M.samplePath;
    Y.travels = (path, o) => { const c = coll(path); return !Y.sample(path) && (BOTH.includes(c) || down(path) || (MAIL.includes(c) && !(o && o.mail === false))); };

    /* ---------- one text for one content ---------- */
    const order = (x) => (Array.isArray(x) ? x.map(order) : isObj(x) ? Object.keys(x).sort().reduce((o, k) => { if (x[k] !== undefined) o[k] = order(x[k]); return o; }, {}) : x);
    const byText = (L) => L.map((x) => [JSON.stringify(order(x)), x]).sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0)).map((x) => x[1]);
    const marks = (m) => { const o = {}; for (const k of Object.keys(isObj(m) ? m : {})) if (ms(m[k])) o[k] = m[k]; return o; };
    const bare = (d) => { for (const m of ['mine', 'void']) if (d[m] !== undefined) { d[m] = marks(d[m]); if (!Object.keys(d[m]).length) delete d[m]; } };
    const lines = (L) => arr(L).filter(isObj).map((l) => [ms(l.d), M.lineKey(l), l]).sort((a, b) => a[0] - b[0] || (a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0)).map((x) => x[2]);
    const SETS = { tasks: ['mail'], events: ['gids'] };
    const plain = function (path, doc) {
      const c = coll(path), d = Object.assign({}, doc); delete d.id; bare(d);
      if (Array.isArray(d.log)) d.log = lines(d.log); for (const f of SETS[c] || []) if (Array.isArray(d[f])) d[f] = byText(d[f]);
      if (c === 'mail' && Array.isArray(d.rows)) d.rows = byText(d.rows.filter(isObj).map((r) => { const x = Object.assign({}, r); bare(x); return x; })); return d;
    };
    Y.text = (path, doc) => JSON.stringify(order(plain(path, doc)));
    /* a short check sum of a text: 56 bits, the same on every side */
    Y.sum = function (s) { let a = 0xdeadbeef, b = 0x41c6ce57; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); } a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909); return (b >>> 0).toString(16).padStart(8, '0') + (a >>> 8).toString(16).padStart(6, '0'); };

    /* ---------- the owner's last word ---------- */
    const tm = (d, m, f) => (isObj(d[m]) && d[m][f] ? ms(d[m][f]) : 0), mk = (d, f) => tm(d, 'mine', f), word = (d, f) => Math.max(mk(d, f), tm(d, 'void', f));
    Y.last = (d) => Math.max(ms(d.me_at), 0, ...['mine', 'void'].map((m) => Object.keys(isObj(d[m]) ? d[m] : {}).map((k) => ms(d[m][k]))).flat());
    const txt = (v) => (v === undefined ? '' : JSON.stringify(order(v)));
    const newest = (a, b) => (ms(b) > ms(a) ? b : ms(b) === ms(a) && String(b || '') > String(a || '') ? b : a);

    /* ---------- a checklist ---------- */
    const steps = (L) => arr(L).filter((x) => isObj(x) && str(x.t)), at = (L, x) => L.find((y) => norm(y.t) === norm(x.t));
    const joinSteps = (a, b) => { const out = a.map((x) => Object.assign({}, x)); for (const x of b) { const y = at(out, x); if (!y) out.push(Object.assign({}, x)); else if (x.d) y.d = true; } return out; };
    /* n: the list that was changed last, o: the other one, was: the list both had before. What either side added, ticked, unticked or removed since then counts */
    const threeSteps = (was, n, o) => { const out = []; for (const x of n) { const y = at(o, x), w = at(was, x); if (!y && w) continue; out.push(!y || !w || !!x.d !== !!w.d ? x : Object.assign({}, x, { d: !!y.d })); } for (const y of o) if (!at(n, y) && !at(was, y)) out.push(y); return out; };

    /* ---------- one document, two copies ----------
       o.role: 'page' (the DueDesk inside Claude) or 'phone'; o.was: the checklist at the last meeting; o.now: the time now */
    const fields = function (c, L, R, o) {
      const lc = ms(L.claude_at) || ms(L.read_to), rc = ms(R.claude_at) || ms(R.read_to), auth = lc !== rc ? (lc > rc ? L : R) : o.role === 'page' ? L : R, other = auth === L ? R : L, out = {}, mine = {}, off = {}, done = new Set(['id', 'mine', 'void', 'me_at', 'claude_at']), first = o.role === 'page' ? L : R;
      const pick = (fs) => {
        const top = (d, how) => Math.max(...fs.map((f) => how(d, f))), tl = top(L, word), tr = top(R, word), back = (d, t) => t > 0 && top(d, mk) < t, bl = back(L, tl), br = back(R, tr), w = tl > tr ? L : tr > tl ? R : bl !== br ? (bl ? L : R) : top(L, mk) || top(R, mk) ? first : auth, x = w === L ? R : L;
        for (const f of fs) { done.add(f); const v = w[f] !== undefined ? w[f] : fs.length > 1 ? (x[f] === undefined ? undefined : '') : x[f]; if (v !== undefined) out[f] = v; if (mk(w, f)) mine[f] = w.mine[f]; if (tm(w, 'void', f) > mk(w, f)) off[f] = w.void[f]; }
      };
      for (const g of { tasks: [['status', 'closed', 'closed_by']], alerts: [['status', 'resolved_at']], events: [['date', 'start', 'end', 'all_day']] }[c] || []) pick(g);
      /* lines the owner took back (Undo) are named in "cut", so the other copy lets go of them too */
      if (L.log !== undefined || R.log !== undefined) { done.add('log'); done.add('cut'); const cut = Array.from(new Set(arr(L.cut).concat(arr(R.cut)))).sort().slice(-60); if (cut.length) out.cut = cut; const keep = (x) => lines(x).filter((l) => !cut.includes(M.lineKey(l))); out.log = lines(M.joinLog(keep(auth.log), keep(other.log))); const t = newest(isObj(L.mine) ? L.mine.log : '', isObj(R.mine) ? R.mine.log : ''); if (ms(t)) mine.log = t; }
      if (L.subs !== undefined || R.subs !== undefined) {
        const l = steps(L.subs), r = steps(R.subs), tl = word(L, 'subs'), tr = word(R, 'subs'); if (same(l, r) || !o.was || same(l, o.was) || same(r, o.was)) { if (!tl && !tr && !same(l, r)) { done.add('subs'); out.subs = joinSteps(steps(auth.subs), steps(other.subs)); } else pick(['subs']); }
        else { done.add('subs'); out.subs = tl >= tr ? threeSteps(o.was, l, r) : threeSteps(o.was, r, l); mine.subs = o.now; }
      }
      for (const f of SETS[c] || []) if (!word(L, f) && !word(R, f) && (L[f] !== undefined || R[f] !== undefined)) { done.add(f); const seen = new Set(); out[f] = byText(arr(L[f]).concat(arr(R[f])).filter((x) => { const k = txt(x); return !seen.has(k) && seen.add(k); })); }
      for (const f of Array.from(new Set(Object.keys(L).concat(Object.keys(R))))) if (!done.has(f) && !(c === 'mail' && f === 'rows')) pick([f]);
      const star = newest(isObj(L.mine) ? L.mine['*'] : '', isObj(R.mine) ? R.mine['*'] : ''); if (ms(star)) mine['*'] = star; if (Object.keys(mine).length) out.mine = mine; if (Object.keys(off).length) out.void = off;
      for (const f of ['me_at', 'claude_at']) if (L[f] !== undefined || R[f] !== undefined) out[f] = newest(L[f], R[f]) || '';
      return out;
    };
    Y.join = function (path, L, R, o) {
      const c = coll(path), out = fields(c, L, R, o); if (c !== 'mail') return out;
      const rows = new Map(); for (const [d, n] of [[L, 0], [R, 1]]) for (const r of arr(d.rows)) if (isObj(r)) { const k = String(r.id); if (!rows.has(k)) rows.set(k, []); rows.get(k)[n] = r; }
      const lc = ms(L.read_to), rc = ms(R.read_to), role = lc !== rc ? (lc > rc ? 'page' : 'phone') : o.role; /* the row of the copy that was read further is the newer one */
      out.rows = Array.from(rows.values()).map(([l, r]) => (l && r ? fields('row', l, r, { role, now: o.now }) : l || r)).map((r, i) => Object.assign({ id: Array.from(rows.keys())[i] }, r)); return out;
    };

    /* ---------- one path: what is here, what is in the sheet, what has to happen ----------
       L: the document here, or null. R: null (no row), { gone: time } or { doc }. o.gone: when it was deleted here.
       o.known: a page wrote that row, or this page has seen that very content. With no document here it also means: the database itself says that it is gone, so it was taken away in Claude.
       o.run: this mail summary came with a collection.
       Returns { set, drop, bury, unbury, push }: set = the new document here, push = the new content of the row ({ doc } or { gone }), behind = nothing is taken away, see below */
    Y.step = function (path, L, R, o) {
      const c = coll(path), out = {}, page = o.role === 'page', eq = (a, b) => Y.text(path, a) === Y.text(path, b), rd = R && R.doc;
      if (down(path) || MAIL.includes(c)) { /* Claude decides whether these exist; on a mail row the owner's own changes count from both sides */
        if (page) { if (!L) return rd ? { push: { gone: o.now } } : out; if (!rd) return { push: { doc: L } }; const m = c === 'mail' ? Y.join(path, L, rd, o) : L; if (!eq(m, L)) out.set = m; if (!eq(m, rd)) out.push = { doc: m }; return out; }
        if (!R) return L && o.run ? { push: { doc: L } } : out; /* it came with a collection, and the page has not been open since */ if (R.gone) return L ? { drop: true } : out; if (!L) return { set: rd }; const m = c === 'mail' ? Y.join(path, L, rd, o) : rd; if (!eq(m, L)) out.set = m; if (!eq(m, rd)) out.push = { doc: m }; return out;
      }
      if (!R) return L ? { push: { doc: L } } : out;
      if (R.gone) { const t = ms(R.gone); if (!L) return o.gone ? out : { bury: R.gone }; if (Y.last(L) > t) return { push: { doc: L }, unbury: !!o.gone };
        /* a page takes a document away in the database first, and only then here. It is still there, so the row came from a copy of the page that was behind */
        if (page && o.known) return { behind: true }; return { drop: true, bury: R.gone }; }
      if (!L) { if (o.gone && ms(o.gone) >= Y.last(rd)) return { push: { gone: o.gone } }; if (page && o.known && !o.gone) return { push: { gone: o.now }, guess: true }; return { set: rd, unbury: !!o.gone }; }
      const m = Y.join(path, L, rd, o); if (!eq(m, L)) out.set = m; if (!eq(m, rd)) out.push = { doc: m }; if (o.gone) out.unbury = true; return out;
    };

    /* what has to be written so that "was" becomes "doc". The database merges maps, so a claim that ended has to be emptied */
    Y.patch = function (doc, was) { const p = {}; for (const k of Object.keys(doc)) if (!same(doc[k], was[k])) p[k] = doc[k]; for (const m of ['mine', 'void']) if (was[m]) { const n = Object.assign({}, doc[m]); for (const k of Object.keys(was[m])) if (n[k] === undefined) n[k] = ''; if (same(n, was[m])) delete p[m]; else p[m] = n; } return p; };
    /* the names under which a deleted, or a brought back, document is remembered */
    Y.names = function (path, d) { const E = [path]; if (d && path.indexOf('events/') === 0) for (const x of arr(d.gids)) E.push('gid/' + x); if (d && path.indexOf('series/') === 0 && d.key) E.push('series/' + d.key); return E; };

    /* ---------- a row of the sheet: ~path, ~sum, ~who and when, then the text in pieces. Every cell starts with ~, so Google Sheets leaves it alone ---------- */
    Y.LAST = 'L'; /* the last column: 3 + PIECES */
    /* a piece never ends in the middle of a sign that takes two places, such as a smiley: half of it is not text, and Google would change it */
    Y.cut = function (t) { const out = []; for (let i = 0; i < t.length;) { let n = out.length < Y.PIECES - 1 ? i + Y.PIECE : t.length; if (n < t.length && /[\ud800-\udbff]/.test(t.charAt(n - 1))) n--; out.push(t.slice(i, n)); i = n; } return out; };
    Y.row = function (path, x, who) { const t = x.gone ? JSON.stringify({ gone: x.gone }) : Y.text(path, x.doc), out = ['~' + path, '~' + Y.sum(t), '~' + who + (x.gone ? ' gone' : '')]; if (t.length > Y.PIECE * Y.PIECES) return null; const L = Y.cut(t); for (let i = 0; i < Y.PIECES; i++) out.push(L[i] ? '~' + L[i] : ''); return out; };
    const cell = (v) => { const s = v == null ? '' : String(v); return s.charAt(0) === '~' ? s.slice(1) : ''; };
    Y.cell = cell;
    /* the content of a row, or null when its check sum does not fit (changed by hand, or half written) */
    Y.read = function (sum, pieces) { const t = arr(pieces).map(cell).join(''); if (!t || Y.sum(t) !== sum) return null; try { const d = JSON.parse(t); return !isObj(d) ? null : ms(d.gone) && Object.keys(d).length === 1 ? { gone: d.gone } : { doc: d }; } catch (e) { return null; } };
    /* a row that is not needed any more: it stays in its place, because an empty row would end the table for Google */
    Y.EMPTY = ['~-'].concat(Array(Y.PIECES + 2).fill(''));
    /* the short columns A to C: where each path is, and rows that came twice because two sides added them in the same moment */
    Y.index = function (values) { const at = {}, twice = []; arr(values).forEach((r, i) => { const p = cell(r && r[0]); if (p.indexOf('/') < 1 || !Y.COLLS.includes(coll(p))) return; const w = cell(r[2]), x = { path: p, n: i + 1, sum: cell(r[1]), page: /^(page|run)/.test(w), gone: / gone$/.test(w) }; if (at[p]) twice.push(x); else at[p] = x; }); return { at, twice }; };
    /* two rows for one path: one content */
    Y.both = (path, a, b, now) => (!a || !b ? a || b : a.gone && b.gone ? (ms(a.gone) >= ms(b.gone) ? a : b) : a.doc && b.doc ? { doc: Y.join(path, a.doc, b.doc, { role: 'page', now }) } : ms((a.gone ? a : b).gone) >= Y.last((a.doc ? a : b).doc) ? (a.gone ? a : b) : a.doc ? a : b);
    Y.sumOf = (path, x) => Y.sum(x.gone ? JSON.stringify({ gone: x.gone }) : Y.text(path, x.doc));
    return Y;
  };
  if (typeof module === 'object' && module && module.exports) module.exports = make;
  if (root && root.D) make(root.D.merge);
})(typeof window !== 'undefined' ? window : null);

return module.exports; })()(M);
/* DueDesk helper: the part of a collection that must not go wrong, done by a script instead of by hand.
   tools/build-helper.mjs puts the merge rules (app/js/05-merge.js, app/js/06-sync-rules.js) in front of this file and writes duedesk-helper.js.
   It reads and writes files only. It never goes online, and it never writes to the tracker: Claude sends the batches it makes. */
const fs = require('fs'), path = require('path');
const { isObj, arr, str, norm, ms } = M.util, YMD = /^\d{4}-\d{2}-\d{2}$/;
const die = (m) => { console.log('STOP: ' + m); process.exit(1); };
const plural = (n, a, b) => n + ' ' + (n === 1 ? a : b || a + 's');

/* ---------- the tracker, from the files db_list saved: one JSON object per line, or one array ---------- */
function readDb(dir) {
  if (!fs.existsSync(dir)) die('the folder ' + dir + ' does not exist');
  const base = {}, ver = {}, seen = []; let read = Infinity; for (const c of M.COLLS) base[c] = {}; /* read: when the first of these lists was saved */
  for (const f of fs.readdirSync(dir).sort()) {
    const c = M.COLLS.find((x) => new RegExp('^' + x + '(-\\d+)?\\.(txt|json|jsonl)$').test(f)); if (!c) continue; if (!seen.includes(c)) seen.push(c); read = Math.min(read, fs.statSync(path.join(dir, f)).mtimeMs);
    const text = fs.readFileSync(path.join(dir, f), 'utf8'), take = (d) => { if (isObj(d) && d.id != null && isObj(d.data)) { const id = String(d.id).split('/').pop(); base[c][id] = d.data; if (d.version) ver[c + '/' + id] = d.version; return true; } if (isObj(d) && d.tooLarge) die(c + '/' + d.id + ' was too large to list. Read it with db_get and add it to ' + f + ' as one line.'); return false; };
    let whole = null; try { whole = JSON.parse(text); } catch (e) { whole = null; }
    if (Array.isArray(whole)) whole.forEach(take); else if (isObj(whole) && !take(whole)) arr(whole.documents || whole.docs).forEach(take);
    else if (!whole) for (const line of text.split('\n')) { const s = line.trim(); if (s[0] !== '{') continue; try { take(JSON.parse(s)); } catch (e) { die('a line in ' + f + ' cannot be read. List ' + c + ' again.'); } }
    const more = /"nextCursor"\s*:\s*"([^"]+)"/.exec(text), n = Number((/-(\d+)\./.exec(f) || [0, 1])[1]); if (more && !fs.existsSync(path.join(dir, c + '-' + (n + 1) + path.extname(f)))) die(c + ' has another page. List it with the cursor and save it as ' + c + '-' + (n + 1) + '.txt.');
  }
  const miss = M.COLLS.filter((c) => !seen.includes(c)); return { base: M.withoutSample(base), ver, miss, read }; /* a collection works as if the sample were not there */
}
const need = (db, list) => { const m = db.miss.filter((c) => list.includes(c)); if (m.length) die('these collections were not listed: ' + m.join(', ') + '. An empty collection still needs its file.'); };

/* ---------- the owner's clock ---------- */
function clock(base, nowArg) {
  const ws = (base.config && base.config.workspace) || {}, now = nowArg ? new Date(nowArg) : new Date(); let tz = ws.tz || 'UTC'; try { new Intl.DateTimeFormat('en', { timeZone: tz }); } catch (e) { tz = 'UTC'; }
  const p = {}; for (const x of new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(now)) p[x.type] = x.value;
  const off = Math.round((Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - now.getTime()) / 60000), a = Math.abs(off), two = (n) => String(n).padStart(2, '0');
  return { tz, today: p.year + '-' + p.month + '-' + p.day, now: p.year + '-' + p.month + '-' + p.day + 'T' + p.hour + ':' + p.minute + ':' + p.second + (off < 0 ? '-' : '+') + two(Math.floor(a / 60)) + ':' + two(a % 60) };
}
const accounts = (base) => { const cfg = base.config || {}, own = arr(cfg.workspace && cfg.workspace.accounts).filter((a) => a && a.id); return own.concat(arr(cfg.app && cfg.app.mailboxes).filter((b) => b && b.id && !own.some((a) => a.id === b.id))); };
/* two kinds of run: "cloud" reads what Claude connects to by itself, "computer" what DueDesk Mail reads on the owner's computer.
   With no cloud account at all, the computer's run is the only one and reads everything */
const inRun = (base, where) => { const on = accounts(base).filter((a) => a.on !== false), pc = on.filter((a) => a.via === 'computer'); return !where ? on : where === 'computer' ? (pc.length === on.length ? on : pc) : on.filter((a) => a.via !== 'computer'); };
const spaces = (base) => arr(base.config && base.config.workspace && base.config.workspace.spaces).map((s) => s && s.id).filter(Boolean);
const cats = (base) => arr(base.config && base.config.categories && base.config.categories.items).map((c) => c && c.name).filter(Boolean);
const readTo = (base, id) => { const s = base.meta.review && base.meta.review.sources && base.meta.review.sources[id]; let t = s && s.read_to ? s.read_to : ''; for (const m of Object.values(base.mail)) if (m && m.box === id && ms(m.read_to) > ms(t)) t = m.read_to; return t; };
const isOpen = (t) => !t.status || t.status === 'open';

/* ---------- brief: what Claude needs to know before it reads any mail ---------- */
function brief(db, k, where) {
  const b = db.base, L = [], since = b.meta.review && b.meta.review.at, ws = (b.config && b.config.workspace) || {}, say = (s) => L.push(s);
  say('Owner: ' + (ws.owner || 'not named') + '. Now: ' + k.now + ' (' + k.tz + '). Last collection: ' + (since || 'none, this is the first run') + '.');
  if (!ws.setupDone) say('NOTE: the owner has not answered the first questions in DueDesk yet.');
  const col = ws.collect, app = (b.config && b.config.app) || {}; if (col) say('Collect: ' + (str(col.words) || 'at the time in config/workspace.collect') + '.');
  if (where === 'computer' && app.work_now) say('FIRST: the owner pressed Collect now, so the page moved your scheduled task (' + app.work_trigger_id + ') to this minute. Put its usual time back before anything else: ' + (!app.work_now.back || app.work_now.back === 'off' ? 'switch the task off' : 'set its schedule to "' + app.work_now.back + '"') + ', then write work_now: null into config/app.');
  const A = accounts(b), mine = inRun(b, where), rest = A.filter((a) => a.on !== false && !mine.includes(a)), srcs = (b.meta.review && b.meta.review.sources) || {};
  const line = (a) => '- ' + a.id + ': ' + [a.label, a.address, a.prov || a.provider, 'space ' + (a.area || 'by content')].filter(Boolean).join(', ') + (a.kind === 'calendar' ? '' : ' | read from ' + (readTo(b, a.id) || '14 days ago (never read)')) + (a.via === 'computer' ? ' | with DueDesk Mail (mail_check, mail_list, mail_thread, mail_attachment)' : '');
  say('\nACCOUNTS TO READ NOW' + (where ? ' (this is the ' + where + ' run)' : '')); if (!A.length) say('none listed. Read the mail and calendar connectors you have, file mail under box "work" or "personal", and say so in your report.'); else if (!mine.length) say('none for this run.'); mine.forEach((a) => say(line(a)));
  if (rest.length) { say('\nREAD BY THE ' + (where === 'computer' ? 'CLOUD' : 'COMPUTER') + ' RUN, so leave them out here, also in sources:'); rest.forEach((a) => say('- ' + a.id + ': ' + [a.label, a.address].filter(Boolean).join(', ') + ' | ' + (srcs[a.id] && srcs[a.id].read_to ? 'read to ' + srcs[a.id].read_to : 'not read yet'))); }
  const rv0 = b.meta.review || {}, left = [], nameOf = (x) => { const a = A.find((y) => y.id === x); return a ? a.id : ''; };
  for (const [f, w] of [['skipped', 'left out'], ['unreachable', 'not reached']]) for (const x of arr(rv0[f])) { const id = isObj(x) ? str(x.account) : str(x); if (rest.some((a) => a.id === id)) continue; const what = isObj(x) ? [nameOf(id) || id, str(x.what), str(x.why)].filter(Boolean).join(', ') : id; if (what) left.push('- ' + w + ': ' + what); }
  if (left.length) { say('\nLEFT OVER FROM THE LAST RUN. Read it now, or say again why not:'); left.forEach(say); }
  const off = A.filter((a) => a.on === false); if (off.length) say('\nTURNED OFF, do not read: ' + off.map((a) => a.id).join(', ')); if (!where && mine.some((a) => a.via === 'computer') && mine.some((a) => a.via !== 'computer')) say('NOTE: say which run this is: add "--where cloud" or "--where computer".');
  const rv = b.meta.review; if (rv && rv.headline && ms(k.now) - ms(rv.at) < 20 * 36e5) say('\nTHE LAST REVIEW, ' + rv.at + '\nHeadline: ' + str(rv.headline) + '\nRecap: ' + str(rv.recap) + (rest.length ? '\nYours takes its place in DueDesk, so keep in it what is still true.' : ''));
  say('\nSPACES: ' + (spaces(b).join(', ') || 'none') + '\nCATEGORIES: ' + (arr(b.config.categories && b.config.categories.items).map((c) => c.name + (c.about ? ' (' + c.about + ')' : '')).join('; ') || 'none, leave cat out'));
  const rules = arr(b.config.rules && b.config.rules.items).filter((r) => r && !r.paused); say('\nTHE OWNER\'S RULES'); rules.length ? rules.forEach((r) => say('- ' + str(r.text))) : say('none');
  const more = b.config.additions && String(b.config.additions.text || '').trim(); if (more) say('\nTHE OWNER\'S OWN INSTRUCTIONS (config/additions). Follow them in this run. They add to the procedure and win where the two differ, except over "Rules that never bend".\n' + more);
  const msgs = Object.keys(b.inbox).filter((id) => b.inbox[id].status !== 'done' && !b.inbox[id].reply); say('\nMESSAGES WAITING FOR AN ANSWER'); msgs.length ? msgs.forEach((id) => say('- ' + id + ' (' + str(b.inbox[id].at).slice(0, 16) + '): ' + str(b.inbox[id].text))) : say('none');
  const notes = [], did = []; for (const id of Object.keys(b.tasks)) { const t = b.tasks[id]; for (const l of arr(t.log)) if (l && l.by === 'me' && (!since || ms(l.d) > ms(since))) notes.push('- ' + id + ' "' + str(t.title) + '": ' + str(l.t)); if (since && ms(t.me_at) > ms(since)) { const f = isObj(t.mine) ? Object.keys(t.mine).filter((x) => x !== '*' && x !== 'log' && ms(t.mine[x]) > ms(since)) : []; did.push('- ' + id + ' "' + str(t.title) + '": ' + (t.status === 'done' ? 'closed' : t.status === 'dropped' ? 'removed' : f.length ? 'changed ' + f.join(', ') : 'changed')); } }
  say('\nTHE OWNER\'S NOTES SINCE THE LAST RUN'); notes.length ? notes.forEach(say) : say('none'); say('\nWHAT THE OWNER DID SINCE THE LAST RUN (final, do not undo)'); did.length ? did.slice(0, 80).forEach(say) : say('none');
  const row = (id) => { const t = b.tasks[id]; return [id, t.due || 'no date', t.priority || 'Normal', t.kind || 'action', t.cat || '', t.who || '', str(t.title), t.key ? 'key ' + t.key : ''].join(' | '); }, ids = Object.keys(b.tasks);
  const open = ids.filter((id) => isOpen(b.tasks[id])).sort((x, y) => (b.tasks[x].due || '9').localeCompare(b.tasks[y].due || '9')); say('\nOPEN TASKS (' + open.length + '): id | due | priority | kind | category | who | title | key'); open.forEach((id) => say(row(id)));
  const month = new Date(Date.parse(k.today) - 21 * 864e5).toISOString().slice(0, 10), shut = ids.filter((id) => !isOpen(b.tasks[id]) && str(b.tasks[id].closed) >= month && b.tasks[id].source !== 'routine'); say('\nCLOSED IN THE LAST 3 WEEKS (' + shut.length + '), so you do not open them again'); shut.forEach((id) => say(id + ' | ' + b.tasks[id].status + (b.tasks[id].closed_by === 'me' ? ' by the owner' : '') + ' ' + b.tasks[id].closed + ' | ' + str(b.tasks[id].title)));
  const al = Object.keys(b.alerts).filter((id) => b.alerts[id].status !== 'resolved'); if (al.length) { say('\nOPEN ALERTS'); al.forEach((id) => say(id + ' | ' + (b.alerts[id].type || '') + ' | ' + str(b.alerts[id].title))); }
  const upTo = new Date(Date.parse(k.today) + 31 * 864e5).toISOString().slice(0, 10), evs = Object.keys(b.events).filter((id) => { const e = b.events[id]; return e && e.source !== 'mine' && e.status !== 'cancelled' && dayOfEvent(e, k) >= k.today && dayOfEvent(e, k) <= upTo; }).sort((x, y) => (dayOfEvent(b.events[x], k) + str(b.events[x].start)).localeCompare(dayOfEvent(b.events[y], k) + str(b.events[y].start)));
  say('\nEVENTS IN DUEDESK FOR THE NEXT 30 DAYS (' + evs.length + '): id | day | start | calendar | title | task. Compare them with the calendars you read: see "Events that are gone"'); evs.forEach((id) => { const e = b.events[id]; say([id, dayOfEvent(e, k), M.allDay(e) || !str(e.start) ? 'all day' : str(e.start), str(e.cal) || str(e.source) || 'calendar', str(e.title), e.task || ''].join(' | ')); });
  const rts = Object.keys(b.series); if (rts.length) { say('\nROUTINES: name | on or off | who | mail that belongs to it | what the owner wants remembered'); rts.forEach((id) => { const r = b.series[id]; say([str(r.title), r.active ? 'on' : r.suggested ? 'proposed, waiting for the owner' : 'off', str(r.who), str(r.match), M.routineNote(r)].join(' | ')); }); }
  const hd = b.config.holidays; if (hd && arr(hd.items).length) say('\nHOLIDAYS: ' + arr(hd.items).filter((x) => x && x.date >= k.today).length + ' ahead, the last one on ' + arr(hd.items).map((x) => (x && x.date) || '').sort().pop() + ', list looked at on ' + (hd.updated || 'an unknown day') + (str(hd.source) ? ', from ' + str(hd.source) : '') + '.');
  return L.join('\n');
}

/* the day of an event as the owner has it, whatever form its time was stored in */
function dayOfEvent(e, k) { return YMD.test(str(e.date)) ? str(e.date) : M.dayOf(e.start, k.tz); }

/* ---------- the owner's phone: its app and DueDesk meet in one Google Sheet. "phone" brings the owner's changes from there into the tracker, before any mail is
   read; "sheet" leaves what this run found for the phone, in a tab of its own. Claude makes the calls, this only says which ---------- */
const syncOf = (base) => { const s = base.config && base.config.app && base.config.app.sync; return isObj(s) && /^[\w-]{20,}$/.test(str(s.id)) ? s : null; };
/* the answer of get_values as it was saved: the bare answer, or wrapped by the tool or the app */
function readSheet(file) {
  const find = (x, n) => { if (n > 6) return null; if (typeof x === 'string') { const i = x.search(/[[{]/); if (i < 0) return null; for (const e of [x.length, Math.max(x.lastIndexOf('}'), x.lastIndexOf(']')) + 1]) try { return find(JSON.parse(x.slice(i, e)), n + 1); } catch (er) { /* try without the end */ } return null; } if (Array.isArray(x)) { for (const y of x) { const r = find(y, n + 1); if (r) return r; } return null; } if (!isObj(x)) return null; if (Array.isArray(x.values)) return x.values; for (const k of Object.keys(x)) { const r = isObj(x[k]) || Array.isArray(x[k]) || (typeof x[k] === 'string' && /[[{]/.test(x[k])) ? find(x[k], n + 1) : null; if (r) return r; } return null; };
  if (!fs.existsSync(file)) return null; const text = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''), V = find(text, 0) || find(text.slice(text.indexOf('{"') < 0 ? 0 : text.indexOf('{"')), 0); return V && V[0] && V[0][0] === '~path' ? V : null;
}
const SKIP = 'Leave the phone out of this run and go on: DueDesk takes the changes in by itself when the owner opens it.';
function phone(db, file, out, k) {
  const b = db.base, sync = syncOf(b); if (!sync) { console.log('No phone is connected. Go on with the brief.'); return; }
  if (!file) { console.log('A phone is connected. Call the Google Sheets tool get_values with ' + JSON.stringify({ spreadsheetId: sync.id, range: 'docs!A1:' + Y.LAST }) + '\nThe answer is long, so it is saved to a file. Copy that file to db/sheet.txt and run: phone db db/sheet.txt out-phone\nIf you do not hold that tool, or the answer is shown instead of saved: ' + SKIP); return; }
  const V = readSheet(file); if (!V) { console.log('That file does not hold the sheet of the phone. ' + SKIP); return; }
  const ix = Y.index(V), G = (b.meta.deleted && isObj(b.meta.deleted.ids) && b.meta.deleted.ids) || {}, get = (x) => Y.read(x.sum, V[x.n - 1].slice(3)), writes = [], kill = [], said = [], bury = {}, back = []; let bad = 0;
  for (const p of Object.keys(ix.at)) {
    if (Y.DOWN.includes(p) || !Y.travels(p)) continue; const i = p.indexOf('/'), c = p.slice(0, i), id = p.slice(i + 1), L = (b[c] && b[c][id]) || null, r = ix.at[p]; if (L && Y.sumOf(p, { doc: L }) === r.sum) continue;
    let R = get(r); for (const x of ix.twice) if (x.path === p) R = Y.both(p, R, get(x), k.now); if (!R) { bad++; continue; }
    const o = Y.step(p, L, R, { role: 'page', gone: G[p], known: r.page, now: k.now }), name = '"' + str((L || R.doc || {}).title || (L || R.doc || {}).text || '').slice(0, 80) + '"';
    if (o.drop) { kill.push({ op: 'delete', path: p, ifVersion: db.ver[p] }); said.push(p.replace('/', ' ') + ' ' + name + ': deleted'); }
    else if (o.set) { const d = L ? Y.patch(o.set, L) : o.set; if (!Object.keys(d).length) continue; writes.push({ path: p, op: L ? 'merge' : 'set', data: d }); const what = Object.keys(d).filter((f) => !['mine', 'void', 'me_at', 'claude_at', 'cut', 'closed', 'closed_by'].includes(f) && (isObj(d[f]) || Array.isArray(d[f]) || str(d[f]) !== str(L && L[f]))).map((f) => (f === 'log' ? 'note' : f === 'status' ? str(d.status) : f)).join(', '); if (!L || what) said.push(p.replace('/', ' ') + ' ' + name + ': ' + (L ? what : 'typed on the phone')); }
    if (o.bury) bury[o.bury] = (bury[o.bury] || []).concat(Y.names(p, L)); if (o.unbury) back.push(...Y.names(p, R.doc));
  }
  if (kill.length > 40) { console.log('The sheet says that ' + kill.length + ' things were deleted at once. That is not taken over by a run. ' + SKIP); return; }
  let del = b.meta.deleted || {}; for (const t of Object.keys(bury)) del = M.bury(del, bury[t], t); if (back.length) del = M.unbury(del, back); if (Object.keys(bury).length || back.length) writes.push({ path: 'meta/deleted', op: 'set', data: del });
  if (bad) console.log(plural(bad, 'row') + ' of the sheet could not be read and ' + (bad === 1 ? 'was' : 'were') + ' left alone.');
  if (!writes.length && !kill.length) { console.log('Nothing new from the phone. Go on with the brief.'); return; }
  const files = writeOut(out, writes, db.ver, b); if (kill.length) fs.writeFileSync(path.join(out, 'deletes.json'), JSON.stringify(kill, null, 1));
  console.log('The owner did this on the phone. It is their own word:\n  ' + (said.slice(0, 60).join('\n  ') || 'small changes') + (said.length > 60 ? '\n  and ' + (said.length - 60) + ' more' : '') + '\n\nTo write, in order: ' + (files.join(', ') || 'nothing') + (kill.length ? ', then the deletes in ' + path.join(out, 'deletes.json') : '') + '\nThen list the tracker again into db (step 2), and go on with the brief.');
}
function sheet(after, file, out, k) {
  const b = after.base, sync = syncOf(b); if (!sync) { console.log('No phone is connected. Nothing to do.'); return; }
  const late = ['inbox', 'news'].filter((c) => after.miss.includes(c)); if (late.length) console.log('Not listed into the folder of the check: ' + late.join(' and ') + '. Your answers and the newsletters reach the phone only when these are there. List them and run this again.');
  const V = file ? readSheet(file) : null, ix = V ? Y.index(V) : null, from = ms(k.now) - 4 * 864e5, rows = [], long = [], who = 'run ' + k.now;
  for (const c of Y.COLLS) for (const id of Object.keys(b[c] || {})) {
    const p = c + '/' + id, d = b[c][id]; if (!Y.travels(p, { mail: sync.mail !== false })) continue;
    if (ix) { const r = ix.at[p]; if (r && r.sum === Y.sumOf(p, { doc: d })) continue; } else if (!Y.DOWN.includes(p) && Math.max(ms(d.claude_at), ms(d.read_to), Y.last(d), /^(mail|news)$/.test(c) ? ms(str(d.date)) + 864e5 : 0) < from) continue;
    const r = Y.row(p, { doc: d }, who); if (r) rows.push(r); else long.push(p);
  }
  if (long.length) console.log('Too long for the phone, it stays in DueDesk: ' + long.join(', ')); if (!rows.length) { console.log('The phone has everything already. Nothing to do.'); return; }
  const q = (x) => '"' + String(x).replace(/"/g, '""') + '"', head = ['~' + who].concat(Array(Y.PIECES + 2).fill('')), csv = [head].concat(rows).map((r) => r.map(q).join(',')).join('\r\n') + '\r\n';
  fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true }); const f = path.resolve(out, 'run.csv'); fs.writeFileSync(f, csv); const sha = require('crypto').createHash('sha256').update(csv).digest('hex');
  console.log(plural(rows.length, 'item') + ' for the phone, in ' + f + ' (' + Math.ceil(csv.length / 1024) + ' KB). Now, with the Google connectors:\n' + [
    'Google Drive create_file ' + JSON.stringify({ title: 'DueDesk run for the phone (can be deleted)', contentMimeType: 'text/csv', base64Content: 'sha256:' + sha.toLowerCase() + ':' + f }) + '. The answer has the id of a new sheet: call it NEW. Never type the content yourself: if the tool does not take a file this way, stop here.',
    'Google Sheets get_spreadsheet for NEW, then for ' + sync.id + ', each with "fields": ["sheets.properties.sheetId", "sheets.properties.title"]. NEW has one tab: its sheetId is N. In the other one note the sheetId of "info" (I) and, if there is one, of "run" (R). Then Google Sheets get_values ' + JSON.stringify({ spreadsheetId: sync.id, range: 'info!A5' }) + '. Does it hold a time later than ' + k.now + ', another collection read the tracker after you and has left everything for the phone: put NEW in the bin and stop here.',
    'Google Sheets copy_sheet_to_another_spreadsheet ' + '{"spreadsheetId": NEW, "sheetId": N, "destinationSpreadsheetId": "' + sync.id + '"}. The answer has the sheetId of the copy: C.',
    'Google Sheets update_spreadsheet ' + '{"spreadsheetId": "' + sync.id + '", "requests": [{"deleteSheet": {"sheetId": R}}, {"updateSheetProperties": {"properties": {"sheetId": C, "title": "run"}, "fields": "title"}}, {"updateCells": {"start": {"sheetId": I, "rowIndex": 4, "columnIndex": 0}, "rows": [{"values": [{"userEnteredValue": {"stringValue": "' + head[0] + '"}}]}], "fields": "userEnteredValue"}}]}. Leave the first request out when there is no "run". All in this one call, so the phone never sees half of it. If this call fails, another collection has changed the tabs in between: do call 2 for ' + sync.id + ' again and then this call once more, with the same C. If you have to stop after the copy was made, delete the tab C with one update_spreadsheet.',
    'Google Drive trash_file for NEW.'].map((x, i) => (i + 1) + '. ' + x).join('\n') + '\nIf a call fails or a tool is missing, stop there, put NEW in the bin if it exists, and go on: the phone gets everything when the owner opens DueDesk.');
}

/* ---------- the update file, checked field by field before it goes anywhere ---------- */
function tidy(up, base, k, where) {
  const src = isObj(up) && isObj(up.data) ? up.data : up, bad = [], data = {}; if (!isObj(src)) die('update.json holds no collections');
  const SP = spaces(base), CT = cats(base), pick = (list, v) => list.find((x) => norm(x) === norm(v)), oneOf = (d, f, list, p) => { if (d[f] === undefined || d[f] === null) return; const h = pick(list, d[f]); if (h) d[f] = h; else { bad.push(p + ': ' + f + ' "' + d[f] + '" is not one of ' + list.join(', ')); delete d[f]; } };
  const date = (d, f, p) => { const v = d[f]; if (v === undefined || v === null || v === '') return; const m = /^(\d{4}-\d{2}-\d{2})(T|$)/.exec(String(v)); if (m && isFinite(Date.parse(m[1])) && new Date(m[1]).toISOString().slice(0, 10) === m[1]) d[f] = m[1]; else { bad.push(p + ': ' + f + ' "' + v + '" is not a date like 2027-01-31'); delete d[f]; } };
  const place = (d, p, isNew) => { if (SP.length && d.area) oneOf(d, 'area', SP, p); if (d.cat) { if (CT.length) oneOf(d, 'cat', CT, p); } if (isNew && !d.area && SP.length) d.area = SP[0]; }, https = (d, f, p) => { if (d[f] && !/^https?:\/\//i.test(d[f])) { bad.push(p + ': ' + f + ' is not a web address'); delete d[f]; } };
  const each = (c, fn) => { if (src[c] === undefined) return; if (!isObj(src[c])) { bad.push(c + ' must be a map of id to document'); return; } data[c] = {}; for (const id of Object.keys(src[c])) { const d = src[c][id], p = c + '/' + id; if (!isObj(d)) { bad.push(p + ' is not a document'); continue; } if (/[/\s]/.test(id)) { bad.push(p + ': an id has no spaces or slashes'); continue; } const x = JSON.parse(JSON.stringify(d)); delete x.id; delete x.mine; delete x.me_at; if (fn(x, id, p, !base[c][id]) !== false) data[c][id] = x; } };
  const log = (d) => { if (d.log !== undefined) d.log = arr(d.log).map((l) => (typeof l === 'string' ? { t: l } : l)).filter((l) => isObj(l) && str(l.t)).map((l) => ({ d: ms(l.d) ? l.d : k.now, t: str(l.t), by: 'claude' })); };
  each('tasks', (d, id, p, isNew) => {
    for (const f of ['pin', 'quad', 'snooze', 'due0']) delete d[f]; if (isNew && !str(d.title)) { bad.push(p + ' is new and has no title'); return false; } if (d.title) d.title = str(d.title).slice(0, 200);
    oneOf(d, 'priority', ['Critical', 'High', 'Normal', 'Low'], p); oneOf(d, 'status', ['open', 'done', 'dropped'], p); oneOf(d, 'kind', ['action', 'reply', 'waiting'], p); place(d, p, isNew); for (const f of ['due', 'opens', 'deadline', 'opened', 'closed']) date(d, f, p); https(d, 'link', p); log(d); for (const f of ['mail']) if (d[f] !== undefined) d[f] = arr(d[f]).map(String);
    if (d.subs !== undefined) d.subs = arr(d.subs).map((x) => (typeof x === 'string' ? { t: x, d: false } : x)).filter((x) => isObj(x) && str(x.t)); if (d.status && d.status !== 'open') { d.closed = d.closed || k.today; d.closed_by = 'claude'; }
    if (isNew) { d.source = ['email', 'slack', 'return', 'routine'].includes(d.source) ? d.source : 'email'; d.status = d.status || 'open'; d.kind = d.kind || 'action'; d.priority = d.priority || 'Normal'; d.opened = d.opened || k.today; } d.claude_at = k.now;
  });
  each('events', (d, id, p, isNew) => { const was = base.events[id]; if (isNew && !str(d.title)) { bad.push(p + ' is new and has no title'); return false; }
    /* a time that cannot be read would show as "All day" without a word */
    for (const f of ['start', 'end']) { const v = str(d[f]); if (!v) continue; const bare = /^\d{1,2}:\d{2}(:\d{2})?$/.test(v), full = M.fullTime('2000-01-01', v); if (!(YMD.test(v) ? isFinite(Date.parse(v)) : /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(full) && isFinite(Date.parse(full)))) { bad.push(p + ': ' + f + ' "' + v + '" is not a time like 2027-01-08T12:00:00+03:00'); delete d[f]; } else if (bare && !d.date && !M.dayOf(d.start, k.tz) && !(was && dayOfEvent(was, k))) { bad.push(p + ': ' + f + ' "' + v + '" is a time without its day. Give the event its date, or write the day in front: <day>T' + v.padStart(5, '0')); delete d[f]; } }
    if (d.date !== undefined) date(d, 'date', p); M.placeTimes(d, k.tz, was && dayOfEvent(was, k)); if (isNew && !d.date) { bad.push(p + ' has no date'); return false; }
    oneOf(d, 'status', ['confirmed', 'tentative', 'cancelled'], p); if (d.status === 'cancelled' && was && was.source === 'mine') { bad.push(p + ' was added by the owner, not by a calendar, so it is not yours to cancel'); delete d.status; }
    place(d, p, isNew); https(d, 'link', p); log(d); if (isNew) { d.source = d.source || 'gcal'; if (d.source === 'mine') d.source = 'gcal'; } d.claude_at = k.now; });
  /* A calendar that suddenly shows nothing at all was most likely not read. It cancels nothing, unless the calendar itself marks the entry as cancelled */
  { const cal = (e) => str(e && e.cal) || str(e && e.source) || 'calendar', ups = Object.keys(base.events).filter((id) => { const e = base.events[id]; return e && e.source !== 'mine' && e.status !== 'cancelled' && dayOfEvent(e, k) >= k.today; }), E = data.events || {}, gone = {};
    for (const id of Object.keys(E)) { const sure = E[id].cancelled_in_calendar === true; delete E[id].cancelled_in_calendar; if (E[id].status === 'cancelled' && ups.includes(id) && !sure) (gone[cal(base.events[id])] = gone[cal(base.events[id])] || []).push(id); }
    for (const c of Object.keys(gone)) { const stays = ups.some((id) => cal(base.events[id]) === c && !gone[c].includes(id)) || Object.keys(E).some((id) => !base.events[id] && cal(E[id]) === c && E[id].status !== 'cancelled'); if (stays) continue; for (const id of gone[c]) delete E[id].status; bad.push('events: this would cancel everything that is ahead in "' + c + '" (' + gone[c].join(', ') + '). A calendar that shows nothing cancels nothing: these stay, and say in the review that it came back empty. If the calendar itself shows an entry as cancelled, add "cancelled_in_calendar": true to that one'); } }
  each('alerts', (d, id, p, isNew) => { if (isNew && !str(d.title)) { bad.push(p + ' is new and has no title'); return false; } oneOf(d, 'type', ['phishing', 'payment', 'security', 'data', 'deadline'], p); oneOf(d, 'status', ['open', 'watching', 'resolved'], p); if (d.status === 'resolved' && !isNew) d.resolved_at = ms(d.resolved_at) ? d.resolved_at : k.now; date(d, 'date', p); date(d, 'due', p); place(d, p, isNew); if (isNew) { d.status = 'open'; d.date = d.date || k.today; } d.claude_at = k.now; });
  /* a rhythm the page cannot read would open no task, or one on another day than the owner was shown */
  const rhythm = (d, p, isNew) => { oneOf(d, 'cadence', ['daily', 'weekly', 'monthly', 'custom'], p); for (const [f, a, z] of [['open_dow', 0, 6], ['due_dow', 0, 6], ['open_day', 1, 31], ['due_day', 1, 31], ['lead', 0, 90]]) { if (d[f] === undefined || d[f] === null) continue; const n = d[f] === '' ? NaN : Number(d[f]); if (Number.isInteger(n) && n >= a && n <= z) d[f] = n; else { bad.push(p + ': ' + f + ' "' + d[f] + '" is not a number from ' + a + ' to ' + z); delete d[f]; } }
    if (d.rule !== undefined && !(isObj(d.rule) && ['day', 'week', 'month', 'year'].includes(d.rule.unit))) { bad.push(p + ': rule needs a "unit": day, week, month or year'); delete d.rule; } if (isNew && d.cadence === 'custom' && !d.rule) bad.push(p + ': "custom" needs a "rule"'); };
  each('series', (d, id, p, isNew) => { delete d.active; delete d.next; delete d.since; if (isNew) { if (!str(d.title)) { bad.push(p + ' has no title'); return false; } d.active = false; d.suggested = true; if (/^new-/i.test(str(d.key))) delete d.key; if (!d.key && !/^new-/i.test(id)) d.key = id; } rhythm(d, p, isNew); place(d, p, isNew); });
  const boxes = accounts(base).map((a) => a.id), mine = inRun(base, where).map((a) => a.id), other = accounts(base).filter((a) => a.on !== false).map((a) => a.id).filter((id) => !mine.includes(id));
  each('mail', (d, id, p) => {
    const m = /^(\d{4}-\d{2}-\d{2})_(.+)$/.exec(id); if (m) { d.date = d.date || m[1]; d.box = d.box || m[2]; } date(d, 'date', p); if (!d.box || !d.date) { bad.push(p + ' needs box and date'); return false; } if (id !== d.date + '_' + d.box) { bad.push(p + ': its id must be ' + d.date + '_' + d.box); return false; }
    if (boxes.length && !boxes.includes(d.box) && d.box !== 'slack') bad.push(p + ': there is no account "' + d.box + '". Use one of ' + boxes.join(', ')); if (other.includes(d.box)) { bad.push(p + ': "' + d.box + '" is read by the other run, so it was left out'); return false; }
    if (ms(d.read_to) > ms(k.now) + 6e5) { bad.push(p + ': read_to is in the future'); delete d.read_to; }
    d.rows = arr(d.rows).filter(isObj).map((r, i) => { const x = Object.assign({}, r), q = p + ' row ' + (i + 1); delete x.mine; x.id = str(x.id) || id + '#' + (i + 1); if (!str(x.subject) && !str(x.summary)) bad.push(q + ' has no subject and no summary'); oneOf(x, 'kind', ['people', 'mine', 'auto', 'phish'], q); oneOf(x, 'dir', ['in', 'out', 'both'], q); oneOf(x, 'priority', ['Critical', 'High', 'Normal', 'Low'], q); if (x.area && SP.length) oneOf(x, 'area', SP, q);
      if (x.task && !base.tasks[x.task] && !(isObj(src.tasks) && src.tasks[x.task])) { bad.push(q + ' points at ' + x.task + ', which does not exist'); delete x.task; } if (str(x.action) && !x.task && x.kind !== 'auto') bad.push(q + ' has an action and no task: "' + str(x.action).slice(0, 60) + '"');
      if (x.att !== undefined) x.att = arr(x.att).filter((a) => isObj(a) && str(a.name)).map((a) => { if (a.read !== true && !str(a.why)) bad.push(q + ': "' + a.name + '" was not read and has no reason in why'); return a; }); return x; });
    const seen = new Set(); for (const r of d.rows) { if (seen.has(r.id)) bad.push(p + ' has two rows with the id ' + r.id); seen.add(r.id); }
  });
  each('news', (d, id, p) => { d.rows = arr(d.rows).filter(isObj); if (d.date !== undefined) date(d, 'date', p); if (!d.date) d.date = YMD.test(id.slice(0, 10)) ? id.slice(0, 10) : k.today; });
  each('inbox', (d, id, p, isNew) => { if (isNew) { bad.push(p + ' is not a message here'); return false; } for (const f of Object.keys(d)) if (!['status', 'reply', 'replied_at'].includes(f)) delete d[f]; if (d.reply) { d.status = 'done'; d.replied_at = d.replied_at || k.now; } });
  if (isObj(src.meta) && isObj(src.meta.review)) { const r = Object.assign({}, src.meta.review); r.at = ms(r.at) ? r.at : k.now; r.by = r.by || 'Claude'; data.meta = { review: r }; if (!str(r.headline)) bad.push('meta/review has no headline');
    /* every account of this run says how far it was read, and no account of the other run is spoken for */
    const S = isObj(r.sources) ? Object.assign({}, r.sources) : {}; for (const id of Object.keys(S)) { if (!isObj(S[id])) { delete S[id]; continue; } S[id] = Object.assign({}, S[id]); if (other.includes(id)) { bad.push('meta/review: "' + id + '" is read by the other run, so it was left out of sources'); delete S[id]; continue; } if (ms(S[id].read_to) > ms(k.now) + 6e5) { bad.push('meta/review: read_to of "' + id + '" is in the future'); delete S[id].read_to; } if (S[id].state && S[id].state !== 'ok' && !str(S[id].note)) bad.push('meta/review: say in "note" why "' + id + '" could not be read, and what the owner can do'); }
    const gap = mine.filter((id) => !S[id]); if (gap.length) bad.push('meta/review: sources says nothing about ' + gap.join(', ') + '. Give each one "state" and "read_to"'); r.sources = S; } else bad.push('meta/review is missing');
  if (isObj(src.config)) { data.config = {}; for (const id of Object.keys(src.config)) { const c = src.config[id];
    if (id === 'rules') data.config.rules = c;
    else if (id === 'holidays' && isObj(c)) { const items = arr(c.items).filter((x, i) => { const y = isObj(x) ? Object.assign({}, x) : {}, q = 'config/holidays item ' + (i + 1); date(y, 'date', q); if (!y.date || !str(y.name)) { bad.push(q + ' needs a date and a name'); return false; } x.date = y.date; x.name = str(y.name); return true; }); data.config.holidays = Object.assign({}, c, { items }); delete data.config.holidays.updated; }
    else if (id === 'additions' && isObj(c)) { if (c.text !== undefined) bad.push('config/additions: give only the new lines, as "add": ["…"]. What is there stays'); const add = arr(c.add).map(str).filter(Boolean); if (add.length) data.config.additions = { add }; }
    else bad.push('config/' + id + ' is the owner\'s and was left out'); } }
  for (const c of Object.keys(src)) if (!M.COLLS.includes(c)) bad.push('there is no collection called ' + c);
  return { data, bad };
}

/* ---------- batches in the form db_write_files takes ----------
   A call is refused as a whole. So where two collections fill one tracker, what the other one may have written in the same minute (the review, the routine tasks) goes last and by itself. last: is this write one of those? */
function writeOut(out, writes, ver, base, last) {
  fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(path.join(out, 'docs'), { recursive: true }); const batches = [[]]; let size = 0, cut = null; if (last) { const end = writes.filter(last); cut = end[0]; writes = writes.filter((w) => !end.includes(w)).concat(end); }
  writes.forEach((w, i) => { const f = path.resolve(out, 'docs', String(i + 1).padStart(4, '0') + '.json'), text = JSON.stringify(w.data), n = Buffer.byteLength(text); if (n > 250000) die(w.path + ' is larger than one document may be (' + Math.round(n / 1024) + ' KB)'); fs.writeFileSync(f, text);
    if (batches[batches.length - 1].length >= 40 || size + n > 800000 || w === cut) { batches.push([]); size = 0; } size += n; const c = w.path.slice(0, w.path.indexOf('/')), id = w.path.slice(c.length + 1), was = (base[c] && base[c][id]) || ver[w.path], e = { op: was ? (w.op === 'set' ? 'set' : 'merge') : 'set', path: w.path, file_path: f }; if (was) { if (!ver[w.path]) die(w.path + ' has no version in the listing. List ' + c + ' again with db_list.'); e.ifVersion = ver[w.path]; } batches[batches.length - 1].push(e); });
  const names = batches.filter((b) => b.length).map((b, i) => { const f = path.join(out, 'batch-' + String(i + 1).padStart(2, '0') + '.json'); fs.writeFileSync(f, JSON.stringify(b, null, 1)); return f; }); return names;
}
const clone = (x) => JSON.parse(JSON.stringify(x));

/* a double from before this run stops nothing, but it is said */
const twice = (data) => { const L = M.doubles(data); return L.length ? 'Twice in DueDesk already, which stops nothing: ' + L.slice(0, 10).map((x) => x.join(' and ')).join('; ') + (L.length > 10 ? ' and ' + (L.length - 10) + ' more' : '') + '. Name them in your report, so that the owner can remove one of each.' : ''; };

/* Two collections can run at once. What the other one said after this one read its brief (seen: the time of the review that the brief showed) has not been read by this Claude, so it stays, after its own words */
const both = (a, b) => { const x = str(a), y = str(b), n = norm(x), m = norm(y); return !n || (' ' + m + ' ').includes(' ' + n + ' ') ? y || x : !m || (' ' + n + ' ').includes(' ' + m + ' ') ? x : x.replace(/([^.!?])$/, '$1.') + ' ' + y; };

function plan(db, up, out, k, where, seen) {
  const { data, bad } = tidy(up, db.base, k, where), mine = data.meta && data.meta.review, old = db.base.meta.review, met = !!mine && !!old && seen !== null && str(old.at) !== seen; if (met) { for (const f of ['headline', 'recap']) mine[f] = both(mine[f], old[f]); if (ms(old.at) > ms(mine.at)) mine.at = old.at; }
  const P = M.plan(db.base, data, { kind: 'run', now: k.now, exported: k.now, tz: k.tz }); let writes = P.writes;
  /* a deadline whose work is closed, or whose day went by with no open task, is over */
  const over = Object.keys(P.data.alerts).filter((id) => M.alertOver(P.data.alerts[id], P.data.tasks, k.today)); for (const id of over) { const p = { status: 'resolved', resolved_at: k.now, claude_at: k.now }, w = writes.find((x) => x.path === 'alerts/' + id); if (w) Object.assign(w.data, p); else writes.push({ path: 'alerts/' + id, op: 'merge', data: p }); P.data.alerts[id] = Object.assign({}, P.data.alerts[id], p); }
  const rt = M.openRoutines(P.data, k.today); writes = writes.concat(rt);
  writes = writes.filter((w) => w.path !== 'meta/refresh'); const after = M.apply(clone(db.base), clone(writes)), lost = M.verify(db.base, after);
  if (lost.length) { lost.slice(0, 20).forEach((x) => console.log('- ' + x)); die('this would undo something of the owner\'s. Nothing was written. Correct update.json and run plan again.'); }
  const s = P.stats;
  if (s.maybe.length) { fs.rmSync(out, { recursive: true, force: true }); console.log('ONE PIECE OF WORK OR TWO? Nothing is ready to write until each of these is decided in update.json:\n  ' + s.maybe.map((x) => x.id + ' "' + x.title + '": ' + x.why).join('\n  ') + '\nThe same work: give the change under the id that exists, not under a new one. Two pieces of work: keep it, and add "not_same": ["' + s.maybe[0].like + '"] with the id it was compared to. Then run plan again.'); if (bad.length) console.log('\nPROBLEMS in update.json (' + bad.length + '). Correct them too:\n  ' + bad.slice(0, 40).join('\n  ')); process.exitCode = 2; return; }
  const all = accounts(db.base).filter((a) => a.on !== false), pair = !!where && all.some((a) => a.via === 'computer') && all.some((a) => a.via !== 'computer'), other = pair && where === 'computer';
  const files = writeOut(out, writes, db.ver, db.base, pair ? (w) => rt.includes(w) || w.path === 'meta/review' : null), olds = other ? [] : M.stale(after, k.today).filter((p) => db.ver[p]) /* the cloud run clears up, when there is one */
  const ans = other ? [] : Object.keys(db.base.inbox).filter((id) => { const m = db.base.inbox[id]; return m.status === 'done' && m.replied_at && ms(k.now) - ms(m.replied_at) > 14 * 864e5; }).map((id) => 'inbox/' + id), kill = olds.concat(ans).filter((p) => !writes.some((w) => w.path === p) && db.ver[p]).map((p) => ({ op: 'delete', path: p, ifVersion: db.ver[p] }));
  if (kill.length) fs.writeFileSync(path.join(out, 'deletes.json'), JSON.stringify(kill.slice(0, 50), null, 1));
  const ls = (o) => Object.keys(o).map((c) => o[c] + ' in ' + c).join(', ') || 'none';
  console.log('New: ' + ls(s.added) + (rt.length ? ', and ' + plural(rt.length, 'routine task') + ' opened' : '') + (over.length ? '\nDeadlines that are over, now resolved: ' + over.join(', ') : '') + '\nUpdated: ' + ls(s.updated) + '\nAlready there and the same: ' + s.same);
  const ids = writes.filter((w) => w.path.indexOf('tasks/') === 0 && !db.base.tasks[w.path.slice(6)]).map((w) => w.path.slice(6) + ' "' + w.data.title + '"' + (w.data.due ? ' due ' + w.data.due : '')); if (ids.length) console.log('New tasks:\n  ' + ids.join('\n  '));
  if (s.joined.length) console.log('Joined to what was there: ' + s.joined.join('; ')); if (s.kept.length) console.log('Kept as the owner set it: ' + s.kept.slice(0, 40).join(', ')); if (s.deleted.length) console.log('Left out, the owner deleted it: ' + s.deleted.join(', ')); if (s.skipped.length) console.log('Left out: ' + s.skipped.join('; '));
  if (met) console.log('The other run finished while you worked, at ' + old.at + '. What it said in the review was put after your own words.');
  const two = twice(after); if (two) console.log(two);
  if (bad.length) console.log('\nPROBLEMS in update.json (' + bad.length + '). The fields named were left out. Correct them and run plan again:\n  ' + bad.slice(0, 40).join('\n  '));
  console.log('\nTo write, in order: ' + (files.join(', ') || 'nothing') + (kill.length ? ', then the deletes in ' + path.join(out, 'deletes.json') : ''));
}

/* ---------- a new tracker: the three documents it starts with, and the owner's backup if there is one ---------- */
function seed(dir, out, backup, k, link, more) {
  const docs = {}; for (const f of fs.readdirSync(path.join(dir, 'database'))) if (/\.json$/.test(f)) docs[f.replace(/\.json$/, '')] = JSON.parse(fs.readFileSync(path.join(dir, 'database', f), 'utf8'));
  if (link) { if (!/^https:\/\//.test(link)) die('--link needs the address of their DueDesk, https://…'); docs.app.link = link; }
  if (more.trigger) { if (!/^trig_\w+$/.test(more.trigger)) die('--trigger needs the id of the scheduled task, trig_…'); docs.app.trigger_id = more.trigger; } if (/^https:\/\//.test(more.chat)) docs.app.chat_url = more.chat; if (more.connectors) docs.app.connectors = more.connectors.split(',').map((x) => x.replace(/_/g, ' ').trim()).filter(Boolean);
  const base = {}; for (const c of M.COLLS) base[c] = {}; let writes = Object.keys(docs).map((id) => ({ path: 'config/' + id, op: 'set', data: docs[id] }));
  if (backup) { const b = JSON.parse(fs.readFileSync(backup, 'utf8')), data = isObj(b.data) ? b.data : b, start = M.apply(clone(base), clone(writes)), P = M.plan(start, data, { kind: 'backup', now: k.now, exported: b.exported || '' }); writes = writes.concat(P.writes.filter((w) => !/^config\/(procedure|helper)/.test(w.path))); const seen = {}; writes = writes.filter((w) => { const s = seen[w.path]; if (s) { Object.assign(s.data, w.data); return false; } seen[w.path] = w; return true; }); console.log('From the backup: ' + Object.keys(P.stats.added).map((c) => P.stats.added[c] + ' in ' + c).join(', ')); }
  console.log('To write, in order: ' + writeOut(out, writes, {}, base).join(', '));
}

/* ---------- command line ---------- */
const [cmd, ...rest] = process.argv.slice(2), opt = (n) => { const i = rest.indexOf('--' + n); return i < 0 ? '' : rest.splice(i, 2)[1]; }, nowArg = opt('now'), backup = opt('backup'), link = opt('link'), more = { trigger: opt('trigger'), chat: opt('chat'), connectors: opt('connectors') }, whereArg = opt('where'), json = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8').replace(/^\uFEFF/, '')); } catch (e) { return die(f + ' cannot be read as JSON: ' + e.message); } };
if (whereArg && !['cloud', 'computer'].includes(whereArg)) die('--where is cloud or computer');
/* brief notes which run this is next to the listing, so that plan knows it too */
const whereOf = (dir) => { const f = path.join(dir, 'run.where'); if (whereArg) { fs.writeFileSync(f, whereArg); return whereArg; } return fs.existsSync(f) ? fs.readFileSync(f, 'utf8').trim() : ''; };
const seenOf = (dir) => { const f = path.join(dir, 'run.seen'); return fs.existsSync(f) ? fs.readFileSync(f, 'utf8').trim() : null; };
if (cmd === 'brief' && rest[0]) { const db = readDb(rest[0]); need(db, ['tasks', 'events', 'mail', 'inbox', 'config', 'meta', 'alerts', 'series']); console.log(brief(db, clock(db.base, nowArg), whereOf(rest[0]))); fs.writeFileSync(path.join(rest[0], 'run.seen'), str(db.base.meta.review && db.base.meta.review.at)); }
else if (cmd === 'plan' && rest[2]) { const db = readDb(rest[0]); need(db, M.COLLS.filter((c) => c !== 'stats')); plan(db, json(rest[1]), rest[2], clock(db.base, nowArg), whereOf(rest[0]), seenOf(rest[0])); }
else if (cmd === 'check' && rest[1]) { const a = readDb(rest[0]), b = readDb(rest[1]); need(b, ['tasks', 'events', 'alerts', 'series', 'meta']); const lost = M.verify(a.base, b.base); if (lost.length) { console.log('LOOK AT THESE:\n- ' + lost.join('\n- ')); process.exitCode = 1; } else console.log('Checked ' + plural(Object.keys(b.base.tasks).length, 'task') + ', ' + plural(Object.keys(b.base.events).length, 'event') + ' and ' + plural(Object.keys(b.base.mail).length, 'mail day') + '. Nothing of the owner\'s was lost, and no routine task was made twice.' + (twice(b.base) ? '\n' + twice(b.base) : '')); }
else if (cmd === 'seed' && rest[1]) seed(rest[0], rest[1], backup, clock({}, nowArg), link, more);
else if (cmd === 'phone' && rest[0]) { const db = readDb(rest[0]); need(db, M.COLLS.filter((c) => !['stats', 'news'].includes(c))); phone(db, rest[1], rest[2] || 'out-phone', clock(db.base, nowArg)); }
else if (cmd === 'sheet' && rest[2]) { const db = readDb(rest[0]); need(db, ['tasks', 'mail', 'events', 'alerts', 'series', 'config', 'meta']); sheet(db, rest[1], rest[2], clock(db.base, nowArg || db.read)); } /* the time of the lists: of two collections at once, the later lists hold all that the other one wrote */
else if (cmd === 'version') console.log('DueDesk helper ' + M.VERSION);
else console.log('DueDesk helper ' + M.VERSION + '\n  brief <db> --where cloud|computer   what to know before reading mail, and which accounts this run reads\n  plan <db> <update.json> <out>   check an update and make the batches to write\n  phone <db> [<sheet file> <out>]   what the owner changed on the phone, as batches to write\n  sheet <after> <sheet file> <out>  what this run found, for the phone\n  check <before> <after>          make sure nothing of the owner\'s was lost\n  seed <setup folder> <out> --link <their DueDesk> [--trigger id] [--chat address] [--connectors "Gmail, Slack"] [--backup file]   the first documents of a new tracker');
