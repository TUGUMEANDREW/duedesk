/* The merge rules, without a browser: node t31-merge.mjs
   Each check is one promise from the top of app/js/05-merge.js. LIVE=<update file> adds a pass over real data that never prints it. */
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const require = createRequire(import.meta.url), here = path.dirname(fileURLToPath(import.meta.url));
const M = require(path.join(here, '../app/js/05-merge.js'));
let pass = 0; const bad = [];
const ok = (name, cond, extra) => { if (cond) pass++; else { bad.push(name); console.log('FAIL ' + name + (extra !== undefined ? '  ' + JSON.stringify(extra).slice(0, 400) : '')); } };
const cp = (x) => JSON.parse(JSON.stringify(x));
const T0 = '2027-01-04T07:30:00+03:00', T1 = '2027-01-04T10:00:00+03:00', T2 = '2027-01-05T07:30:00+03:00', T3 = '2027-01-05T12:00:00+03:00';
const task = (o) => Object.assign({ title: 'Send the signed agreement to Dana', source: 'email', status: 'open', kind: 'action', area: 'Work', cat: 'Admin', priority: 'High', opens: '', due: '2027-01-08', key: 'agreement-dana', who: 'Dana', next: '', log: [{ d: '2027-01-04', t: 'Created from Dana\'s email.', by: 'claude' }], mail: ['2027-01-04_work#1'], subs: [], closed: '', closed_by: '', snooze: '', hint: '', pin: false, opened: '2027-01-04', me_at: '', claude_at: T0 }, o);
/* what the page does when the owner changes something */
const owner = (doc, patch, at) => Object.assign({}, doc, patch, { me_at: at, mine: M.mark(doc, Object.keys(patch), at) });
const run = (base, inc, opt) => { const p = M.plan(base, inc, Object.assign({ kind: 'update', now: T3, exported: T2 }, opt)); return Object.assign(p, { out: M.apply(cp(base), p.writes) }); };

