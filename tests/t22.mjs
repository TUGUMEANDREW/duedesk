// DueDesk 2.2: the new parts. node t22.mjs [score|recur|look|ui|names]
import { chromium } from '/opt/node22/lib/node_modules/playwright/index.mjs';
const want = process.argv.slice(2), run = (n) => !want.length || want.includes(n), URL = 'http://127.0.0.1:8765/index.html';
const b = await chromium.launch({ channel: 'chrome', args: ['--no-sandbox'] });
let pass = 0, fail = 0; const fails = [];
const ok = (name, cond, detail) => { if (cond) pass++; else { fail++; fails.push(name + (detail !== undefined ? ' :: ' + JSON.stringify(detail).slice(0, 700) : '')); } };
const eq = (name, got, exp) => ok(name, JSON.stringify(got) === JSON.stringify(exp), { got, exp });
const sleep = (p, ms) => p.waitForTimeout(ms);
/* a page with an empty, set-up workspace, on Thursday 24 December 2026, 10:00 in Kampala */
async function open(o = {}) {
  const vp = o.vp || { width: 1440, height: 900 }, ctx = await b.newContext({ viewport: vp, deviceScaleFactor: 1, hasTouch: vp.width < 700, isMobile: vp.width < 700, timezoneId: 'Africa/Kampala' }), p = await ctx.newPage(), errs = []; p.setDefaultTimeout(6000);
  p.on('pageerror', (e) => errs.push(String(e.stack || e).slice(0, 500))); p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errs.push('console: ' + m.text().slice(0, 300)); });
  await p.clock.install({ time: new Date(o.at || '2026-12-24T10:00:00+03:00') });
  await p.addInitScript((x) => { if (!localStorage.getItem('t22')) { localStorage.setItem('t22', '1'); localStorage.setItem('cairn.v1.config', JSON.stringify({ workspace: Object.assign({ v: 3, name: 'DueDesk', owner: 'Dana Whitlock', tz: 'Africa/Kampala', setupDone: true }, x.ws || {}) })); if (x.prefs) localStorage.setItem('cairn.prefs', JSON.stringify(x.prefs)); if (x.tasks) localStorage.setItem('cairn.v1.tasks', JSON.stringify(x.tasks)); } }, { ws: o.ws, prefs: o.prefs, tasks: o.tasks });
  await p.goto(URL); await p.clock.runFor(900); await sleep(p, 150);
  await p.evaluate(() => {
    window.T = {
      async wipe() { const all = await D.db.all(); for (const c of ['tasks', 'series', 'events', 'mail', 'alerts']) for (const id in all[c] || {}) await D.db.del(c + '/' + id); await D.db.set('config/holidays', { items: [] }); await T.ws({}); },
      async ws(x) { await D.db.set('config/workspace', Object.assign({ v: 3, name: 'DueDesk', owner: 'Dana Whitlock', tz: 'Africa/Kampala', setupDone: true }, x)); await T.flush(); },
      async flush() { for (let i = 0; i < 6; i++) await Promise.resolve(); },
      async tasks(list) { let i = 0; for (const t of list) { i++; await D.db.set('tasks/' + (t.id || 'x' + i), Object.assign({ title: 'Task ' + i, status: 'open', priority: 'Normal', area: 'Work', kind: 'action', source: 'mine', opened: '2026-12-01', opens: '', due: '', log: [], mail: [] }, t)); } await T.flush(); },
      s: () => D.scoreOf('All', D.TODAY), day: (n) => D.addDays(D.TODAY, n),
    };
  });
  return { ctx, p, errs };
}
const ev = (p, f, a) => p.evaluate(f, a);

