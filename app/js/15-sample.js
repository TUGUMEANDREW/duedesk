/* DueDesk sample data: a made-up week, dated around today. Every name and figure here is fictional. */
(function () {
  'use strict';
  const D = window.D;
  D.sample = function () {
    const T = D.TODAY, d = (n) => D.addDays(T, n), iso = (n, hm) => d(n) + 'T' + hm + ':00', me = '';
    const tasks = {}, events = {}, mail = {}, alerts = {}, series = {};
    const task = (id, title, o) => { tasks['demo-' + id] = Object.assign({ title, source: 'email', area: 'Work', kind: 'action', status: 'open', priority: 'Normal', opens: '', due: '', deadline: '', period: '', series: '', key: 'demo-' + id, who: '', next: '', log: [], mail: [], opened: d(-3), closed: '', closed_by: '', snooze: '', hint: '', cat: 'Admin', quad: '', bin: '', event: '', me_at: me, claude_at: iso(0, '07:30') }, o); };
    const note = (n, t, by) => ({ d: iso(n, '09:10'), t, by: by || 'me' });
    /* overdue */
    task('t01', 'Send the October supplier reconciliation to Finance', { due: d(-2), priority: 'High', cat: 'Payments', who: 'Lena Fischer (Finance)', opened: d(-8), next: 'Attach the signed-off sheet', mail: ['demo-w3-01'], subs: [{ t: 'Match the last two invoices', d: true }, { t: 'Get the sheet signed off', d: true }, { t: 'Attach the bank file', d: false }, { t: 'Send to Finance', d: false }], log: [note(-3, 'Two invoices still unmatched, waiting on the bank file.')] });
    task('t02', 'Reply to Tom about the warehouse audit dates', { due: d(-1), kind: 'reply', cat: 'Projects', who: 'Tom Okafor', opened: d(-4), mail: ['demo-w2-02'] });
    /* today */
    task('t03', 'Submit the quarterly compliance return', { due: T, deadline: T, priority: 'Critical', cat: 'Reports', who: 'Regional office', opened: d(-6), next: 'Upload the PDF and keep the receipt', pin: true, link: 'https://example.com/returns-portal', subs: [{ t: 'Check the figures against the ledger', d: true }, { t: 'Export the PDF', d: false }, { t: 'Upload and save the receipt', d: false }], period: 'Q' + (Math.floor((Number(T.slice(5, 7)) - 1) / 3) + 1) + ' ' + T.slice(0, 4), log: [note(-1, 'Figures checked against the ledger. Ready to upload.')] });
    task('t04', 'Approve the March travel budget', { due: T, cat: 'Admin', who: 'Priya Shah', opened: d(-2), mail: ['demo-w1-01'], hint: 'Priya wrote that she already booked the flights. This may be done.' });
    task('t05', 'Pay the electricity bill', { due: T, area: 'Personal', cat: 'Payments', source: 'mine', opened: d(-5) });
    /* this week and later */
    task('t06', 'Weekly sales report', { due: d(1), source: 'routine', series: 'demo-weekly-report', cat: 'Reports', priority: 'High', who: 'Leadership team', period: 'Week of ' + D.shortD(D.addDays(D.weekStart(T), -7)), opened: D.weekStart(T) });
    task('t07', 'Draft the agenda for the vendor review', { due: d(2), cat: 'Projects', who: 'Sam Rivera', source: 'mine', opened: d(-1) });
    task('t08', 'Read chapter 6 before the tutorial', { due: d(2), area: 'School', cat: 'Study', source: 'mine', opened: d(-3) });
    task('t09', 'Renew the car insurance', { due: d(4), area: 'Personal', cat: 'Payments', source: 'mine', opened: d(-9), priority: 'High' });
    task('t10', 'Prepare slides for the team offsite', { due: d(6), cat: 'Projects', source: 'mine', opened: d(-2), next: 'Outline first, design later' });
    task('t11', 'Finish the data analysis assignment', { due: d(9), area: 'School', cat: 'Study', priority: 'High', opened: d(-7), who: 'Dr. Mensah', deadline: d(9) });
    task('t12', 'Book a dentist appointment', { area: 'Personal', cat: 'Admin', source: 'mine', opened: d(-12), priority: 'Low' });
    task('t13', 'Review the new expense policy', { due: d(12), cat: 'Admin', opened: d(-1), priority: 'Low', mail: ['demo-w1-03'] });
    task('t14', 'Complete the security awareness course', { due: d(15), cat: 'Learning', opened: d(-10), snooze: d(3) });
    /* waiting */
    task('t15', 'Signed contract from Harbor Freight', { kind: 'waiting', due: d(-1), cat: 'Projects', who: 'Sam Rivera', opened: d(-9), next: 'Chase on Friday if nothing arrives', log: [note(-4, 'Sam says legal is reviewing clause 7.')] });
    task('t16', 'Bank confirmation of the refund', { kind: 'waiting', due: d(3), cat: 'Payments', who: 'Lena Fischer (Finance)', opened: d(-5) });
    task('t17', 'Feedback on the project proposal', { kind: 'waiting', area: 'School', cat: 'Study', who: 'Dr. Mensah', opened: d(-6), due: d(5) });
    /* not open yet */
    task('t18', 'Monthly statement to Accounts', { source: 'routine', series: 'demo-monthly-statement', cat: 'Statements', opens: d(5), due: d(8), who: 'Lena Fischer (Finance)', opened: '' });
    task('t19', 'Register for next semester', { area: 'School', cat: 'Study', opens: d(10), due: d(20), opened: '' });
    /* done */
    const done = (id, title, n, o) => task(id, title, Object.assign({ status: 'done', closed: d(n), closed_by: 'me', due: d(n + (o && o.lateBy ? -o.lateBy : 1)), opened: d(n - 4) }, o));
    done('t20', 'Send meeting notes to the project group', 0, { cat: 'Projects' });
    done('t21', 'Confirm the catering order', 0, { cat: 'Admin', source: 'mine' });
    done('t22', 'Weekly sales report', -6, { source: 'routine', series: 'demo-weekly-report', cat: 'Reports', priority: 'High' });
    done('t23', 'Reset the shared drive password', -1, { cat: 'Security', priority: 'High', mail: ['demo-w2-03'] });
    done('t24', 'Submit the lab report', -2, { area: 'School', cat: 'Study' });
    done('t25', 'Reconcile the petty cash', -3, { cat: 'Payments', lateBy: 2 });
    done('t26', 'Update the onboarding checklist', -5, { cat: 'Admin', source: 'mine' });
    done('t27', 'Return the library books', -8, { area: 'Personal', source: 'mine' });
    done('t28', 'Answer the customer survey questions', -9, { cat: 'Reports' });

    /* the same thing on the last four Mondays, so the Suggested tab has something to show */
    for (let i = 1; i <= 5; i++) { const y = D.addDays(D.weekStart(T), -7 * i + ((1 - D.dow(D.weekStart(T)) + 7) % 7)); task('s0' + i, 'Send the stock count to the warehouse', { status: 'done', source: 'mine', closed: y, closed_by: 'me', due: y, opened: y, cat: 'Reports', who: 'Tom Okafor' }); }

    const ev = (id, title, n, st, en, o) => { events['demo-' + id] = Object.assign({ title, date: d(n), start: st ? iso(n, st) : d(n), end: en ? iso(n, en) : '', all_day: !st, kind: 'event', ecat: 'Work', area: 'Work', source: 'gcal', cal: 'Work calendar', where: '', link: '', gcal_link: '', who: '', rsvp: 'accepted', status: 'confirmed', priority: 'Normal', task: '', merged: false, series: '', note: '', quad: '', log: [], gids: [], me_at: '', claude_at: iso(0, '07:30') }, o); };
    ev('e01', 'Team stand-up', 0, '09:30', '09:45', { where: 'Room 2', who: 'Operations team' });
    ev('e02', 'Vendor review with Harbor Freight', 0, '14:00', '15:00', { link: 'https://example.com/meet/vendor-review', who: 'Sam Rivera, Tom Okafor', rsvp: 'needsAction' });
    ev('e03', 'Statistics tutorial', 1, '16:00', '17:30', { area: 'School', ecat: 'Study', cal: 'School timetable', where: 'Block C, room 14' });
    ev('e04', 'Budget planning workshop', 2, '10:00', '12:00', { where: 'Main boardroom', who: 'Priya Shah' });
    ev('e05', 'Webinar: forecasting with spreadsheets', 3, '18:00', '19:00', { ecat: 'Learn', area: 'Personal', cal: 'Personal', link: 'https://example.com/webinar/forecasting' });
    ev('e06', 'Data analysis assignment due', 9, '', '', { kind: 'deadline', area: 'School', ecat: 'Study', cal: 'School timetable', priority: 'High', task: 'demo-t11' });
    ev('e07', 'Team offsite', 6, '', '', { where: 'Lakeside centre' });
    ev('e08', 'Dinner with Maya', 4, '19:30', '21:30', { area: 'Personal', ecat: 'Personal', cal: 'Personal' });
    ev('e10', 'Briefing on the new expense policy', 8, '15:00', '15:30', { who: 'Nadia Brandt', where: 'Room 2' });
    ev('e09', 'One-to-one with Priya', -1, '11:00', '11:30', { who: 'Priya Shah' });

    const row = (id, time, from, subject, summary, o) => Object.assign({ id, time, from, subject, summary, kind: 'people', dir: 'in', area: 'Work', priority: 'Normal', action: '', task: '', files: '', info: '', n: 1 }, o);
    mail['demo-' + T + '-work'] = { box: 'work', date: T, read_to: iso(0, '07:30'), counts: {}, rows: [
      row('demo-w1-01', '07:12', 'Priya Shah', 'Travel budget for March', 'Asks you to approve the March travel budget today so bookings can go ahead.', { action: 'Approve the budget', task: 'demo-t04', priority: 'High' }),
      row('demo-w1-02', '06:55', 'Regional office', 'Reminder: quarterly return closes today', 'The portal closes at 17:00. Late returns are fined.', { action: 'Submit the return', task: 'demo-t03', priority: 'Critical', att: [{ name: 'Return-guidance.pdf', type: 'pdf', read: true, summary: 'Upload the return as one PDF by 17:00. A signed cover page is needed for the first time.', tasks: ['demo-t03'], events: [], people: [{ name: 'Ruth Adeyemi', role: 'Returns desk', org: 'Regional office' }] }] }),
      row('demo-w1-03', '06:40', 'People team', 'New expense policy from next month', 'Receipts over 50 need a manager sign-off. Policy attached.', { action: 'Read the policy', task: 'demo-t13', priority: 'Low', att: [{ name: 'Expense-policy-v3.pdf', type: 'pdf', read: true, summary: 'Receipts over 50 need a manager sign-off from next month. A briefing for managers is planned.', tasks: ['demo-t13'], events: ['demo-e10'], people: [{ name: 'Nadia Brandt', role: 'Head of People', org: '' }] }] }),
      row('demo-w1-04', '06:10', 'Build server', '14 nightly reports delivered', 'All scheduled reports ran without errors.', { kind: 'auto', n: 14 }),
      row('demo-w1-05', '05:48', 'Sam Rivera', 'Re: contract status', 'Legal is still reviewing clause 7. Expect it back by Friday.', { n: 3, dir: 'both', task: 'demo-t15' })] };
    mail['demo-' + d(-1) + '-work'] = { box: 'work', date: d(-1), read_to: iso(-1, '07:30'), counts: {}, rows: [
      row('demo-w2-01', '16:20', 'You', 'Meeting notes: project group', 'You sent the notes and the action list to the group.', { kind: 'mine', dir: 'out', task: 'demo-t20' }),
      row('demo-w2-02', '11:05', 'Tom Okafor', 'Warehouse audit: which week suits?', 'Offers the first or second week of next month and asks which you prefer.', { action: 'Reply with a week', task: 'demo-t02' }),
      row('demo-w2-03', '09:30', 'IT service desk', 'Shared drive password expires in 2 days', 'Reset the password before it locks the team out.', { action: 'Reset the password', task: 'demo-t23', priority: 'High' }),
      row('demo-w2-04', '08:15', 'Courier notices', '6 delivery updates', 'Routine tracking notices, nothing to do.', { kind: 'auto', n: 6 })] };
    mail['demo-' + d(-2) + '-work'] = { box: 'work', date: d(-2), read_to: iso(-2, '07:30'), counts: {}, rows: [
      row('demo-w3-01', '15:42', 'Lena Fischer (Finance)', 'October supplier reconciliation', 'Finance needs the signed-off reconciliation to close the month.', { action: 'Send the reconciliation', task: 'demo-t01', priority: 'High', att: [{ name: 'Unmatched-items.xlsx', type: 'xlsx', read: true, summary: 'Two supplier invoices do not match the ledger: 20391 and 20407.', tasks: ['demo-t01'], events: [], people: [] }] }),
      row('demo-w3-02', '10:02', 'Harbor Freight', 'Invoice 20418', 'Invoice for last month, payable in 30 days.', { att: [{ name: 'Invoice-20418.pdf', type: 'pdf', read: false, why: 'The file has a password. Ask the sender for it.', tasks: [], events: [], people: [] }] })] };
    mail['demo-' + T + '-personal'] = { box: 'personal', date: T, read_to: iso(0, '07:30'), counts: {}, rows: [
      row('demo-p1-01', '07:02', 'City Power', 'Your bill is ready', 'This month\'s bill is due today.', { area: 'Personal', action: 'Pay the bill', task: 'demo-t05' }),
      row('demo-p1-02', '06:30', 'Maya', 'Dinner on Friday?', 'Suggests 19:30 at the usual place.', { area: 'Personal', action: 'Confirm dinner' })] };
    mail['demo-' + d(-1) + '-school'] = { box: 'school', date: d(-1), read_to: iso(-1, '07:30'), counts: {}, rows: [
      row('demo-s1-01', '13:15', 'Dr. Mensah', 'Assignment 2 brief', 'The data analysis assignment is due in ten days. Dataset attached.', { area: 'School', action: 'Finish the assignment', task: 'demo-t11', files: 'Assignment-2.pdf, dataset.csv', priority: 'High', att: [{ name: 'Assignment-2.pdf', type: 'pdf', read: true, summary: 'Analyse the survey data in 1,500 words. Hand in through the student portal.', tasks: ['demo-t11'], events: ['demo-e06'], people: [{ name: 'Dr. Mensah', role: 'Lecturer', org: '' }] }, { name: 'dataset.csv', type: 'csv', read: true, summary: 'Survey answers, 412 rows and 9 columns.', tasks: [], events: [], people: [] }] })] };
    const news = { ['demo-' + T]: { date: T, rows: [{ time: '06:00', sender: 'The Operations Brief', title: 'Five ways teams cut reporting time', line: 'A short read on automating weekly reports.', topic: 'Operations', brief: '' }, { time: '05:30', sender: 'Spreadsheet Weekly', title: 'Lookup functions compared', line: 'When to use each lookup, with examples.', topic: 'Skills', brief: '' }] } };
    alerts['demo-a1'] = { title: 'Suspicious sign-in link claiming to be from the bank', type: 'phishing', severity: 'High', status: 'open', date: T, time: '06:48', advice: 'Do not click the link. The sender address does not belong to the bank. Report it to IT.', box: 'work', area: 'Work', cat: 'Security', task: '', due: '', me_at: '', claude_at: iso(0, '07:30'), resolved_at: '' };
    alerts['demo-a2'] = { title: 'A payment of 1,250.00 left the joint account', type: 'payment', severity: 'Normal', status: 'watching', date: d(-1), time: '18:20', advice: 'Matches the rent standing order. Check that the amount is right.', box: 'personal', area: 'Personal', cat: 'Payments', task: '', due: '', me_at: '', claude_at: iso(0, '07:30'), resolved_at: '' };
    alerts['demo-a3'] = { title: 'Course registration closes soon', type: 'deadline', severity: 'Normal', status: 'open', date: d(-2), time: '09:00', advice: 'Register before the deadline to keep your place.', box: 'school', area: 'School', cat: 'Study', task: 'demo-t19', due: d(20), me_at: '', claude_at: iso(0, '07:30'), resolved_at: '' };
    const ser = (id, title, o) => { series['demo-' + id] = Object.assign({ key: 'demo-' + id, title, active: true, suggested: false, last_done: '', cadence: 'weekly', open_dow: 1, due_dow: 3, open_day: 1, due_day: 5, covers: 'closed', weekend: 'prior', area: 'Work', cat: 'Reports', priority: 'Normal', who: '', note: '', match: '', since: d(1), me_at: '' }, o); };
    ser('weekly-report', 'Weekly sales report', { priority: 'High', who: 'Leadership team', last_done: d(-6) });
    ser('monthly-statement', 'Monthly statement to Accounts', { cadence: 'monthly', open_day: 1, due_day: 4, cat: 'Statements', who: 'Lena Fischer (Finance)' });
    ser('timesheet', 'Submit the timesheet', { open_dow: 5, due_dow: 5, covers: 'current', cat: 'Admin' });
    ser('backup-check', 'Check that the weekly backup ran', { active: false, suggested: true, open_dow: 1, due_dow: 1, covers: 'current', cat: 'Security', note: 'You did this on the last three Mondays.' });
    const wk = {}, ws0 = D.weekStart(T), nums = [[9, 7], [11, 12], [8, 9], [13, 10], [10, 11], [12, 13], [9, 10]];
    nums.forEach((x, i) => { wk[D.weekKey(D.addDays(ws0, -7 * (nums.length - i)))] = { opened: x[0], closed: x[1], on_time: x[1] - 1, returns_due: 0, returns_on_time: 0 }; });
    return { tasks, events, mail, news, alerts, series,
      config: { rules: { items: [{ date: d(-20), text: 'Anything from Finance about month-end is High priority.', demo: true }, { date: d(-12), text: 'Newsletters never become tasks.', demo: true }] }, holidays: { items: [{ date: (Number(T.slice(0, 4)) + (T.slice(5) > '01-01' ? 1 : 0)) + '-01-01', name: 'New Year\'s Day', tentative: false }], updated: T } },
      meta: { review: { at: iso(0, '07:30'), by: 'Sample data', headline: 'The quarterly return closes at 17:00 today. Two items are overdue: the supplier reconciliation and a reply to Tom. One contract is two days past its promised date.', recap: 'Read 3 mailboxes and 2 calendars. 5 threads need an answer.', read_to: {}, sources: {}, skipped: [], unreachable: [], demo: true } },
      stats: { weeks: { weeks: wk, demo: true } } };
  };
  D.clearDemo = async function () {
    const S = D.store, kill = [];
    for (const t of S.tasks) if (t.id.indexOf('demo-') === 0 || String(t.series).indexOf('demo-') === 0) kill.push('tasks/' + t.id);
    for (const e of S.events) if (e.id.indexOf('demo-') === 0) kill.push('events/' + e.id);
    for (const m of S.mailDocs) if (m.id.indexOf('demo-') === 0) kill.push('mail/' + m.id);
    for (const n of S.news) if (n.id.indexOf('demo-') === 0) kill.push('news/' + n.id);
    for (const a of S.alerts) if (a.id.indexOf('demo-') === 0) kill.push('alerts/' + a.id);
    for (const r of S.series) if (r.id.indexOf('demo-') === 0) kill.push('series/' + r.id);
    if (S.review && S.review.demo) kill.push('meta/review');
    if (S.stats && S.stats.demo) kill.push('stats/weeks');
    for (const p of kill) { try { await D.db.del(p); } catch (e) { /* already gone */ } }
    if (S.rules.some((r) => r.demo)) await D.db.set('config/rules', { items: S.rules.filter((r) => !r.demo) });
    D.ui.sel = null; await D.act.saveWs({ demo: false }, 'Sample data cleared'); D.render();
  };
})();