/* 1. the owner's word stays */
{
  const first = { tasks: { T1: task(), T2: task({ title: 'Call the bank about the statement', key: 'bank-call', mail: [], due: '2027-01-06' }) } };
  let b = run({}, first).out; ok('first import adds both tasks', Object.keys(b.tasks).length === 2);
  b.tasks.T1 = owner(b.tasks.T1, { status: 'done', closed: '2027-01-04', closed_by: 'me', snooze: '', hint: '' }, T1);
  b.tasks.T2 = owner(b.tasks.T2, { due: '2027-01-20', log: b.tasks.T2.log.concat([{ d: T1, t: 'They want the stamped copy', by: 'me' }]) }, T1);
  const again = run(b, first), t1 = again.out.tasks.T1, t2 = again.out.tasks.T2;
  ok('import twice: a ticked task stays ticked', t1.status === 'done' && t1.closed_by === 'me' && t1.closed === '2027-01-04', t1);
  ok('import twice: the note stays', t2.log.some((l) => l.t === 'They want the stamped copy'));
  ok('import twice: the changed due date stays', t2.due === '2027-01-20');
  ok('import twice: nothing is written', again.writes.length === 0, again.writes);
  const newer = cp(first); newer.tasks.T1.claude_at = T2; newer.tasks.T1.log.push({ d: T2, t: 'Dana wrote again.', by: 'claude' }); newer.tasks.T2.claude_at = T2; newer.tasks.T2.next = 'Wait for the bank'; newer.tasks.T2.due = '2027-01-07'; newer.tasks.T2.who = 'Grace';
  const n = run(b, newer);
  ok('newer update: a ticked task still stays ticked', n.out.tasks.T1.status === 'done');
  ok('newer update: Claude\'s new line is added to the history', n.out.tasks.T1.log.length === 2);
  ok('newer update: fields the owner left alone are updated', n.out.tasks.T2.next === 'Wait for the bank' && n.out.tasks.T2.who === 'Grace');
  ok('newer update: the field the owner set is not', n.out.tasks.T2.due === '2027-01-20');
  ok('newer update: the report says what was kept', n.stats.kept.includes('tasks/T2.due') && n.stats.kept.includes('tasks/T1.status'), n.stats.kept);
  ok('verify: finds nothing lost', M.verify(b, n.out).length === 0, M.verify(b, n.out));
  const broken = cp(n.out); broken.tasks.T1.status = 'open'; broken.tasks.T2.log = []; broken.tasks.T2.due = '2027-01-07';
  ok('verify: finds a reopened task, a lost note and a changed date', M.verify(b, broken).length === 3, M.verify(b, broken));
}
/* 1b. the same mail read again, in other words */
{
  const row = (n, o) => Object.assign({ id: '2027-01-04_work#' + n, thread: 'th' + n, from: 'Dana', subject: 'S' + n }, o), day = (rows) => ({ '2027-01-04_work': { box: 'work', date: '2027-01-04', rows } });
  const from = (n, o) => task(Object.assign({ key: 'k' + n, due: '', mail: ['2027-01-04_work#' + n] }, o)), n = (x) => Object.keys(x.tasks).length;
  const base = { tasks: { T1: from(1, { title: 'Send the signed supply agreement to Omar' }), T2: owner(from(2, { title: 'Renew the office insurance' }), { status: 'done', closed: '2027-01-04', closed_by: 'me' }, T1), T3: from(3, { title: 'Book a room' }) }, mail: day([row(1, { task: 'T1' }), row(2, { task: 'T2' }), row(3, { task: 'T3' })]) };
  const inc = (o) => ({ tasks: o, mail: day([row(1), row(2), row(3)]) });
  const a = run(base, inc({ 'new-1': from(1, { title: 'Sign and return the supply agreement to Omar Reyes', key: 'other' }) })); ok('the same mail in other words is the same task', n(a.out) === 3 && a.stats.joined.length === 1 && !a.stats.maybe.length, a.stats);
  const b = run(base, inc({ 'new-1': from(2, { title: 'Pay the insurance premium', key: 'other' }) })); ok('a ticked task does not come back from its own mail, whatever the words', n(b.out) === 3 && b.out.tasks.T2.status === 'done', b.stats);
  const c = run(base, inc({ 'new-1': from(3, { title: 'Order lunch for twelve', key: 'other' }) })); ok('other work from the same mail is kept and said out loud', n(c.out) === 4 && c.stats.maybe.length === 1 && c.stats.maybe[0].like === 'T3', c.stats);
  const d = run(base, inc({ 'new-1': from(3, { title: 'Order lunch for twelve', key: 'other', not_same: ['T3'] }) })); ok('told that it is other work, it asks no more and writes no such field', n(d.out) === 4 && !d.stats.maybe.length && !JSON.stringify(d.writes).includes('not_same'), d.stats);
  const e = run(base, inc({ 'new-1': from(1, { title: 'Send the signed supply agreement to Omar', not_same: ['T1'] }) })); ok('not_same wins over equal words', n(e.out) === 4, e.stats);
  const f = run(base, inc({ T3: { next: 'Ask reception' }, 'new-1': from(3, { title: 'Order lunch for twelve', key: 'other' }) })); ok('a new task beside one the file knows by its id is meant', n(f.out) === 4 && f.out.tasks.T3.next === 'Ask reception', f.stats);
  const two = run(base, inc({ 'new-1': from(1, { title: 'Sign page nine', key: 'x' }), 'new-2': from(1, { title: 'Send the bank details', key: 'y' }) })); ok('two from one mail that has one task: both are asked about', two.stats.maybe.length === 2, two.stats.maybe);
}