if (run('score')) {
  const { ctx, p, errs } = await open();
  eq('the test day is Thursday 24 Dec 2026', await ev(p, () => [D.TODAY, D.dow(D.TODAY)]), ['2026-12-24', 4]);
  // small workspaces
  const empty = await ev(p, async () => { await T.wipe(); const s = D.score('All'); return { ready: s.ready, v: s.value, change: s.change }; });
  ok('score: an empty workspace shows no number', empty.ready === false && Number.isFinite(empty.v) && empty.change === null, empty);
  ok('score: one task closed is not enough for a number', await ev(p, async () => { await T.tasks([{ status: 'done', closed: D.TODAY }]); return !D.score('All').ready; }));
  ok('score: the card says how many more', await ev(p, () => { D.go('today'); D.renderNow(); return /4 more tasks/.test(document.querySelector('.scr').textContent); }));
  // no close ever lowers it, from many random starting points
  const low = await ev(p, async () => {
    let seed = 7; const rnd = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; }; const bad = []; let n = 0;
    for (let round = 0; round < 40; round++) {
      await T.wipe(); const list = [], N = 6 + rnd(22);
      for (let i = 0; i < N; i++) { const done = rnd(3) > 0, due = rnd(5) ? T.day(rnd(40) - 28) : ''; list.push({ due, due0: due && !rnd(4) ? D.addDays(due, -1 - rnd(12)) : '', status: done ? 'done' : 'open', closed: done ? T.day(-rnd(35)) : '', kind: rnd(6) ? 'action' : 'waiting', opened: T.day(-40 - rnd(10)), snooze: !done && !rnd(6) ? T.day(3) : '' }); }
      await T.tasks(list); await T.ws({ score: { on: true, goal: rnd(2) ? 0 : 3 + rnd(20), preset: ['balanced', 'backlog', 'dates'][rnd(3)] } });
      for (const t of D.store.tasks.filter((x) => x.status === 'open').slice(0, 6)) { const a = T.s(); await D.db.update('tasks/' + t.id, { status: 'done', closed: D.TODAY }); await T.flush(); const c = T.s(); n++; if (c.raw < a.raw - 1e-9) bad.push({ round, t: [t.due, t.due0, t.kind], a: a.raw, c: c.raw, pa: [a.pace, a.dates, a.clear], pc: [c.pace, c.dates, c.clear], g: [a.goal, c.goal] }); }
    }
    return { n, bad: bad.slice(0, 5), k: bad.length };
  });
  ok('score: closing a task never lowers it (' + low.n + ' closes tried)', low.k === 0 && low.n > 100, low);
  // gaming it
  const game = await ev(p, async () => {
    await T.wipe(); const L = []; for (let i = 0; i < 6; i++) L.push({ id: 'd' + i, status: 'done', due: T.day(-3), closed: T.day(-3) }); for (let i = 0; i < 6; i++) L.push({ id: 'o' + i, due: T.day(-5) }); await T.tasks(L);
    const a = T.s().raw; for (let i = 0; i < 6; i++) await D.act.snooze(D.store.taskById['o' + i], T.day(5)); await T.flush(); const snooze = T.s().raw;
    for (let i = 0; i < 6; i++) await D.act.patchTask(D.store.taskById['o' + i], { snooze: '' }, ''); await T.flush(); const back = T.s().raw;
    const q = []; for (let i = 0; i < 6; i++) { const t = D.store.taskById['o' + i]; await D.act.patchTask(t, { due: T.day(9) }, ''); } await T.flush(); q.push(T.s().dates, D.store.taskById.o0.due0);
    for (let i = 0; i < 6; i++) await D.act.patchTask(D.store.taskById['o' + i], { due: T.day(12) }, ''); await T.flush(); q.push(D.store.taskById.o0.due0);
    const moved = T.s(); for (let i = 0; i < 6; i++) await D.db.update('tasks/o' + i, { status: 'dropped', closed: D.TODAY }); await T.flush(); const dropped = T.s();
    return { a, snooze, back, q, moved: { onTime: moved.onTime, lateN: moved.lateN, n: moved.n }, dropped: { closed: dropped.closed, all: dropped.all } };
  });
  ok('score: snoozing everything does not raise it', game.snooze <= game.a + 1e-9 && Math.abs(game.back - game.a) < 1e-9, game);
  ok('score: moving a date keeps the first one, and it still counts as late', game.q[1] === '2026-12-19' && game.q[2] === '2026-12-19' && game.moved.lateN === 6, game);
  ok('score: dropped tasks do not count as closed', game.dropped.closed === 6 && game.dropped.all === 6, game.dropped);
  const undo = await ev(p, async () => { await T.wipe(); const L = []; for (let i = 0; i < 7; i++) L.push({ status: 'done', due: T.day(-2), closed: T.day(-2) }); L.push({ id: 'one', due: T.day(-1) }); await T.tasks(L); const a = T.s().raw; await D.act.done(D.store.taskById.one); await T.flush(); const up = T.s().raw; await D.act.reopen(D.store.taskById.one); await T.flush(); return { a, up, back: T.s().raw }; });
  ok('score: goes up on a close and returns on reopen', undo.up > undo.a && Math.abs(undo.back - undo.a) < 1e-9, undo);
  const wait = await ev(p, async () => { await T.wipe(); const L = []; for (let i = 0; i < 6; i++) L.push({ status: 'done', closed: T.day(-2) }); for (let i = 0; i < 5; i++) L.push({ kind: 'waiting', due: T.day(-9) }); await T.tasks(L); const s = T.s(); return { clear: s.clear, od: s.od, dates: s.dates, v: s.value }; });
  ok('score: tasks waiting on someone else never count against you', wait.od === 0 && wait.clear === 1 && Number.isFinite(wait.v), wait);
  const nodue = await ev(p, async () => { await T.wipe(); const L = []; for (let i = 0; i < 8; i++) L.push({ status: 'done', closed: T.day(-1) }); for (let i = 0; i < 3; i++) L.push({}); await T.tasks(L); const s = T.s(); return { dates: s.dates, v: s.value }; });
  ok('score: with no due dates at all the date part is left out', nodue.dates === null && nodue.v > 0 && nodue.v <= 100, nodue);
  const partial = await ev(p, async () => { const out = []; for (const x of [undefined, null, {}, { goal: 'x' }, { goal: -4, preset: 'nope' }, { on: false }, []]) { await T.ws({ score: x }); const s = D.store.ws.score; out.push([s.on, s.goal, s.preset, Number.isFinite(D.score('All').value)]); } return out; });
  ok('score: damaged settings fall back to defaults', partial.every((x) => x[3] && x[1] === 0 && x[2] === 'balanced') && partial[5][0] === false, partial);
  ok('score: turning it off removes the card', await ev(p, async () => { await T.ws({ score: { on: false } }); D.go('today'); D.renderNow(); const n = document.querySelectorAll('.scr').length; await T.ws({}); return n === 0; }));
  ok('no page errors (score)', errs.length === 0, errs.slice(0, 4)); await ctx.close();

  // Monday morning, and a week with a holiday in it
  const mo = await open({ at: '2026-12-21T07:30:00+03:00' });
  const m = await ev(mo.p, async () => { await T.wipe(); const L = []; for (let w = 1; w <= 5; w++) for (let i = 0; i < 6; i++) L.push({ status: 'done', closed: D.addDays('2026-12-21', -7 * w + (i % 5)) }); await T.tasks(L); const fri = D.scoreOf('All', '2026-12-18').value, now = D.score('All'); return { fri, mon: now.value, streak: now.streak, need: now.need }; });
  ok('score: Monday morning is not punished', m.mon >= m.fri - 3 && m.streak === 5 * 5, m);
  const hol = await ev(mo.p, async () => { const need0 = D.scoreOf('All', '2026-12-29').need; await D.db.set('config/holidays', { items: [{ date: '2026-12-25', name: 'Christmas' }, { date: '2026-12-28', name: 'Boxing Day, observed' }] }); await T.flush(); return { need0, need1: D.scoreOf('All', '2026-12-29').need }; });
  ok('score: a holiday week asks for less', hol.need1 < hol.need0, hol);
  await mo.ctx.close();
}

