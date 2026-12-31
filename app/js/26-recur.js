/* DueDesk recurrence: one engine for "every working day", "every 10th", "the second Saturday", "quarterly on the 15th" and the rest.
   A routine keeps the old fields when an old schedule fits (daily, weekly, monthly); anything else is cadence 'custom' with a rule.
   Rule: { unit: day|week|month|year, every, from, work, days, wkst, by: date|weekday|workday, dates, nth, wd, nwd, months } */
(function () {
  'use strict';
  const D = window.D, S = D.store, { clean, arr, plural } = D;
  const nth = (n) => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
  const ORD = { 1: 'first', 2: 'second', 3: 'third', 4: 'fourth', 5: 'fifth', '-1': 'last' }, num = (x, d) => (isFinite(Number(x)) && x !== '' && x != null ? Number(x) : d);
  const list = (a) => (a.length > 1 ? a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1] : a[0] || '');
  D.nth = nth; D.ORD = ORD;
  const uniq = (a) => Array.from(new Set(a)).sort((x, y) => x - y);

  /* ---------- which days does a rule name? ---------- */
  const len = (y) => Number(D.monthEnd(y).slice(8)), monIx = (y) => Number(y.slice(0, 4)) * 12 + Number(y.slice(5, 7)) - 1;
  const inMonth = function (r, y) {
    const d = Number(y.slice(8)), L = len(y);
    if (r.by === 'weekday') { if (D.dow(y) !== r.wd) return false; return r.nth === -1 ? d + 7 > L : Math.ceil(d / 7) === r.nth; }
    if (r.by === 'workday') { if (!D.workday(y)) return false; const ym = y.slice(0, 8); let n = 0; if (r.nwd === -1) { for (let i = d + 1; i <= L; i++) if (D.workday(ym + D.pad2(i))) return false; return true; } for (let i = 1; i <= d; i++) if (D.workday(ym + D.pad2(i))) n++; return n === r.nwd; }
    return r.dates.some((x) => (x === -1 ? L : Math.min(x, L)) === d); /* the 31st in a short month is its last day */
  };
  D.occursOn = function (r, y) {
    if (r.unit === 'day') return r.work ? D.workday(y) : D.diff(r.from, y) >= 0 && D.diff(r.from, y) % r.every === 0;
    if (r.unit === 'week') { if (!r.days.includes(D.dow(y))) return false; if (r.every === 1) return true; const ws = (x) => D.addDays(x, -((D.dow(x) - r.wkst + 7) % 7)); const w = Math.round(D.diff(ws(r.from), ws(y)) / 7); return w >= 0 && w % r.every === 0; }
    if (r.unit === 'month') { const m = monIx(y) - monIx(r.from || y); if (r.every > 1 && (m < 0 || m % r.every)) return false; return inMonth(r, y); }
    const yr = Number(y.slice(0, 4)) - Number((r.from || y).slice(0, 4)); if (r.every > 1 && (yr < 0 || yr % r.every)) return false; return r.months.includes(Number(y.slice(5, 7))) && inMonth(r, y);
  };
  /* a rule from storage, made safe */
  D.cleanRule = function (x) {
    x = x && typeof x === 'object' ? x : {}; const ints = (a, lo, hi, or) => { const v = uniq(arr(a).map(Number).filter((n) => Number.isInteger(n) && ((n >= lo && n <= hi) || (or && n === -1)))); return v; };
    const r = { unit: ['day', 'week', 'month', 'year'].includes(x.unit) ? x.unit : 'month', every: Math.max(1, Math.min(52, Math.round(num(x.every, 1)))), from: D.isYMD(x.from) ? x.from : D.TODAY };
    if (r.unit === 'day') { r.work = !!x.work; return r; }
    if (r.unit === 'week') { r.days = ints(x.days, 0, 6); if (!r.days.length) r.days = [D.dow(r.from)]; r.wkst = [0, 1, 6].includes(x.wkst) ? x.wkst : D.weekStartsOn; return r; }
    r.by = ['date', 'weekday', 'workday'].includes(x.by) ? x.by : 'date';
    if (r.by === 'date') { r.dates = ints(x.dates, 1, 31, true); if (!r.dates.length) r.dates = [Number(r.from.slice(8))]; } else if (r.by === 'weekday') { r.nth = [1, 2, 3, 4, 5, -1].includes(Number(x.nth)) ? Number(x.nth) : 1; r.wd = [0, 1, 2, 3, 4, 5, 6].includes(Number(x.wd)) ? Number(x.wd) : 1; } else r.nwd = Number(x.nwd) === -1 ? -1 : Math.max(1, Math.min(23, Math.round(num(x.nwd, 1))));
    if (r.unit === 'year') { r.months = ints(x.months, 1, 12); if (!r.months.length) r.months = [Number(r.from.slice(5, 7))]; }
    return r;
  };
  const onWeekend = (r) => (r.unit === 'week' ? r.days.some((d) => !S.ws.workdays.includes(d)) : r.by === 'weekday' && !S.ws.workdays.includes(r.wd));
  D.shiftFor = (r) => (onWeekend(r) || (r.unit === 'day' && !r.work) ? 'keep' : 'prior');

  /* ---------- the dates that follow from a routine ---------- */
  const moved = (y, s) => (s === 'prior' ? D.workBack(y) : s === 'next' ? D.workNext(y) : y);
  const back = (y, n, work) => { if (!work) return D.addDays(y, -n); let d = y; for (let i = 0; i < n; i++) d = D.workBack(D.addDays(d, -1)); return d; };
  const label = function (r, y, covers) {
    if (r.unit === 'month' || r.unit === 'year') { const ym = covers === 'closed' ? D.addMonths(y, r.unit === 'month' ? -r.every : -1) : y; if (r.unit === 'year' && r.months.length === 1 && covers !== 'closed') return y.slice(0, 4); return D.MONL[Number(ym.slice(5, 7)) - 1] + ' ' + ym.slice(0, 4); }
    if (r.unit === 'week' && r.days.length === 1) { const ws = D.weekStart(y); return 'Week of ' + D.shortD(covers === 'closed' ? D.addDays(ws, -7) : ws); }
    return D.pretty(y);
  };
  /* key = the date the rule names, before any move, so a holiday added later can never open the same task twice */
  const occKey = (r, y) => (r.by === 'workday' && r.unit !== 'week' && r.unit !== 'day' ? y.slice(0, 7) + '-w' + (r.nwd === -1 ? 'last' : r.nwd) : y);
  D.occurrences = function (s, a, b) {
    const r = D.cleanRule(s.rule), sh = ['prior', 'next', 'keep'].includes(s.shift) ? s.shift : D.shiftFor(r), n = Math.max(0, Math.min(90, num(s.lead, 0))), out = [];
    for (let y = a, i = 0; y <= b && i < 2400; y = D.addDays(y, 1), i++) { if (s.until && y > s.until) break; if (!D.occursOn(r, y)) continue; const due = moved(y, sh); out.push({ key: occKey(r, y), on: y, due, opens: back(due, n, s.leadWorking), label: label(r, y, s.covers) }); }
    return out;
  };
  /* the old schedules, day by day: the period(s) open on day T */
  D.periodsFor = function (r, T) {
    const out = [], fix = (due) => (r.weekend === 'keep' ? due : D.workBack(due)), mk = (key, lab, opens, due) => { due = fix(due); out.push({ key, label: lab, opens: opens > due ? due : opens, due }); };
    if (r.cadence === 'daily') { if (D.workday(T)) mk(T, D.pretty(T), T, T); }
    else if (r.cadence === 'weekly') { const ws = D.addDays(T, -((D.dow(T) + 6) % 7)), od = (num(r.open_dow, 1) + 6) % 7, dd = (num(r.due_dow, 5) + 6) % 7; let opens = D.addDays(ws, od); if (opens > T) opens = D.addDays(opens, -7); const base = D.addDays(opens, -od); let due = D.addDays(base, dd); if (due < opens) due = D.addDays(due, 7); const cov = r.covers === 'closed' ? D.addDays(base, -7) : base; mk(D.weekKey(cov), 'Week of ' + D.shortD(cov), opens, due); }
    else if (r.cadence === 'monthly') { const dayIn = (ym, n) => ym + '-' + D.pad2(Math.min(num(n, 1), len(ym + '-01'))); let ym = T.slice(0, 7), opens = dayIn(ym, r.open_day); if (opens > T) { ym = D.addMonths(ym + '-01', -1).slice(0, 7); opens = dayIn(ym, r.open_day); } let due = dayIn(ym, r.due_day); if (due < opens) due = dayIn(D.addMonths(ym + '-01', 1).slice(0, 7), r.due_day); const cov = r.covers === 'closed' ? D.addMonths(ym + '-01', -1).slice(0, 7) : ym; mk(cov, D.MONL[Number(cov.slice(5)) - 1] + ' ' + cov.slice(0, 4), opens, due); }
    return out;
  };
  /* the next n due dates of any routine, from day T on */
  D.nextDue = function (s, n, T) {
    T = T || D.TODAY; const out = [];
    if (s.cadence === 'custom') { const far = D.cleanRule(s.rule).unit === 'year' ? 2300 : 800; for (const o of D.occurrences(s, D.addDays(T, -5), D.addDays(T, far))) { if (o.due >= T) out.push(o); if (out.length >= n) break; } return out; }
    const seen = new Set(); for (let y = T, i = 0; out.length < n && i < (s.cadence === 'monthly' ? 62 + n * 31 : 14 + n * 7); y = D.addDays(y, 1), i++) for (const p of D.periodsFor(s, y)) if (!seen.has(p.key) && p.due >= T) { seen.add(p.key); out.push(p); } return out;
  };

  /* ---------- in words ---------- */
  const inMonthText = (r) => (r.by === 'weekday' ? 'the ' + ORD[r.nth] + ' ' + D.DOWL[r.wd] : r.by === 'workday' ? 'the ' + (r.nwd === -1 ? 'last' : nth(r.nwd)) + ' working day' : 'the ' + list(r.dates.filter((x) => x !== -1).map(nth).concat(r.dates.includes(-1) ? ['last day'] : [])));
  D.ruleText = function (x) {
    const r = D.cleanRule(x), wd = (a) => list(a.slice().sort((p, q) => ((p + 6) % 7) - ((q + 6) % 7)).map((d) => D.DOWL[d]));
    if (r.unit === 'day') return r.work ? 'Every working day' : r.every === 1 ? 'Every day' : 'Every ' + r.every + ' days';
    if (r.unit === 'week') return r.every === 1 ? (r.days.length === 7 ? 'Every day' : 'Every ' + wd(r.days)) : (r.every === 2 ? 'Every other week' : 'Every ' + r.every + ' weeks') + ' on ' + wd(r.days);
    if (r.unit === 'month') return 'Every ' + (r.every > 1 ? r.every + ' months' : 'month') + ' on ' + inMonthText(r);
    const ms = r.months.map((m) => D.MONL[m - 1]), y = r.every > 1 ? 'Every ' + r.every + ' years' : 'Every year';
    if (r.months.length === 1) return y + ' on ' + (r.by === 'date' && r.dates.length === 1 && r.dates[0] !== -1 ? r.dates[0] + ' ' + ms[0] : inMonthText(r) + ' of ' + ms[0]);
    return (r.months.length === 4 && r.months.every((m, i) => m === r.months[0] + i * 3) ? 'Every quarter' : y) + ' on ' + inMonthText(r) + ' of ' + list(r.months.map((m) => D.MON[m - 1]));
  };
  D.cadence = function (r) {
    if (r.cadence === 'daily') return 'Every working day';
    if (r.cadence === 'weekly') return 'Every ' + D.DOWL[num(r.due_dow, 5)] + (num(r.open_dow, 1) === num(r.due_dow, 5) ? '' : ', appears ' + D.DOWL[num(r.open_dow, 1)]);
    if (r.cadence === 'monthly') return 'Every month on the ' + nth(num(r.due_day, 1)) + (num(r.open_day, 1) === num(r.due_day, 1) ? '' : ', appears on the ' + nth(num(r.open_day, 1)));
    if (r.cadence === 'custom') { const n = num(r.lead, 0); return D.ruleText(r.rule) + (n ? ', appears ' + plural(n, r.leadWorking ? 'working day' : 'day') + ' before' : ''); }
    return D.cap(clean(r.cadence) || 'Routine');
  };

  /* ---------- words to a rule: "every 10th", "second saturday of the month", "every 2 weeks on mon and thu" ----------
     Returns every sensible reading, best first: [{ rule, lead, leadWorking, text }] */
  const DAYW = { sun: 0, sunday: 0, sundays: 0, mon: 1, monday: 1, mondays: 1, tue: 2, tues: 2, tuesday: 2, tuesdays: 2, wed: 3, wednesday: 3, wednesdays: 3, thu: 4, thur: 4, thurs: 4, thursday: 4, thursdays: 4, fri: 5, friday: 5, fridays: 5, sat: 6, saturday: 6, saturdays: 6 };
  const ORDW = { first: 1, '1st': 1, second: 2, '2nd': 2, third: 3, '3rd': 3, fourth: 4, '4th': 4, fifth: 5, '5th': 5, last: -1 };
  D.parseRule = function (text) {
    let s = ' ' + D.lc(clean(text)).replace(/[.,;]/g, ' ').replace(/&/g, ' and ').replace(/\s+/g, ' ') + ' '; if (!s.trim()) return [];
    let lead = 0, leadWorking = false; s = s.replace(/ (?:appears? |open(?:s|ing)? |show(?:s)? )?(\d+|one|two|three|a) (working )?days? (?:before|early|earlier|ahead)(?: it is due)? /, (m, n, w) => { lead = { one: 1, a: 1, two: 2, three: 3 }[n] || Number(n); leadWorking = !!w; return ' '; });
    const from = D.TODAY, out = [], put = (r) => { const rule = D.cleanRule(Object.assign({ every: 1, from }, r)); out.push({ rule, lead: Math.min(90, lead), leadWorking, text: D.ruleText(rule) }); };
    const W = s.trim().split(' '), has = (re) => re.test(s), months = uniq(W.map((w) => D.MON.findIndex((m) => w.length >= 3 && D.lc(D.MONL[D.MON.indexOf(m)]).indexOf(w) === 0) + 1).filter((m) => m > 0 && !has(/ every month /)));
    const em = s.match(/ every (\d+|two|three|four|five|six|other) (day|week|month|year)s? /), ew = em ? { two: 2, three: 3, four: 4, five: 5, six: 6, other: 2 }[em[1]] || Number(em[1]) : 0;
    const days = uniq(W.filter((w) => DAYW[w] != null).map((w) => DAYW[w])), wkOrd = s.match(/ (first|second|third|fourth|fifth|last|1st|2nd|3rd|4th|5th) (sun\w*|mon(?!th)\w*|tue\w*|wed\w*|thu\w*|fri\w*|sat\w*) /), wkday = s.match(/ (first|second|third|last|\d+(?:st|nd|rd|th)?) (?:working|business) day /), quarter = has(/ (quarterly|every quarter|each quarter|per quarter|of the quarter) /);
    const yearly = has(/ (yearly|annually|every year|each year|a year) /) || (months.length > 0), unit = (r) => { const step = ew && em[2] === 'month' ? ew : quarter ? 3 : 1; if (yearly && !quarter) return Object.assign({ unit: 'year', months: months.length ? months : [Number(from.slice(5, 7))] }, r); if (step > 1 && 12 % step === 0) { const m0 = quarter ? 1 : Number(from.slice(5, 7)), m = []; for (let i = 0; i < 12 / step; i++) m.push(((m0 - 1 + i * step) % 12) + 1); return Object.assign({ unit: 'year', months: m }, r); } return Object.assign({ unit: 'month', every: step }, r); };
    if (wkday) { const n = wkday[1] === 'last' ? -1 : ORDW[wkday[1]] || parseInt(wkday[1], 10); put(unit({ by: 'workday', nwd: n })); return out; }
    if (has(/ (every|each) (working|business) day | (every|each) weekday | weekdays | daily on working days /)) { put({ unit: 'day', work: true }); return out; }
    if (wkOrd && days.length) { const n = ORDW[wkOrd[1]], d = DAYW[wkOrd[2]] != null ? DAYW[wkOrd[2]] : days[0], mine = has(/ (month|monthly|quarter|quarterly|year|yearly) /) || months.length; put(unit({ by: 'weekday', nth: n, wd: d })); if (n === 2 && !mine && has(/ every second /)) put({ unit: 'week', every: 2, days: [d] }); return out; }
    if (ew && em[2] === 'day') { put({ unit: 'day', every: ew }); return out; }
    if (has(/ (daily|every day|each day) /) && !days.length) { put({ unit: 'day', every: 1 }); return out; }
    if ((ew && em[2] === 'week') || has(/ (fortnightly|biweekly|every fortnight) /)) { put({ unit: 'week', every: ew && em[2] === 'week' ? ew : 2, days: days.length ? days : [D.dow(from)] }); return out; }
    if (days.length) { put({ unit: 'week', every: has(/ every other /) ? 2 : 1, days }); return out; }
    if (has(/ (weekly|every week|each week) /)) { put({ unit: 'week', every: 1, days: [D.dow(from)] }); return out; }
    const nums = uniq((s.match(/ (?:day )?(\d{1,2})(?:st|nd|rd|th)?(?= )/g) || []).map((x) => parseInt(x.replace(/\D+/g, ''), 10)).filter((n) => n >= 1 && n <= 31 && !(ew && String(n) === em[1]))), dates = nums.concat(has(/ (last day|month ?end|end of (the |each |every )?month|month-end) /) ? [-1] : []);
    if (dates.length) { put(unit({ by: 'date', dates })); return out; }
    if (has(/ (monthly|every month|each month|quarterly|every quarter|yearly|annually|every year) /) || months.length || (ew && em[2])) put(ew && em[2] === 'year' ? { unit: 'year', every: ew, months: [Number(from.slice(5, 7))], by: 'date', dates: [Number(from.slice(8))] } : unit({ by: 'date', dates: [quarter ? 1 : Number(from.slice(8))] }));
    return out;
  };

  /* ---------- tasks from routines ----------
     The page opens them. In Claude the daily collection opens the same ones from "next" when the page is not open. Where a tracker has
     its own procedure, that opens the old kinds (weekly, monthly), so the page leaves those alone. */
  D.runRoutines = async function () {
    if (D.synced && D.synced()) return 0; /* the DueDesk inside Claude opens them, once for both */
    if (!S.ws.setupDone && S.mode === 'local') return 0; if (S.mode === 'claude' && (S.canWrite === false || !S.ready || !S.loaded || !S.loaded.tasks || !S.loaded.series || !S.loaded['config/app'])) return 0;
    const T = D.TODAY, writes = [], inClaude = S.mode === 'claude', own = inClaude && D.ownProcedure(); let made = 0;
    for (const r of S.series) {
      const custom = r.cadence === 'custom'; if (!r.active || (own && !custom)) continue; const sk = r.key || r.id; let list;
      /* the coming dates are written down, so the daily collection can open a task on a day nobody opens the page */
      /* they are written again whenever they come out differently: the first one went by, or a holiday, a working day or the time zone changed */
      if (custom || inClaude) { const nx = D.nextDue(r, 12).map((o) => ({ key: o.key, opens: o.opens, due: o.due, label: o.label })), id = (L) => arr(L).map((o) => o && [o.key, o.opens, o.due].join(' ')).join('|'); if (id(nx) !== id(r.next)) writes.push(['series/' + r.id, { next: nx }, true]); }
      if (custom) { const since = D.isYMD(r.since) ? r.since : T, L = Math.max(0, Math.min(90, num(r.lead, 0))), daily = D.cleanRule(r.rule).unit === 'day'; list = D.occurrences(r, D.addDays(T, -75), D.addDays(T, L * (r.leadWorking ? 2 : 1) + 8)).filter((o) => o.opens <= T && o.due >= since).slice(daily ? -1 : -2); }
      else list = D.periodsFor(r, T).filter((p) => p.opens <= T && (!r.since || p.due >= r.since));
      for (const p of list) { const id = 'R-' + sk + '-' + p.key; if (S.taskById[id] || D.merge.isGone(S.deleted, 'tasks/' + id) || S.tasks.some((t) => D.merge.isPeriod(t, r, p))) continue; /* the same period may be here already, opened by Claude under another number */
        writes.push(['tasks/' + id, D.merge.routineTask(r, p)]); made++; }
    }
    try { for (const [path, doc, patch] of writes) { if (patch) await D.db.update(path, doc); else if (!(await D.db.create(path, doc))) made--; } } catch (e) { return 0; }
    if (made) D.toast(plural(made, 'routine task') + ' opened.');
    return made;
  };

  /* ---------- work that already repeats, spotted in your own tasks and mail ---------- */
  const DROP = new RegExp('\\b(' + D.MONL.concat(D.MON, D.DOWL, D.DOW).map(D.lc).join('|') + '|re|fw|fwd|week|weekly|month|monthly|daily|of|the|for|to|and|a|an|in|on|from|q[1-4]|wk|ending|dated|no)\\b', 'g');
  const norm = (t) => D.lc(t).replace(/\([^)]*\)/g, ' ').replace(DROP, ' ').replace(/[^a-z ]+/g, ' ').replace(/\b[a-z]{1,2}\b/g, ' ').replace(/\s+/g, ' ').trim();
  /* "Close the month" leaves one word once dates and small words are gone; then the whole title has to match */
  const keyOfTitle = (t) => { const k = norm(t); if (k.split(' ').length >= 2) return k; const w = D.lc(clean(t)); return k && w.split(' ').length >= 2 && !/\d/.test(w) ? w : ''; };
  const words = (t) => new Set(norm(t).split(' ').filter(Boolean)), alike = (a, b) => { const A = words(a), B = words(b); if (!A.size || !B.size) return 0; let n = 0; for (const x of A) if (B.has(x)) n++; return n / Math.min(A.size, B.size); };
  const mode = (a) => { const c = {}; let best = a[0]; for (const x of a) { c[x] = (c[x] || 0) + 1; if (c[x] > c[best]) best = x; } return [best, c[best] / a.length]; };
  /* dates to a rhythm, or null */
  D.rhythm = function (ds) {
    ds = Array.from(new Set(ds)).sort(); if (ds.length < 3) return null; const gaps = ds.slice(1).map((d, i) => D.diff(ds[i], d)), share = (f) => gaps.filter(f).length / gaps.length, [wd, wdS] = mode(ds.map(D.dow));
    if (ds.length >= 5 && ds.slice(1).filter((d, i) => D.workNext(D.addDays(ds[i], 1)) === d).length / gaps.length >= 0.7) return { unit: 'day', work: true };
    if (share((g) => g >= 5 && g <= 9) >= 0.7) return { unit: 'week', every: 1, days: [wd] };
    if (share((g) => g >= 13 && g <= 15) >= 0.7) return { unit: 'week', every: 2, days: [wd], from: ds[ds.length - 1] };
    if (share((g) => g >= 25 && g <= 37) >= 0.7) { const doms = ds.map((d) => Number(d.slice(8))), [dom, domS] = mode(doms), [n, nS] = mode(ds.map((d) => Math.ceil(Number(d.slice(8)) / 7))); if (domS < 0.7 && wdS >= 0.7 && nS >= 0.7) return { unit: 'month', by: 'weekday', nth: Number(n), wd: Number(wd) }; if (ds.every((d) => len(d) - Number(d.slice(8)) <= 1)) return { unit: 'month', by: 'date', dates: [-1] }; const mid = doms.slice().sort((a, b) => a - b)[Math.floor(doms.length / 2)]; if (doms.filter((x) => Math.abs(x - mid) <= 3).length / doms.length >= 0.7) return { unit: 'month', by: 'date', dates: [domS >= 0.5 ? Number(dom) : mid] }; }
    return null;
  };
  /* the name of the thing without the dates of one time it happened */
  const tidy = function (t) {
    const M = '(?:' + D.MONL.concat(D.MON).join('|') + ')\\w*'; let s = clean(String(t).replace(/^((re|fw|fwd):\s*)+/i, '').replace(/\s*\([^)]*\d[^)]*\)/g, ''));
    s = s.replace(new RegExp('[\\s,:-]*(?:for |of |dated |from |week of )?\\d{1,2}(?:st|nd|rd|th)?(?:\\s*(?:to|-|\u2013)\\s*\\d{1,2}(?:st|nd|rd|th)?)?\\s*(?:' + M + ')?,?\\s*(?:20\\d\\d)?$', 'i'), '').replace(new RegExp('[\\s,:-]*(?:for |of )?' + M + '\\s*(?:20\\d\\d)?$', 'i'), '');
    s = clean(s) || clean(t); return s.length > 6 && s === s.toUpperCase() ? s[0] + s.slice(1).toLowerCase() : s;
  };
  D.findRoutines = function () {
    const T = D.TODAY, no = new Set(arr(S.ws.routineNo)), G = new Map(), add = (k, x) => { if (!G.has(k)) G.set(k, []); G.get(k).push(x); }, has = S.series.map((r) => r.title);
    for (const t of S.tasks) { if (t.source === 'routine' || t.source === 'return' || clean(t.series)) continue; const d = t.due || t.opened || t.closed, k = keyOfTitle(t.title); if (!d || !k || D.diff(d, T) > 120) continue; add('t:' + k, { d, title: t.title, who: t.who, cat: t.cat, area: t.area, pri: t.priority }); }
    /* codes, receipts and newsletters repeat too, but nobody needs a task for them */
    const AUTO = /\b(otp|pin|passcode|one[- ]time|verif\w*|password|sign[- ]?in|log[- ]?in|receipt|newsletter|digest|unsubscribe|promo\w*|sale|webinar|statement of account ready)\b/i;
    for (const m of S.mailRows) { const k = norm(m.subject); if (!k || k.length < 4 || !m.date || AUTO.test(m.subject) || /no-?reply|newsletter|notification/i.test(m.from + ' ' + (m.addr || ''))) continue; add('m:' + D.lc(m.from) + '|' + k, { d: String(m.date).slice(0, 10), title: m.subject, who: m.from, cat: m.cat, area: m.area, mail: 1, sent: /sent/i.test(m.dir || m.box || '') }); }
    const out = [];
    for (const [k, xs] of G) { if (no.has(k) || xs.length < 3) continue; const rule = D.rhythm(xs.map((x) => x.d)); if (!rule || (xs[0].mail && xs.length < 4)) continue; const last = xs.slice().sort((a, b) => a.d.localeCompare(b.d)).pop(), title = tidy(last.title); if (D.diff(last.d, T) > (rule.unit === 'month' ? 45 : 21) || has.some((h) => alike(h, title) >= 0.6) || out.some((o) => alike(o.title, title) >= 0.75)) continue;
      const ds = Array.from(new Set(xs.map((x) => x.d))).sort(), pick = (f) => mode(xs.map((x) => x[f] || ''))[0]; out.push({ found: k, title: last.mail && !last.sent ? title + ' from ' + last.who : title, rule: D.cleanRule(Object.assign({ from: T }, rule)), who: pick('who'), cat: S.catNames.includes(pick('cat')) ? pick('cat') : '', area: pick('area'), priority: 'Normal', mail: !!last.mail, why: 'Seen ' + ds.length + ' times' + (last.mail ? ' in your mail' : '') + ': ' + ds.slice(-5).map(D.shortD).join(', ') }); }
    return out.sort((a, b) => b.why.length - a.why.length).slice(0, 12);
  };
})();