/* 2. the owner on two copies: the newest change wins */
{
  const base = { tasks: { T1: owner(task(), { priority: 'Low' }, T1) } }, other = { tasks: { T1: owner(task(), { priority: 'Critical' }, T3) } };
  ok('two copies: the later change by the owner wins', run(base, other).out.tasks.T1.priority === 'Critical');
  ok('two copies: the earlier one does not', run(other, base).out.tasks.T1.priority === 'Critical');
  const re = { tasks: { T1: owner(owner(task(), { status: 'done', closed: '2027-01-04', closed_by: 'me' }, T1), { status: 'open', closed: '', closed_by: '' }, T3) } }, dn = { tasks: { T1: owner(task(), { status: 'done', closed: '2027-01-04', closed_by: 'me' }, T1) } };
  ok('two copies: a later reopen by the owner is followed', run(dn, re).out.tasks.T1.status === 'open' && run(dn, re).out.tasks.T1.closed_by === '');
  const proof = { tasks: { T1: task({ status: 'done', closed: '2027-01-05', closed_by: 'mail', claude_at: T3 }) } };
  ok('a task the owner reopened is not closed again by Claude', run(re, proof).out.tasks.T1.status === 'open');
  ok('an open task is closed when mail proves it', run({ tasks: { T1: task() } }, proof).out.tasks.T1.status === 'done');
  const cleared = { tasks: { T1: owner(task(), { due: '' }, T3) } }; ok('a due date the owner cleared elsewhere is cleared here', run({ tasks: { T1: task() } }, cleared).out.tasks.T1.due === '');
  ok('a due date the owner cleared stays cleared', run(cleared, { tasks: { T1: task({ claude_at: T3 }) } }).out.tasks.T1.due === '');
}
/* 3. documents from 3.0: one stamp for the whole document */
{
  const old = { tasks: { T1: task({ status: 'done', closed: '2027-01-04', closed_by: 'me', due: '2027-01-15', me_at: T1 }) } };
  const r = run(old, { tasks: { T1: task({ claude_at: T2, due: '2027-01-08' }) } });
  ok('3.0 data: ticked stays ticked', r.out.tasks.T1.status === 'done'); ok('3.0 data: the moved date stays', r.out.tasks.T1.due === '2027-01-15');
  const seen = run({ tasks: { T1: task({ me_at: T1, due: '2027-01-15' }) } }, { tasks: { T1: task({ me_at: T1, claude_at: T2, due: '2027-01-18' }) } });
  ok('3.0 data: Claude may update what it has already seen', seen.out.tasks.T1.due === '2027-01-18');
  const re = run({ tasks: { T1: task({ me_at: T1, status: 'open' }) } }, { tasks: { T1: task({ status: 'done', closed: '2027-01-04', closed_by: 'claude', claude_at: T0 }) } });
  ok('3.0 data: a reopened task is not closed by an older file', re.out.tasks.T1.status === 'open');
  const m = M.mark({ me_at: T1 }, ['due'], T3); ok('3.0 data: the old stamp is carried under *', m['*'] === T1 && m.due === T3);
  const mixed = { tasks: { T1: Object.assign(task({ due: '2027-01-15' }), { me_at: T3, mine: { '*': T1, priority: T3 }, priority: 'Low' }) } };
  ok('3.0 data then 3.1 change: the older change is protected too', run(mixed, { tasks: { T1: task({ claude_at: T2 }) } }).out.tasks.T1.due === '2027-01-15');
}
/* 4. nothing erased, nothing older */
{
  const base = { tasks: { T1: task({ next: 'Ask Sam', claude_at: T2 }) } };
  ok('an empty field does not erase a filled one', run(base, { tasks: { T1: task({ claude_at: T3, next: '' }) } }).out.tasks.T1.next === 'Ask Sam');
  ok('null clears on purpose', run(base, { tasks: { T1: { next: null, claude_at: T3 } } }, { kind: 'run' }).out.tasks.T1.next === '');
  ok('an older file does not undo newer work', run(base, { tasks: { T1: task({ claude_at: T0, next: 'Old step', priority: 'Low' }) } }).out.tasks.T1.priority === 'High');
  ok('fields the file does not know stay', run({ tasks: { T1: task({ link: 'https://example.com' }) } }, { tasks: { T1: { status: 'open', claude_at: T3 } } }).out.tasks.T1.link === 'https://example.com');
  ok('pin, snooze, matrix box and first due date are the owner\'s', (() => { const b = { tasks: { T1: task({ pin: true, quad: 'q1', snooze: '2027-01-09', due0: '2027-01-02', claude_at: T0 }) } }; const t = run(b, { tasks: { T1: task({ pin: false, quad: 'q4', snooze: '2027-02-01', due0: '2027-01-30', claude_at: T3 }) } }).out.tasks.T1; return t.pin === true && t.quad === 'q1' && t.snooze === '2027-01-09' && t.due0 === '2027-01-02'; })());
  ok('tasks that are not in the file stay', Object.keys(run({ tasks: { T1: task(), M5: task({ title: 'Mine', source: 'mine' }) } }, { tasks: { T1: task() } }).out.tasks).length === 2);
}
/* 5. notes and steps */
{
  const log = []; for (let i = 1; i <= 80; i++) log.push({ d: '2027-01-0' + ((i % 9) + 1), t: 'auto ' + i, by: 'claude' }); for (let i = 1; i <= 90; i++) log.push({ d: '2027-01-04', t: 'my note ' + i, by: 'me' });
  const cut = M.trimLog(log); ok('90 notes by the owner are all kept', cut.filter((l) => l.by === 'me').length === 90); ok('automatic lines are capped at 60, oldest first out', cut.filter((l) => l.by === 'claude').length === 60 && !cut.some((l) => l.t === 'auto 1') && cut.some((l) => l.t === 'auto 80'));
  const j = M.joinLog([{ d: '2027-01-05', t: 'B', by: 'me' }], [{ d: '2027-01-04', t: 'A', by: 'claude' }, { d: '2027-01-05', t: 'B', by: 'me' }]); ok('histories are joined in order, once each', j.map((l) => l.t).join('') === 'AB');
  const b = { tasks: { T1: task({ subs: [{ t: 'Print it', d: true }, { t: 'Sign it', d: false }] }) } };
  const s = run(b, { tasks: { T1: task({ claude_at: T3, subs: [{ t: 'Print it', d: false }, { t: 'Scan it', d: false }] }) } }).out.tasks.T1.subs; ok('steps are joined and a tick stays', s.length === 3 && s[0].d === true, s);
  const own = { tasks: { T1: owner(task({ subs: [{ t: 'Print it', d: true }, { t: 'Sign it', d: false }] }), { subs: [{ t: 'Print it', d: true }] }, T1) } };
  ok('a step the owner removed does not come back', run(own, { tasks: { T1: task({ claude_at: T3, subs: [{ t: 'Print it', d: false }, { t: 'Sign it', d: false }] }) } }).out.tasks.T1.subs.length === 1);
}
/* 6. deleted stays deleted */
{
  const del = M.bury(null, ['tasks/M9', 'events/E1', 'series/weekly-report', 'alerts/A3'], T1), base = { tasks: {}, meta: { deleted: del } };
  const r = run(base, { tasks: { M9: task({ source: 'mine' }), 'R-weekly-report-2027-W02': task({ title: 'Weekly report', source: 'routine', series: 'weekly-report', key: 'weekly-report-2027-W02', opens: '2027-01-11', opened: '2027-01-11', mail: [] }) }, events: { E1: { title: 'Lunch', date: '2027-01-06' } }, series: { 'weekly-report': { title: 'Weekly report', key: 'weekly-report' } }, alerts: { A3: { title: 'Sign-in', date: '2027-01-04' } } });
  ok('a deleted task, event, routine and alert do not come back', r.writes.length === 0 && r.stats.deleted.length === 5, [r.writes, r.stats.deleted]);
  ok('undo takes the mark away', !M.isGone(M.unbury(del, ['tasks/M9']), 'tasks/M9'));
  const dropped = { tasks: { T1: task({ status: 'dropped', closed: '2027-01-04', closed_by: 'me' }) }, mail: { '2027-01-04_work': { box: 'work', date: '2027-01-04', rows: [{ id: '2027-01-04_work#1', subject: 'Agreement', from: 'Dana', action: 'Sign', task: 'T1' }] } } };
  const again = run(dropped, { tasks: { 'new-1': task({ title: 'Sign and return the contract', key: '', opened: '2027-01-05', claude_at: T2 }) } }); ok('a removed task is not made again from the same mail', Object.keys(again.out.tasks).length === 1 && again.out.tasks.T1.status === 'dropped', again.stats);
  const gone = run({ tasks: {}, meta: { deleted: del }, mail: {} }, { mail: { d: { box: 'work', date: '2027-01-04', rows: [{ id: 'r1', subject: 'x', from: 'y', task: 'M9' }] } } }); ok('a mail row does not point at a deleted task', gone.out.mail.d.rows[0].task === '');
}
/* 7. one piece of work, one task */
{
  const base = { tasks: { T7: task() } };
  const twin = run(base, { tasks: { 'new-1': task({ claude_at: T2, title: 'Send the signed agreement back to Dana', next: 'Scan page 9' }) } }); ok('same key under a new id is the same task', Object.keys(twin.out.tasks).length === 1 && twin.out.tasks.T7.next === 'Scan page 9', twin.stats);
  const nokey = run(base, { tasks: { 'new-1': task({ key: '', title: 'Send signed agreement to Dana' }) } }); ok('same mail and nearly the same title is the same task', Object.keys(nokey.out.tasks).length === 1);
  const two = run(base, { tasks: { 'new-1': task({ key: 'invoice', title: 'Pay invoice 118' }) } }); ok('another task from the same mail is a new task', Object.keys(two.out.tasks).length === 2);
  ok('a new task gets the next free number', !!two.out.tasks.T8);
  const reuse = run({ tasks: { T7: task() } }, { tasks: { T7: task({ key: 'vat', title: 'File the VAT return', mail: ['2027-01-05_work#4'], opened: '2027-01-05' }) } }); ok('a number used for something else does not overwrite the task', reuse.out.tasks.T7.key === 'agreement-dana' && reuse.out.tasks.T8 && reuse.out.tasks.T8.key === 'vat', reuse.stats);
  const file = { tasks: { 'new-1': task({ key: 'a', title: 'First thing', mail: [] }), 'new-2': task({ key: 'b', title: 'Second thing entirely', mail: [], due: '' }) }, mail: { '2027-01-05_work': { box: 'work', date: '2027-01-05', rows: [{ id: '2027-01-05_work#1', from: 'A', subject: 'S', action: 'Do', task: 'new-2' }] } } };
  const once = run({}, file), twice = run(once.out, file); ok('new-1 and new-2 become T1 and T2, and mail points at them', once.out.tasks.T1.key === 'a' && once.out.mail['2027-01-05_work'].rows[0].task === 'T2', once.out); ok('the same file again changes nothing', twice.writes.length === 0, twice.writes);
  const closed = { tasks: { T7: task({ status: 'done', closed: '2027-01-04', closed_by: 'me' }) } };
  ok('a new message after closing opens a new task', Object.keys(run(closed, { tasks: { 'new-1': task({ opened: '2027-01-06', mail: ['2027-01-06_work#2'], claude_at: T3 }) } }).out.tasks).length === 2);
  ok('the old message does not', Object.keys(run(closed, { tasks: { 'new-1': task({ opened: '2027-01-06', claude_at: T3 }) } }).out.tasks).length === 1);
  const mine = { tasks: { M1: owner(task({ source: 'mine', title: 'Agreement', key: 'm-agreement', opened: '2027-01-04' }), { title: 'Agreement' }, T1) }, mail: { d: { box: 'work', date: '2027-01-04', rows: [{ id: '2027-01-04_work#1', from: 'Dana', subject: 'Agreement', action: 'Sign and return', task: 'M1' }] } } };
  const cl = run(mine, { tasks: { 'new-1': task({ title: 'Sign and return the contract', key: 'contract', claude_at: T2 }) } }); ok('a task the owner made from a mail is not doubled by Claude', Object.keys(cl.out.tasks).length === 1 && cl.out.tasks.M1.title === 'Agreement', cl.stats);
  ok('two tasks the owner typed stay two', Object.keys(run({ tasks: { M1: task({ source: 'mine', mail: [] }) } }, { tasks: { M2: task({ source: 'mine', mail: [] }) } }).out.tasks).length === 2);
}
/* 8. routines */
{
  const live = { tasks: { 'S-pops-2026-W45': task({ title: 'POPs request', source: 'routine', series: 'pops', key: 'pops-request', period: '2-8 Nov 2026', due: '2026-11-11', mail: [] }) }, series: { pops: { title: 'POPs request', key: 'pops-request', cadence: 'weekly', active: true } } }, r = { id: 'pops', key: 'pops-request' };
  const t = Object.assign({ id: 'S-pops-2026-W45' }, live.tasks['S-pops-2026-W45']);
  ok('a live label is recognised as the same period', M.isPeriod(t, r, { key: '2026-W45', label: 'Week of 2 Nov', due: '2026-11-11' })); ok('the next week is not', !M.isPeriod(t, r, { key: '2026-W46', label: 'Week of 9 Nov', due: '2026-11-18' }));
  ok('a moved due date does not hide the next week', !M.isPeriod(Object.assign({}, t, { due: '2026-11-18', due0: '2026-11-11' }), r, { key: '2026-W46', label: 'x', due: '2026-11-18' }));
  ok('a task without a period in its id is matched by its first due date', M.isPeriod({ id: 'x', series: 'pops-request', key: '', due: '2026-12-01', due0: '2026-11-11' }, r, { key: '2026-W45', label: 'Week of 2 Nov', due: '2026-11-11' }));
  const both = run(live, { tasks: { 'R-pops-request-2026-W45': task({ title: 'POPs request', source: 'routine', series: 'pops-request', key: 'pops-request-2026-W45', period: 'Week of 2 Nov', due: '2026-11-11', mail: [] }) } }); ok('the same period under the other id is one task', Object.keys(both.out.tasks).length === 1, both.stats);
  const ret = { tasks: { 'R-annual-2026-12-31': task({ title: 'Annual return', source: 'return', series: '', key: 'annual', due: '2027-03-31', mail: [] }) } }; ok('a return keeps its own period', Object.keys(run(ret, { tasks: { 'R-annual-2027-12-31': task({ title: 'Annual return', source: 'return', series: '', key: 'annual', due: '2028-03-31', mail: [] }) } }).out.tasks).length === 2);
  const p = run({ series: { pops: owner({ title: 'POPs', key: 'pops-request', active: true }, { active: false }, T1) } }, { series: { pops: { title: 'POPs', key: 'pops-request', active: true, note: 'x' } } }); ok('a paused routine stays paused', p.out.series.pops.active === false && p.out.series.pops.note === 'x');
}
/* 9. mail, alerts, events */
{
  const day = (rows, o) => ({ '2027-01-05_work': Object.assign({ box: 'work', date: '2027-01-05', read_to: T2, counts: { people: rows.length, auto: 0 }, rows }, o) }), row = (o) => Object.assign({ id: '2027-01-05_work#1', from: 'Dana', subject: 'Agreement', time: '06:52', action: 'Sign', task: 'T1', n: 1 }, o);
  const b = { mail: day([row(), row({ id: '2027-01-05_work#2', from: 'Sam', subject: 'Quote', time: '07:01', task: '' })]) };
  const r = run(b, { mail: day([row({ task: '', n: 2, summary: 'Asks again' })], { read_to: T3 }) }).out.mail['2027-01-05_work']; ok('mail: a row that is not in the file stays', r.rows.length === 2); ok('mail: the link to the task stays', r.rows[0].task === 'T1' && r.rows[0].n === 2 && r.rows[0].summary === 'Asks again'); ok('mail: read_to moves forward', r.read_to === T3);
  const c = run(b, { tasks: { 'new-1': task({ title: 'Answer the auditor', key: 'aud', mail: ['2027-01-05_work#1'] }) }, mail: day([row({ from: 'Auditor', subject: 'Question on page 4', task: 'new-1', time: '09:00' })]) }); ok('mail: a reused row number does not overwrite the old row', c.out.mail['2027-01-05_work'].rows.length === 3 && c.out.mail['2027-01-05_work'].rows[0].from === 'Dana', c.out.mail); ok('mail: the task follows the row to its new number', c.out.tasks.T1.mail[0] === '2027-01-05_work#1-2', c.out.tasks);
  const done = { mail: day([Object.assign(row({ action: '' }), { mine: { action: T1 } })]) }; ok('mail: an action the owner cleared stays cleared', run(done, { mail: day([row()], { read_to: T3 }) }).out.mail['2027-01-05_work'].rows[0].action === '');
  const al = { alerts: { A1: owner({ title: 'New sign-in', date: '2027-01-04', status: 'open' }, { status: 'resolved', resolved_at: T1 }, T1) } }, ar = run(al, { alerts: { A1: { title: 'New sign-in', date: '2027-01-04', status: 'open', advice: 'Check it', claude_at: T3 } } }).out.alerts.A1; ok('a resolved alert stays resolved', ar.status === 'resolved' && ar.advice === 'Check it');
  ok('the same alert under another id is one alert', Object.keys(run(al, { alerts: { 'new-1': { title: 'New sign-in', date: '2027-01-04', status: 'open' } } }).out.alerts).length === 1);
  const ev = { events: { G1: owner({ title: 'Review', date: '2027-01-09', start: '2027-01-09T10:00:00+03:00', end: '', gids: ['a@g'] }, { note: 'Bring the file' }, T1) } }, er = run(ev, { events: { G2: { title: 'Quarterly review', date: '2027-01-10', start: '2027-01-10T10:00:00+03:00', gids: ['a@g', 'b@g'], note: '', claude_at: T3 } } }).out.events; ok('one calendar entry is one event, and the note stays', Object.keys(er).length === 1 && er.G1.note === 'Bring the file' && er.G1.date === '2027-01-10' && er.G1.gids.length === 2, er);
}
/* 10. settings, rules, categories, messages */
{
  const base = { config: { workspace: { name: 'My desk', setupDone: true }, rules: { items: [{ text: 'Bank mail is High', paused: true }] }, categories: { items: [{ name: 'Admin' }] }, app: { trigger_id: 'trig_mine', version: '3.1' } }, meta: { deleted: Object.assign(M.bury(null, ['cats/study'], T1), { alias: { 'cat/Reports': 'Reporting' } }) }, inbox: { I1: { text: 'Is the VAT paid?', status: 'new', reply: '' } } };
  const r = run(base, { config: { workspace: { name: 'Other' }, procedure: { text: 'x' }, rules: { items: [{ text: 'bank mail is high.' }, { text: 'Newsletters are Low' }] }, categories: { items: [{ name: 'Admin' }, { name: 'Study' }, { name: 'Reports' }, { name: 'Projects' }] }, app: { trigger_id: 'trig_other', mailboxes: [{ id: 'work' }] } }, tasks: { T1: task({ cat: 'Reports' }) }, inbox: { I1: { text: 'changed', status: 'done', reply: 'Yes, on 3 January.', replied_at: T2 }, I9: { text: 'not mine' } } });
  ok('the workspace is never taken from an update', r.out.config.workspace.name === 'My desk'); ok('a procedure never comes in with a file', !r.out.config.procedure);
  ok('rules are joined, and a paused one stays paused', r.out.config.rules.items.length === 2 && r.out.config.rules.items[0].paused === true); ok('categories are joined; a removed or renamed one does not come back', r.out.config.categories.items.map((x) => x.name).join() === 'Admin,Projects', r.out.config.categories);
  ok('a renamed category is followed', r.out.tasks.T1.cat === 'Reporting'); ok('the refresh task id is never taken from a file', r.out.config.app.trigger_id === 'trig_mine' && r.out.config.app.mailboxes.length === 1);
  ok('Claude\'s answer reaches the message, the words stay', r.out.inbox.I1.reply === 'Yes, on 3 January.' && r.out.inbox.I1.text === 'Is the VAT paid?' && !r.out.inbox.I9);
  const bk = run({ config: { workspace: { name: 'DueDesk', setupDone: false } } }, { config: { workspace: { name: 'My desk', setupDone: true } } }, { kind: 'backup' }); ok('a backup brings the workspace into a fresh copy', bk.out.config.workspace.name === 'My desk');
  const rv = run({ meta: { review: { at: T2, skipped: ['x'] } } }, { meta: { review: { at: T3, headline: 'New' } } }).out.meta.review; ok('the last review is replaced whole', rv.headline === 'New' && !rv.skipped);
}
/* 11. old mail on a device */
{
  const d = { tasks: { T1: task({ mail: ['old#1'] }) }, mail: { a: { date: '2026-11-01', rows: [{ id: 'old#1' }] }, b: { date: '2026-11-01', rows: [{ id: 'old#2' }] }, c: { date: '2027-01-02', rows: [] } }, news: { '2026-12-01': { rows: [] }, '2027-01-04': { rows: [] } } };
  ok('old mail goes, mail of an open task stays', M.stale(d, '2027-01-05').sort().join() === 'mail/b,news/2026-12-01', M.stale(d, '2027-01-05'));
}
/* 12. real data, when it is given: import, use, import again */
if (process.env.LIVE) {
  const f = JSON.parse(readFileSync(process.env.LIVE, 'utf8')), live = f.data, one = run({}, live, { exported: f.exported }), n = (o, c) => Object.keys(o[c] || {}).length;
  ok('live: every task arrives', n(one.out, 'tasks') === n(live, 'tasks'), [n(one.out, 'tasks'), n(live, 'tasks'), one.stats.joined]); ok('live: every event, alert, routine and mail day arrives', ['events', 'alerts', 'series', 'mail'].every((c) => n(one.out, c) === n(live, c)));
  const t0 = Date.now(), two = run(one.out, live, { exported: f.exported }); ok('live: the same file again changes nothing', two.writes.length === 0, two.writes.map((w) => [w.path, Object.keys(w.data)]).slice(0, 5)); console.log('second pass took ' + (Date.now() - t0) + ' ms');
  const used = cp(one.out), open = Object.keys(used.tasks).filter((k) => used.tasks[k].status === 'open'), at = '2026-12-29T09:00:00+03:00';
  open.forEach((k, i) => { used.tasks[k] = i % 4 === 0 ? owner(used.tasks[k], { status: 'done', closed: '2026-12-29', closed_by: 'me' }, at) : i % 4 === 1 ? owner(used.tasks[k], { due: '2027-02-02', priority: 'Low' }, at) : i % 4 === 2 ? owner(used.tasks[k], { log: used.tasks[k].log.concat([{ d: at, t: 'mine ' + i, by: 'me' }]) }, at) : used.tasks[k]; });
  const next = cp(live); for (const k of Object.keys(next.tasks)) { next.tasks[k].claude_at = '2026-12-30T07:30:00+03:00'; next.tasks[k].next = 'Next ' + k; }
  const three = run(used, next, { exported: '2026-12-30T07:30:00+03:00' }); ok('live: after a day of use and a new file nothing of the owner\'s is lost', M.verify(used, three.out).length === 0, M.verify(used, three.out).slice(0, 4)); ok('live: no task was doubled', n(three.out, 'tasks') === n(live, 'tasks')); ok('live: Claude\'s updates did arrive', Object.keys(three.out.tasks).filter((k) => three.out.tasks[k].next === 'Next ' + k).length > 200, Object.keys(three.out.tasks).filter((k) => three.out.tasks[k].next === 'Next ' + k).length);
  const raw = cp(live); for (const k of Object.keys(raw.tasks)) if (raw.tasks[k].source === 'routine') raw.tasks[k].key = (raw.series[raw.tasks[k].series] || {}).key || raw.tasks[k].series; const four = run(one.out, raw, { exported: f.exported }); ok('live: raw routine labels make no doubles', n(four.out, 'tasks') === n(live, 'tasks'));
}
console.log(pass + ' passed, ' + bad.length + ' failed'); process.exit(bad.length ? 1 : 0);