if (run('recur')) {
  const { ctx, p, errs } = await open(); await ev(p, () => T.wipe());
  const occ = (s, a, z) => ev(p, ([s, a, z]) => D.occurrences(s, a, z).map((o) => [o.key, o.due, o.opens]), [s, a, z]);
  const R = (rule, o) => Object.assign({ cadence: 'custom', rule }, o || {});
  eq('every 10th: 10 Jan 2027 is a Sunday, so it is due Friday 8, and keeps its key', await occ(R({ unit: 'month', by: 'date', dates: [10] }), '2027-01-01', '2027-02-28'), [['2027-01-10', '2027-01-08', '2027-01-08'], ['2027-02-10', '2027-02-10', '2027-02-10']]);
  eq('every second Saturday stays on Saturday', await occ(R({ unit: 'month', by: 'weekday', nth: 2, wd: 6 }), '2027-01-01', '2027-03-31'), [['2027-01-09', '2027-01-09', '2027-01-09'], ['2027-02-13', '2027-02-13', '2027-02-13'], ['2027-03-13', '2027-03-13', '2027-03-13']]);
  eq('the 31st in February is its last day', (await occ(R({ unit: 'month', by: 'date', dates: [31] }, { shift: 'keep' }), '2027-02-01', '2027-03-31')).map((x) => x[1]), ['2027-02-28', '2027-03-31']);
  eq('the 30th and 31st in February make one task', (await occ(R({ unit: 'month', by: 'date', dates: [30, 31] }, { shift: 'keep' }), '2027-02-01', '2027-02-28')).length, 1);
  eq('a fifth Friday only comes in months that have one', (await occ(R({ unit: 'month', by: 'weekday', nth: 5, wd: 5 }), '2027-01-01', '2027-04-30')).map((x) => x[0]), ['2027-01-29', '2027-04-30']);
  await ev(p, async () => { await D.db.set('config/holidays', { items: [{ date: '2027-03-31', name: 'Day off' }] }); await T.flush(); });
  eq('the last working day moves when the 31st is a holiday, key unchanged', await occ(R({ unit: 'month', by: 'workday', nwd: -1 }), '2027-03-01', '2027-03-31'), [['2027-03-wlast', '2027-03-30', '2027-03-30']]);
  await ev(p, async () => { await D.db.set('config/holidays', { items: [] }); await T.flush(); });
  eq('the same routine without the holiday has the same key', (await occ(R({ unit: 'month', by: 'workday', nwd: -1 }), '2027-03-01', '2027-03-31')).map((x) => x.slice(0, 2)), [['2027-03-wlast', '2027-03-31']]);
  eq('every 2 weeks across New Year', (await occ(R({ unit: 'week', every: 2, days: [4], from: '2026-12-24', wkst: 1 }), '2026-12-20', '2027-02-05')).map((x) => x[0]), ['2026-12-24', '2027-01-07', '2027-01-21', '2027-02-04']);
  eq('every 2 weeks, weeks starting on Sunday', (await occ(R({ unit: 'week', every: 2, days: [0, 6], from: '2026-12-26', wkst: 0 }), '2026-12-20', '2027-01-20')).map((x) => x[0]), ['2026-12-20', '2026-12-26', '2027-01-03', '2027-01-09', '2027-01-17'].filter((d) => d >= '2026-12-20'));
  eq('yearly on 29 February falls on the 28th in a common year', (await occ(R({ unit: 'year', by: 'date', dates: [29], months: [2] }, { shift: 'keep' }), '2027-01-01', '2028-12-31')).map((x) => x[1]), ['2027-02-28', '2028-02-29']);
  eq('quarterly on the 15th', (await occ(R({ unit: 'year', by: 'date', dates: [15], months: [1, 4, 7, 10] }, { shift: 'keep' }), '2027-01-01', '2027-12-31')).map((x) => x[1]), ['2027-01-15', '2027-04-15', '2027-07-15', '2027-10-15']);
  eq('"until" on a date keeps that date and stops after it', (await occ(R({ unit: 'week', days: [1] }, { until: '2027-01-11' }), '2027-01-01', '2027-02-01')).map((x) => x[0]), ['2027-01-04', '2027-01-11']);
  eq('appears 3 working days before', (await occ(R({ unit: 'month', by: 'date', dates: [12] }, { lead: 3, leadWorking: true }), '2027-01-01', '2027-01-31'))[0], ['2027-01-12', '2027-01-12', '2027-01-07']);
  // the words people type
  const words = await ev(p, () => ['every 10th of the month', 'every second saturday of the month', 'every second saturday', 'last working day of the month', 'every 2 weeks on mon and thu', 'quarterly on the 15th', 'every weekday', 'every monday and friday', 'every year on 5 march', 'last day of every month', '1st and 15th of every month', 'every 3 months on the 10th', 'every 10 days', 'second working day, 2 days before', 'gibberish here'].map((w) => [w, D.parseRule(w).map((x) => x.text + (x.lead ? ' -' + x.lead : ''))]));
  const W = Object.fromEntries(words);
  eq('"every 10th of the month"', W['every 10th of the month'], ['Every month on the 10th']);
  eq('"every second saturday of the month"', W['every second saturday of the month'], ['Every month on the second Saturday']);
  eq('"every second saturday" offers both readings', W['every second saturday'], ['Every month on the second Saturday', 'Every other week on Saturday']);
  eq('"last working day of the month"', W['last working day of the month'], ['Every month on the last working day']);
  eq('"every 2 weeks on mon and thu"', W['every 2 weeks on mon and thu'], ['Every other week on Monday and Thursday']);
  eq('"quarterly on the 15th"', W['quarterly on the 15th'], ['Every quarter on the 15th of Jan, Apr, Jul and Oct']);
  eq('"every weekday"', W['every weekday'], ['Every working day']); eq('"every monday and friday"', W['every monday and friday'], ['Every Monday and Friday']);
  eq('"every year on 5 march"', W['every year on 5 march'], ['Every year on 5 March']); eq('"last day of every month"', W['last day of every month'], ['Every month on the last day']);
  eq('"1st and 15th of every month"', W['1st and 15th of every month'], ['Every month on the 1st and 15th']);
  ok('"every 3 months on the 10th" gives four months a year', /10th of/.test(W['every 3 months on the 10th'][0]) && W['every 3 months on the 10th'].length === 1, W['every 3 months on the 10th']);
  eq('"every 10 days"', W['every 10 days'], ['Every 10 days']); eq('"second working day, 2 days before"', W['second working day, 2 days before'], ['Every month on the 2nd working day -2']); eq('words that name no schedule', W['gibberish here'], []);
  // tasks from routines
  const mk = await ev(p, async () => {
    const out = {}; await T.wipe(); const put = async (id, r) => { await D.db.set('series/' + id, Object.assign({ key: id, title: 'Routine ' + id, active: true, area: 'Work', priority: 'Normal', cadence: 'custom', since: D.TODAY }, r)); await T.flush(); };
    await put('a', { rule: { unit: 'month', by: 'date', dates: [24], from: D.TODAY } }); await put('b', { rule: { unit: 'month', by: 'date', dates: [10], from: D.TODAY } });
    await D.runRoutines(); await T.flush(); out.first = D.store.tasks.map((t) => [t.id, t.due]); await D.runRoutines(); await T.flush(); out.again = D.store.tasks.length;
    await D.db.set('config/holidays', { items: [{ date: '2026-12-24', name: 'Eve' }] }); await T.flush(); await D.runRoutines(); await T.flush(); out.holiday = D.store.tasks.length; await D.db.set('config/holidays', { items: [] }); await T.flush();
    /* the rule is edited while its task is open: the open one stays, the new date comes later */
    await D.act.patchSeries(D.store.series.find((r) => r.id === 'a'), { rule: { unit: 'month', by: 'date', dates: [28], from: D.TODAY } }, ''); await D.runRoutines(); await T.flush(); out.edited = D.store.tasks.filter((t) => t.series === 'a').map((t) => t.due);
    out.old = D.periodsFor({ cadence: 'custom', rule: {} }, D.TODAY).length; out.next = (D.store.series.find((r) => r.id === 'b').next || []).slice(0, 2);
    return out;
  });
  eq('a routine due today opens one task, one due on the 10th does not reach back', mk.first, [['R-a-2026-12-24', '2026-12-24']]);
  ok('running again, or adding a holiday, never makes a second one', mk.again === 1 && mk.holiday === 1, mk);
  eq('editing the schedule leaves the open task alone', mk.edited, ['2026-12-24']); ok('an older engine makes nothing from a custom routine', mk.old === 0);
  eq('the next dates are written down for the refresh to use', mk.next.map((x) => [x.key, x.due]), [['2027-01-10', '2027-01-08'], ['2027-02-10', '2027-02-10']]);
  const gone = await ev(p, async () => { await T.wipe(); await D.db.set('series/w', { key: 'w', title: 'Weekly thing', active: true, area: 'Work', cadence: 'custom', since: D.addDays(D.TODAY, -40), rule: { unit: 'week', days: [2], from: D.addDays(D.TODAY, -40) } }); await D.db.set('series/d', { key: 'd', title: 'Daily thing', active: true, area: 'Work', cadence: 'custom', since: D.addDays(D.TODAY, -40), rule: { unit: 'day', work: true, from: D.addDays(D.TODAY, -40) } }); await T.flush(); await D.runRoutines(); await T.flush(); return D.store.tasks.map((t) => [t.series, t.due]).sort(); });
  eq('after three weeks away: the last two of a weekly routine, today only of a daily one', gone, [['d', '2026-12-24'], ['w', '2026-12-15'], ['w', '2026-12-22']].concat([]).sort());
  // spotting repeats
  const det = await ev(p, async () => {
    await T.wipe(); const L = [], add = (title, ds, o) => ds.forEach((d) => L.push(Object.assign({ title, due: d, status: d < D.TODAY ? 'done' : 'open', closed: d < D.TODAY ? d : '' }, o || {})));
    add('Send the stock count', ['2026-11-27', '2026-12-04', '2026-12-11', '2026-12-18']); add('Pay the electricity bill', ['2026-09-10', '2026-10-09', '2026-11-10', '2026-12-10']);
    add('Committee meeting notes', ['2026-09-12', '2026-10-10', '2026-11-14', '2026-12-12']); add('Call the plumber', ['2026-12-01', '2026-12-03', '2026-12-20']); add('Close the month', ['2026-09-30', '2026-10-31', '2026-11-30']);
    add('Weekly standup summary', ['2026-12-04', '2026-12-11', '2026-12-18'], { series: 'st', source: 'routine' }); await T.tasks(L); const f = D.findRoutines(); const out = f.map((x) => [x.title, D.ruleText(x.rule), x.why]);
    await T.ws({ routineNo: f.map((x) => x.found) }); return { out, after: D.findRoutines().length };
  });
  eq('repeats are found, one-offs and existing routines are not', det.out.map((x) => x.slice(0, 2)).sort(), [['Close the month', 'Every month on the last day'], ['Committee meeting notes', 'Every month on the second Saturday'], ['Pay the electricity bill', 'Every month on the 10th'], ['Send the stock count', 'Every Friday']].sort());
  ok('each suggestion says why', det.out.every((x) => /^Seen \d+ times: /.test(x[2])), det.out); eq('a suggestion turned down stays away', det.after, 0);
  // the dialog, by hand
  await ev(p, async () => { await T.wipe(); D.prefs.sub.routines = 'routines'; D.go('routines'); D.renderNow(); });
  ok('no page errors (routines)', errs.length === 0, errs.slice(0, 4)); await ctx.close();
}

if (run('look')) {
  const { ctx, p, errs } = await open(); await ev(p, () => T.wipe());
  eq('hex codes people type', await ev(p, () => ['#abc', '1D4ED8', ' #1d4ed8 ', '#1D4ED8FF', '#GGGGGG', '', 'red', '#12', '#12345'].map(D.hexIn)), ['#AABBCC', '#1D4ED8', '#1D4ED8', '', '', '', '', '', '']);
  // contrast over many looks, both themes, own colours included
  const c = await ev(p, () => {
    const acc = D.ACCENTS.map((x) => x[1]).concat(['#000000', '#FFFFFF', '#FFFF00', '#FF00FF', '#00FF88', '#7F7F7F']), out = { n: 0, min: { ink: 99, ink3: 99, ink4: 99, accent: 99, btn: 99, late: 99, slab: 99 }, at: {}, over: [] };
    const see = (k, v, w) => { if (v < out.min[k]) { out.min[k] = v; out.at[k] = w; } };
    for (const dark of [false, true]) for (const a of acc) for (const tone of (dark ? D.DTONES : D.TONES).map((x) => x[0])) for (const con of D.CONTRASTS.map((x) => x[0])) for (const own of tone === 'custom' ? ['#000000', '#FFFFFF', '#FFC0CB', '#112233', '#808000'] : ['']) for (const sh of dark ? ['dark', 'dim', 'deep'] : ['light', 'medium', 'deep']) {
      const v = D.lookTokens({ accent: a, tone, dtone: tone, contrast: con, shade: sh, dshade: sh, lightBg: own, darkBg: own, side: 'slab', sideColor: '' }, dark), S4 = [v.paper, v.surface, v.raise, v.wash], w = [dark ? 'dark' : 'light', a, tone, con, sh, own].join(' '); out.n++;
      const lo = (x, bs) => Math.min(...bs.map((y) => D.contrast(x, y)));
      see('ink', lo(v.ink, S4), w); see('ink3', lo(v['ink-3'], S4), w); see('ink4', lo(v['ink-4'], S4), w); see('accent', lo(v.accent, S4.concat(v['accent-wash'])), w); see('btn', D.contrast(v.accent, v['accent-ink']), w); see('late', lo(v.late, S4), w); see('slab', D.contrast(v.slab, v['slab-ink-2']), w);
      if (con === 'black' && v.ink !== (dark ? '#FFFFFF' : '#000000')) out.over.push(w);
    }
    return out;
  });
  console.log('contrast over', c.n, 'looks', JSON.stringify(Object.fromEntries(Object.entries(c.min).map(([k, v]) => [k, +v.toFixed(2)]))));
  ok('contrast: text at least 5:1 on every page colour', c.min.ink >= 5, [c.min.ink, c.at.ink]); for (const k of ['ink3', 'ink4', 'accent', 'late', 'slab']) ok('contrast: ' + k + ' at least 4.5:1', c.min[k] >= 4.5, [c.min[k], c.at[k]]);
  ok('contrast: button text at least 4.5:1', c.min.btn >= 4.5, [c.min.btn, c.at.btn]); eq('Black contrast is really black, and white in the dark theme', c.over, []);
  const pale = await ev(p, () => { const o = []; for (const sc of ['#FFFFFF', '#FFF4C2', '#808080', '#000000', '#F97316']) for (const dark of [false, true]) { const v = D.lookTokens({ accent: '#1D4ED8', tone: 'tint', dtone: 'tint', contrast: 'balanced', shade: 'medium', dshade: 'dark', side: 'slab', sideColor: sc }, dark); o.push([sc, +D.contrast(v.slab, v['slab-ink']).toFixed(1), +D.contrast(v.slab, v['slab-ink-2']).toFixed(1), +D.contrast(v['slab-hot'], v['slab-hot-ink']).toFixed(1)]); } return o; });
  ok('a pale, grey or bright sidebar keeps readable text', pale.every((x) => x[1] >= 4.5 && x[2] >= 4.5 && x[3] >= 4.5), pale);
  ok('a black accent still shows in the dark theme', await ev(p, () => { const v = D.lookTokens({ accent: '#000000', dtone: 'tint', contrast: 'balanced', dshade: 'dark', side: 'slab', sideColor: '' }, true); return D.contrast(v.accent, v.paper) >= 4.5; }));
  // the hex box in Settings, live
  await ev(p, () => { D.savePrefs({ theme: 'dark' }); D.applyLook(); D.go('today'); D.openPanel('look'); }); await p.clock.runFor(200);
  ok('dark main colour has a hex box', await ev(p, () => { const x = [...document.querySelectorAll('#spanel .cf-x')].map((e) => e.getAttribute('aria-label')); return x.length >= 2; }), await ev(p, () => [...document.querySelectorAll('#spanel .cf-x')].map((e) => e.getAttribute('aria-label'))));
  const setHex = async (re, v) => { const id = await ev(p, (re) => { const e = [...document.querySelectorAll('#spanel .cf-x')].find((x) => new RegExp(re, 'i').test(x.getAttribute('aria-label'))); return e && e.id; }, re); if (!id) return null; await p.locator('#' + id).fill(v); const live = await ev(p, () => getComputedStyle(document.documentElement).getPropertyValue('--paper').trim() + '|' + getComputedStyle(document.documentElement).getPropertyValue('--accent').trim()); await p.locator('#' + id).press('Enter'); await p.clock.runFor(200); return live; };
  const acc0 = await setHex('accent', '#0A7'); ok('typing a hex code repaints at once and is saved', !!acc0 && await ev(p, () => D.prefs.accent) === '#00AA77', [acc0, await ev(p, () => D.prefs.accent)]);
  await p.locator('#spanel .tones button', { hasText: 'My own' }).click(); await p.clock.runFor(200); const bg = await setHex('page', '#2A1030'); ok('dark main area takes any hex code', await ev(p, () => D.prefs.darkBg === '#2A1030' && D.prefs.dtone === 'custom' && getComputedStyle(document.documentElement).getPropertyValue('--paper').trim().toUpperCase() === '#2A1030'), [bg, await ev(p, () => [D.prefs.darkBg, D.prefs.dtone])]);
  ok('a wrong code changes nothing', await (async () => { await setHex('accent', '#GGGGGG'); return await ev(p, () => D.prefs.accent) === '#00AA77'; })());
  // logo and name
  const lg = await ev(p, () => { const a = D.svgSized('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 20"><rect width="40" height="20"/></svg>'), out = { has: /width=/.test(a) || /width%3D/i.test(a) || /base64/.test(a) }; try { D.svgSized('<html><body>x</body></html>'); out.bad = 'accepted'; } catch (e) { out.bad = 'refused'; } return out; });
  ok('an SVG logo without a size is given one, a wrong file is refused', lg.has && lg.bad === 'refused', lg);
  await ev(p, async () => { D.closePanel(); await T.ws({ name: 'Forty characters of a workspace name here', owner: 'Dr. Wilhelmina Featherstonehaugh-Cholmondeley' }); D.renderNow(); }); await p.clock.runFor(200);
  const nm = await ev(p, () => { const s = document.querySelector('#side'), b = document.querySelector('#side .brand') || s.firstElementChild; return { over: s.scrollWidth > s.clientWidth + 1, title: document.title, hello: document.querySelector('#hello').textContent.trim(), page: document.documentElement.scrollWidth <= innerWidth }; });
  ok('a 40-character app name fits the sidebar and names the tab', !nm.over && nm.page && nm.title === 'Forty characters of a workspace name here', nm); eq('the greeting keeps the title and uses the first name', nm.hello, 'Good morning, Dr. Wilhelmina');
  ok('no page errors (look)', errs.length === 0, errs.slice(0, 4)); await ctx.close();
}

if (run('ui')) {
  const tasks = {}; const T0 = '2026-12-24', add = (n, d) => { const x = new Date(Date.UTC(2026, 11, 24 + n)); return x.toISOString().slice(0, 10); }; let k = 0;
  const put = (o) => { k++; tasks['k' + k] = Object.assign({ title: 'Task number ' + k, status: 'open', priority: 'Normal', area: 'Work', kind: 'action', source: 'mine', opened: add(-20), opens: '', due: '', log: [], mail: [], cat: ['Reports', 'Payments', 'Admin'][k % 3] }, o); };
  for (let i = 0; i < 6; i++) put({ due: add(-1 - i) }); for (let i = 0; i < 4; i++) put({ due: T0, priority: 'High' }); put({ due: add(1) }); put({ due: add(2) }); for (let i = 0; i < 3; i++) put({ due: add(6) }); for (let i = 0; i < 3; i++) put({ due: add(20) }); for (let i = 0; i < 2; i++) put({});
  for (let i = 0; i < 4; i++) put({ kind: 'waiting', due: add(-2 + i) }); for (let i = 0; i < 3; i++) put({ opens: add(3 + i), due: add(9) }); for (let i = 0; i < 9; i++) put({ status: 'done', closed: add(-i), due: add(-i) }); put({ due: add(-3), snooze: add(4) }); put({ area: 'Personal', status: 'done', closed: add(-1) });
  const { ctx, p, errs } = await open({ tasks });
  const go = async (js) => { await ev(p, js); await p.clock.runFor(250); };
  // tabs hold every task once
  const tb = await ev(p, () => { const by = {}, ns = ['open', 'waiting', 'upcoming', 'done']; let multi = 0; for (const t of D.store.tasks) { const n = ns.filter((s) => D.inTab(t, s)).length; if (n > 1) multi++; if (n === 0) by.none = (by.none || 0) + 1; } for (const s of ns) by[s] = D.store.tasks.filter((t) => D.inTab(t, s)).length; return { multi, by, all: D.store.tasks.length }; });
  ok('every task is in exactly one tab', tb.multi === 0 && !tb.by.none && tb.by.open + tb.by.waiting + tb.by.upcoming + tb.by.done === tb.all, tb);
  for (const s of ['open', 'waiting', 'upcoming', 'done']) { await ev(p, (s) => { D.prefs.sub.tasks = s; D.savePrefs({ layout: 'list' }); D.go('tasks'); }, s); await p.clock.runFor(250); const x = await ev(p, (s) => { const n = Number((document.querySelector('#pane .bar .tab[aria-selected="true"] .n, #pane .bar .tab[aria-current="true"] .n, #pane .bar .tab.on .n') || {}).textContent), due = D.facets(s).due.reduce((a, b) => a + b.n, 0), rows = new Set([...document.querySelectorAll('#pane [data-type="task"][data-id]')].map((r) => r.dataset.id)).size; return { n, due, rows }; }, s); ok('tab ' + s + ': its number, its rows and the Due slicer agree', x.n === x.due && x.rows === x.n, x); }
  await go(() => { D.prefs.sub.tasks = 'open'; D.go('tasks'); });
  const gr = await ev(p, () => { const f = Object.fromEntries(D.facets('open').due.map((x) => [x.label, x.n])), g = Object.fromEntries([...document.querySelectorAll('#pane .grp')].map((s) => [s.querySelector('.grp-h span:not(.n)').textContent, s.querySelectorAll('.row').length])); return { f, g }; });
  ok('the Due slicer and the groups below it show the same numbers', Object.keys(gr.g).every((k) => gr.g[k] === gr.f[k]) && !('Waiting' in gr.g), gr);
  // a view saved in 2.1 with the old Waiting filter
  const v = await ev(p, () => { const x = { id: 'v1', name: 'Chase', sub: 'open', filt: { kind: ['waiting'] } }; return [D.viewSub(x), D.viewCount(x)]; }); eq('a saved view for waiting tasks opens the Waiting tab', v, ['waiting', 4]);
  // Today
  await go(() => D.go('today'));
  eq('greeting by the clock', await ev(p, () => ['00:10', '04:59', '05:00', '11:59', '12:00', '16:59', '17:00', '23:30'].map(D.dayPart)), ['evening', 'evening', 'morning', 'morning', 'afternoon', 'afternoon', 'evening', 'evening']);
  ok('greeting uses the workspace time zone', await ev(p, async () => { await T.ws({ tz: 'Asia/Tokyo' }); const a = D.greeting(); await T.ws({ tz: 'America/New_York' }); const b = D.greeting(); await T.ws({ tz: 'Africa/Kampala' }); return [a, b, D.greeting()].join('|') === 'Good afternoon, Dana|Good evening, Dana|Good morning, Dana'; }), await ev(p, () => D.greeting()));
  await go(() => D.renderNow());
  const tc = await ev(p, () => ({ tiles: [...document.querySelectorAll('.tcats button')].map((b) => b.textContent), rows: new Set([...document.querySelectorAll('#pane .blk [data-type="task"]')].map((r) => r.dataset.id)).size }));
  await p.locator('.tcats button', { hasText: 'Payments' }).first().click(); await p.clock.runFor(250);
  const tc2 = await ev(p, () => { const ids = [...document.querySelectorAll('#pane .blk [data-type="task"]')].map((r) => r.dataset.id), n = Number(([...document.querySelectorAll('.tcats button')].find((b) => /Payments/.test(b.textContent)).querySelector('.n') || {}).textContent); return { ok: ids.every((i) => D.store.taskById[i].cat === 'Payments'), n, heads: [...document.querySelectorAll('#pane .blk .grp-h .n')].reduce((a, e) => a + Number(e.textContent), 0) }; });
  ok('Today category slicer filters every block, and its number adds up', tc2.ok && tc2.n === tc2.heads, { tc, tc2 }); await go(() => { D.ui.tcat = []; D.render(); });
  // which space am I in
  await go(() => { D.setSpace('Personal'); D.prefs.sub.tasks = 'open'; D.go('tasks'); });
  const sp = await ev(p, () => ({ chip: document.querySelector('#schip') && document.querySelector('#schip').textContent, txt: document.querySelector('#pane').textContent.replace(/\s+/g, ' ') })); ok('the space is named beside the title, and an empty space says where the tasks are', /Personal/.test(sp.chip || '') && /Everything|Work/.test(sp.txt), sp.chip);
  for (const tab of ['today', 'events', 'mail', 'alerts', 'insights']) { await ev(p, (t) => D.go(t), tab); await p.clock.runFor(200); ok('space chip on ' + tab, await p.locator('#schip').count() === 1); }
  await go(() => D.setSpace('All'));
  ok('a space that no longer exists falls back to Everything', await ev(p, async () => { D.ui.space = 'Gone'; D.savePrefs({ space: 'Gone' }); await T.ws({}); return D.ui.space; }) === 'All');
  // keys
  await go(() => { D.prefs.sub.tasks = 'open'; D.go('tasks'); }); const side = () => ev(p, () => Math.round(document.querySelector('#side').getBoundingClientRect().width));
  const w0 = await side(); await p.keyboard.press('['); await p.clock.runFor(300); await sleep(p, 300); const w1 = await side(); await p.keyboard.press('['); await p.clock.runFor(300); await sleep(p, 300); const w2 = await side(); ok('[ closes and opens the sidebar', w1 < w0 && w2 === w0, [w0, w1, w2]);
  await p.locator('#qa').click(); await p.keyboard.type('a[b'); await p.clock.runFor(200); ok('[ in a text field is just a character', await p.locator('#qa').inputValue() === 'a[b' && await side() === w0); await p.locator('#qa').fill(''); await p.keyboard.press('Escape');
  await p.keyboard.press(','); await p.clock.runFor(300); ok('comma opens the settings for this screen', await ev(p, () => D.ui.panel) === 'slicers');
  const st0 = await ev(p, () => [D.prefs.sub.tasks, D.store.tasks.filter((t) => t.status === 'done').length, D.ui.kb]); for (const key of ['x', 'j', '2', '3', 'k']) await p.keyboard.press(key); await p.clock.runFor(300);
  eq('X, J and the number keys do nothing while the settings panel has the keyboard', await ev(p, () => [D.prefs.sub.tasks, D.store.tasks.filter((t) => t.status === 'done').length, D.ui.kb]), st0); await p.keyboard.press('Escape'); await p.clock.runFor(200);
  // clear the backlog
  await go(() => D.go('today')); await p.locator('#scr-backlog').click(); await p.clock.runFor(300); const bl = () => ev(p, () => { const e = document.querySelector('.dlg'); return e ? e.textContent.replace(/\s+/g, ' ').slice(0, 260) : ''; });
  const b0 = await bl(), od0 = await ev(p, () => D.store.tasks.filter((t) => D.overdue(t)).length); await p.keyboard.press('d'); await p.clock.runFor(500); await p.keyboard.press('t'); await p.clock.runFor(500); await p.keyboard.press('w'); await p.clock.runFor(300); await p.keyboard.type('Sam'); await p.keyboard.press('Enter'); await p.clock.runFor(500);
  const od1 = await ev(p, () => D.store.tasks.filter((t) => D.overdue(t)).length); ok('Clear the backlog: D, T and W each settle one', !!b0 && od0 - od1 === 3, { b0, od0, od1, now: await bl() });
  await p.keyboard.press('z'); await p.clock.runFor(500); ok('Z takes the last one back', await ev(p, () => D.store.tasks.filter((t) => D.overdue(t)).length) === od1 + 1); await p.keyboard.press('Escape'); await p.clock.runFor(300);
  // matrix
  await ev(p, async () => { await T.ws({ matrix: { names: { q1: 'Now', q4: '' }, colors: { q1: '#AA0055' }, urgDays: 0 } }); }); await go(() => { D.savePrefs({ layout: 'matrix' }); D.prefs.sub.tasks = 'open'; D.go('tasks'); });
  const mx = await ev(p, () => ({ heads: [...document.querySelectorAll('.mx .mx-q')].map((q) => q.textContent.replace(/\s+/g, ' ').slice(0, 30)), urg: D.store.tasks.filter((t) => D.urgent(t)).every((t) => t.due <= D.TODAY), col: D.quadColor('q1') })); ok('matrix takes your names, colours and urgency', /^\W*Now/.test(mx.heads[0]) && mx.urg && mx.col === '#AA0055', mx);
  const mxb = await ev(p, async () => { const o = []; for (const u of ['', 'x', null, -3, 99, '5']) { await T.ws({ matrix: { urgDays: u } }); o.push(D.store.ws.matrix.urgDays); } await T.ws({}); return o; }); eq('damaged urgency days never break it', mxb, [2, 2, 0, 0, 14, 5]);
  // Insights cross filter
  await go(() => { D.savePrefs({ layout: 'list' }); D.ui.ins = { cat: [], pri: [], src: [], who: [], age: [], ttc: [], wk: [] }; D.go('insights'); }); const kp = () => ev(p, () => [...document.querySelectorAll('.kpis .kpi .v')].map((e) => e.textContent)); const k0 = await kp();
  await ev(p, () => { D.ui.ins.cat = ['Payments']; D.renderNow(); }); const k1 = await kp(); ok('Insights: a slice changes the numbers and shows a chip', JSON.stringify(k0) !== JSON.stringify(k1) && await p.locator('.insb .chip').count() === 1, { k0, k1 });
  await p.locator('#ins-clear').click(); await p.clock.runFor(250); eq('Insights: Clear puts them back', await kp(), k0);
  ok('no page errors (screens)', errs.length === 0, errs.slice(0, 4)); await ctx.close();
}

if (run('names')) {
  const { ctx, p, errs } = await open(); 
  const r = await ev(p, async () => {
    await T.wipe(); await D.act.saveCats(D.store.catNames.map((n) => ({ name: n, about: '' })), ''); await T.tasks([{ id: 'a', cat: 'Payments' }]); await D.db.set('series/s', { key: 's', title: 'Pay the rent', active: true, cat: 'Payments', area: 'Work', cadence: 'custom', since: D.TODAY, rule: { unit: 'month', by: 'date', dates: [24], from: D.TODAY } }); await T.flush();
    await D.renameCat('Payments', 'Money', D.store.catNames.map((n) => ({ name: n, about: '' }))); await T.flush(); await D.runRoutines(); await T.flush();
    return { cats: D.store.catNames, a: D.store.taskById.a.cat, routine: D.store.tasks.find((t) => t.series === 's').cat };
  });
  ok('renaming a category renames it on tasks and on what a routine opens next', r.a === 'Money' && r.routine === 'Money' && r.cats.includes('Money') && !r.cats.includes('Payments'), r);
  ok('no page errors (names)', errs.length === 0, errs.slice(0, 4)); await ctx.close();
  // 14 categories on a phone
  const ph = await open({ vp: { width: 390, height: 844 } }); await ev(ph.p, async () => { await T.wipe(); const it = []; for (let i = 0; i < 14; i++) it.push({ name: 'Category number ' + (i + 1), about: '' }); await D.act.saveCats(it, ''); await T.tasks(it.map((c, i) => ({ cat: c.name, due: D.addDays(D.TODAY, -i) }))); D.go('today'); D.renderNow(); }); await ph.p.clock.runFor(300);
  for (const s of ["D.go('today')", "D.prefs.sub.tasks='open';D.go('tasks')", "D.go('insights')", "D.openSetting('cats')"]) { await ev(ph.p, s); await ph.p.clock.runFor(300); const o = await ev(ph.p, () => [document.documentElement.scrollWidth, innerWidth, document.querySelector('#pane').scrollWidth, document.querySelector('#pane').clientWidth]); ok('14 categories at 390 px: ' + s, o[0] <= o[1] && o[2] <= o[3] + 1, o); }
  ok('no page errors (phone)', ph.errs.length === 0, ph.errs.slice(0, 4)); await ph.ctx.close();
  // preferences from 2.1
  const mg = await open({ prefs: { theme: 'dark', contrast: 'balanced', width: 'regular', accent: '#0F766E', density: 'compact', slc: { cat: 'dd', pos: 'top', due: 'off', pri: 'tiles' }, todayB: { matrix: false, focus: true }, sub: { setup: 'type', tasks: 'waiting' }, urgDays: 5 } });
  const q = await ev(mg.p, () => ({ contrast: D.prefs.contrast, width: D.prefs.width, accent: D.prefs.accent, density: D.prefs.density, cat: D.prefs.slc.cat, due: D.prefs.slc.due, off: D.prefs.todayL.off, urg: D.store.ws.matrix.urgDays, setup: D.prefs.sub.setup, sub: D.prefs.sub.tasks }));
  eq('settings from 2.1: better defaults arrive, choices survive', q, { contrast: 'strong', width: 'auto', accent: '#0F766E', density: 'compact', cat: 'tiles', due: 'off', off: ['matrix'], urg: 5, setup: 'index', sub: 'waiting' });
  const again = await ev(mg.p, () => { D.savePrefs({ contrast: 'balanced' }); return JSON.parse(localStorage.getItem('cairn.prefs')).v; }); await mg.p.reload(); await mg.p.clock.runFor(600); ok('a choice made after the move is not moved again', again === 22 && await ev(mg.p, () => D.prefs.contrast) === 'balanced'); await mg.ctx.close();
}
await b.close();
console.log(`\n${pass} passed, ${fail} failed`); if (fails.length) console.log(fails.map((f) => 'FAIL ' + f).join('\n'));
