/* DueDesk Today: the greeting, the category slicer, the blocks in up to three columns, the score card, and "clear the backlog". */
(function () {
  'use strict';
  const D = window.D, S = D.store, ui = D.ui, P = D.prefs, { h, ic, clean, arr, plural, svg } = D;
  ui.tcat = [];

  /* the blocks of this screen: name and one line on each, used by Settings too */
  D.TB = {
    start: ['Getting started', 'A short checklist for your first days.'], focus: ['Focus', 'The tasks you pinned.'], over: ['Overdue', 'Past the due date, oldest first.'], today: ['Due today', ''], ev: ['Events today', 'From your calendars.'],
    mail: ['Mail to answer', 'Threads that asked you for something.'], wait: ['Waiting, past due', 'Someone else is late.'], alerts: ['Open alerts', 'Security and payment warnings.'],
    score: ['Score', 'What closing tasks earned you.'], week: ['This week', 'Seven days with a dot for each task and event.'], next: ['Next up', 'The next dated items.'], matrix: ['Priority matrix', 'How many tasks sit in each box.'],
  };

  /* ---------- greeting: the clock of the workspace, not of the device ---------- */
  D.dayPart = (hm) => { const x = Number(String(hm || D.nowHM()).slice(0, 2)); return x >= 5 && x < 12 ? 'morning' : x >= 12 && x < 17 ? 'afternoon' : 'evening'; };
  D.skyIcon = (hm) => { const x = Number(String(hm || D.nowHM()).slice(0, 2)); return x >= 5 && x < 8 ? 'sunrise' : x >= 8 && x < 17 ? 'sun' : x >= 17 && x < 19 ? 'sunset' : 'moon'; };
  const first = (n) => { const w = clean(n).split(' '); return w.length > 1 && /^(mr|mrs|ms|miss|dr|prof|rev|eng|hon)\.?$/i.test(w[0]) ? w.slice(0, 2).join(' ') : w[0] || ''; };
  D.greeting = (hm) => 'Good ' + D.dayPart(hm) + (first(S.ws.owner) ? ', ' + first(S.ws.owner) : '');

  /* ---------- one block ---------- */
  const blk = function (id, label, list, draw, o) {
    o = o || {}; if (!list.length) return null;
    const key = 't-' + id, shut = !!P.collapsed[key], n = Number(P.todayN) || (P.todayL.main.includes(id) && D.paneClass() === 'w3' ? 10 : 5), rest = ui.lim[key] ? 0 : list.length - n;
    return h('section', { class: 'grp blk' + (o.late ? ' late' : ''), id: 'sec-' + key, 'data-blk': id },
      h('div', { class: 'bh' }, h('button', { type: 'button', class: 'grp-h', 'aria-expanded': String(!shut), on: { click: () => { P.collapsed[key] = !shut; D.savePrefs(); D.render(); } } }, ic('down', 'sm'), h('span', { text: label }), h('span', { class: 'n', text: list.length }), o.plus ? h('span', { class: 'plus', text: o.plus }) : null), o.act || null),
      shut ? null : [list.slice(0, ui.lim[key] ? list.length : rest === 1 ? n + 1 : n).map(draw), rest > 1 ? h('button', { type: 'button', class: 'more', id: 'more-' + key, on: { click: o.go || (() => { ui.lim[key] = 1; D.render(); }) } }, o.go ? rest + ' more in ' + o.where : 'Show ' + rest + ' more', ic(o.go ? 'right' : 'down', 'sm')) : null]);
  };
  const toTasks = (sub, f) => { ui.filt = Object.assign(D.blankFilt(), { cat: ui.tcat.slice() }, f); P.sub.tasks = sub; if (P.layout === 'matrix' || P.layout === 'board') D.savePrefs({ layout: 'list' }); D.go('tasks', { keepView: true }); ui.view = ''; };

  /* ---------- the score card ---------- */
  const STN = [[46, 0, -2], [41, 2, 3], [37, -2, -4], [33, 1, 2], [30, -1, -3], [27, 2, 4], [24, -1, -2], [22, 1, 3], [20, 0, -4], [18, 1, 2]];
  D.cairnArt = function (n, goal, o) {
    const w = 112, hh = 104, base = hh - 6, show = Math.min(n, 10), slots = Math.max(goal, show, 3), sh = Math.min(17, (hh - 14) / slots), s = svg('svg', { viewBox: `0 0 ${w} ${hh}`, class: 'cairn', role: 'img', 'aria-label': plural(n, 'task') + ' closed today. The goal is ' + goal + ' a day.' });
    s.append(svg('line', { x1: 4, x2: w - 4, y1: base + 1, y2: base + 1, class: 'gr' }));
    for (let i = show; i < Math.min(goal, 10); i++) { const [rw, dx] = STN[i], y = base - sh * (i + 0.5); s.append(svg('ellipse', { cx: w / 2 + dx, cy: y, rx: rw * 0.88, ry: sh * 0.44, class: 'gh' })); }
    for (let i = 0; i < show; i++) { const [rw, dx, rot] = STN[i], y = base - sh * (i + 0.5); s.append(svg('ellipse', { cx: w / 2 + dx, cy: y, rx: rw * 0.92, ry: sh * 0.5, transform: `rotate(${rot} ${w / 2 + dx} ${y})`, class: 'stn' + (i === show - 1 ? ' top' : '') + (o && o.fresh && i === show - 1 ? ' fresh' : '') })); }
    return s;
  };
  let lastToday = null;
  const scoreCard = () => {
    if (!S.ws.score.on) return null; const s = D.score(), fresh = lastToday != null && s.today > lastToday; lastToday = s.today;
    const more = () => { P.sub.insights = 'score'; D.go('insights'); setTimeout(() => D.jumpTo('ins-score'), 60); };
    if (!s.ready) return h('section', { class: 'railc scr', 'data-blk': 'score' }, h('h3', null, 'Score'), h('div', { class: 'scr-r' }, D.cairnArt(s.today, s.dayGoal, { fresh }), h('div', null, h('p', { class: 'scr-w' }, 'Close ', h('b', { text: plural(D.SCORE_NEED - s.all, 'more task') }), ' to start your score.'))));
    const nx = s.next;
    return h('section', { class: 'railc scr', 'data-blk': 'score' }, h('h3', null, 'Score', h('button', { type: 'button', class: 'lk', id: 'scr-more', text: 'How it adds up', on: { click: more } })),
      h('div', { class: 'scr-r' }, D.cairnArt(s.today, s.dayGoal, { fresh }), h('div', { class: 'scr-t' }, h('div', { class: 'scr-v' }, h('b', { class: 'num', id: 'score-v', text: s.value }), s.change != null ? h('span', { class: 'chg' + (s.change > 0 ? ' up' : ''), text: s.change > 0 ? 'up ' + s.change + ' in a week' : s.change < 0 ? 'down ' + -s.change + ' in a week' : 'level with last week' }) : null),
        h('p', { class: 'scr-d' }, h('b', { class: 'num', text: s.today }), ' of ', h('span', { class: 'num', text: s.dayGoal }), ' closed today', s.streak > 1 ? h('span', { class: 'strk', title: 'Working days in a row with something closed', text: s.streak + ' days in a row' }) : null))),
      h('p', { class: 'scr-w', text: nx.why }),
      nx.task ? h('button', { type: 'button', class: 'scr-n', id: 'scr-next', on: { click: () => D.open('task', nx.task.id) } }, h('span', { class: 'k', text: 'Start with' }), h('span', { class: 't', text: nx.task.title }), ic('right', 'sm')) : null,
      nx.backlog > 1 ? h('div', { class: 'scr-a' }, D.btn('Clear the backlog', () => D.backlog(), { cls: 'sm pr', icon: 'stones', id: 'scr-backlog' })) : null);
  };

  /* ---------- the screen ---------- */
  D.views.today = function (w) {
    const T = D.TODAY, C = D.counts(), L = P.todayL, scope = S.tasks.filter((t) => D.inScope(t.area)), B = D.buckets(scope), on = (id) => !L.off.includes(id);
    const evs0 = S.events.filter((e) => !e.merged && e.status !== 'cancelled' && e.date === T && D.inScope(e.area)).sort(D.evSort), mail0 = D.mailTabs(S.mailRows.filter((r) => D.inScope(D.mailArea(r)))).action;
    const wait0 = B.waiting.filter(D.late), al0 = D.alertTabs(S.alerts.filter((a) => ui.space === 'All' || !a.area || a.area === ui.space)).open, focus0 = scope.filter((t) => t.pin && t.status === 'open').sort(D.sorter());
    /* the slicer counts the tasks of the blocks on this page, so its numbers add up to what you see */
    const seen = new Map(); for (const [id, list] of [['focus', focus0], ['over', B.overdue], ['today', B.today], ['wait', wait0]]) if (on(id)) for (const t of list) seen.set(t.id, t);
    const cats = {}; for (const t of seen.values()) { const k = t.cat || ''; cats[k] = (cats[k] || 0) + 1; }
    ui.tcat = ui.tcat.filter((c) => c === '' || S.catNames.includes(c)); if (P.todayCats === false) ui.tcat = [];
    const F = ui.tcat, okC = (c) => !F.length || F.includes(c || ''), okT = (t) => okC(t.cat), okLinked = (id) => !F.length || (!!id && !!S.taskById[id] && okT(S.taskById[id]));
    /* a pinned task shows once, in Focus, and the block it left says so */
    const focus = focus0.filter(okT), pinned = new Set(on('focus') ? focus.map((t) => t.id) : []), away = (list) => list.filter((t) => okT(t) && !pinned.has(t.id)), inFocus = (list) => { const n = list.filter((t) => okT(t) && pinned.has(t.id)).length; return n ? '+ ' + n + ' in Focus' : ''; };
    const over = away(B.overdue), today = away(B.today), wait = away(wait0), evs = evs0.filter((e) => okLinked(e.task)), mail = mail0.filter((r) => okLinked(r.task)), alerts = F.length ? [] : al0;

    /* header: the greeting is the title; the line under it is the day's workload, as on every other screen */
    const oldest = B.overdue.length ? D.diff(B.overdue.map((t) => t.due).sort()[0], T) : 0, bits = [];
    if (C.today) bits.push(C.today + ' due today'); if (mail0.length) bits.push(plural(mail0.length, 'mail') + ' to answer'); if (evs0.length) bits.push(plural(evs0.length, 'event') + ' today'); if (wait0.length) bits.push(wait0.length + ' waiting past due'); if (al0.length) bits.push(plural(al0.length, 'open alert'));
    const rest = bits.length ? D.cap(bits.length > 1 ? bits.slice(0, -1).join(', ') + ' and ' + bits[bits.length - 1] : bits[0]) + '.' : '', lede = C.overdue ? [h('span', { class: 'late', text: C.overdue + ' overdue' }), ', ' + (C.overdue > 1 ? 'the oldest ' : '') + plural(oldest, 'day') + ' late. ', rest || 'Nothing else needs you today.'] : rest || 'Nothing is waiting on you. A good day to plan ahead.';
    const wx = D.weatherNow ? D.weatherNow() : null, tip = wx ? wx.tip : null;
    w.append(h('header', { class: 'vh tdh' }, h('div', { class: 'vh-t' }, h('div', { class: 'vh-1' }, h('h1', { class: 'title', id: 'hello' }, h('span', { class: 'sky', 'data-tip': tip, 'aria-label': tip }, ic(wx ? wx.icon : D.skyIcon())), D.greeting()), h('span', { class: 'dt' }, D.longD(T), wx ? h('b', { class: 'num', 'data-tip': tip, text: wx.temp }) : null), D.spaceChip()), h('p', { class: 'lede' }, lede)), D.headActions([D.btn('New task', () => D.newTask(), { cls: 'pr fabdup', icon: 'plus', title: 'New task (N)' })])));

    /* the one sticky strip */
    const names = Object.keys(cats).sort((a, b) => cats[b] - cats[a] || a.localeCompare(b)); for (const c of F) if (!names.includes(c)) names.push(c);
    if (P.todayCats !== false && names.length > (F.length ? 0 : 1)) w.append(h('div', { class: 'slc tcats', role: 'group', 'aria-label': 'Categories today' }, D.slicerGroup('', [{ label: 'All', n: seen.size, on: !F.length, all: 1 }].concat(names.map((c) => ({ v: c, label: c || 'No category', n: cats[c] || 0, on: F.includes(c), dot: c ? D.catColor(c) : '' }))), (x) => { if (x.all) ui.tcat = []; else { const i = ui.tcat.indexOf(x.v); if (i >= 0) ui.tcat.splice(i, 1); else ui.tcat.push(x.v); } if (D.guideDone) D.guideDone('slice'); D.render(); }, 'tcat')));

    /* one-line strips: what Claude did last, and small reminders */
    const rv = S.review, strip = [];
    if (P.todayReview !== false && rv && clean(rv.headline)) { const open = !!P.briefOpen, at = rv.at ? (D.dayOf(rv.at) === T ? 'today ' : D.shortD(D.dayOf(rv.at)) + ' ') + D.hmOf(rv.at) : '', att = D.attLine ? D.attLine() : '';
      strip.push(h('div', { class: 'brief' + (open ? ' open' : '') }, h('button', { type: 'button', class: 'brief-h', id: 'brief', 'aria-expanded': String(open), title: open ? 'Show less' : 'Show what was read and done', on: { click: () => { D.savePrefs({ briefOpen: !open }); D.render(); } } }, ic('bolt', 'sm'), h('b', { text: 'Latest review' }), h('span', { class: 'at', text: at }), open ? null : h('span', { class: 'hl', text: rv.headline }), ic('down', 'sm')), open ? h('div', { class: 'brief-b' }, h('p', { text: rv.headline }), clean(rv.recap) ? h('p', { class: 'recap', text: rv.recap }) : null, att ? h('p', { class: 'recap', text: att }) : null) : null)); }
    for (const f of ['updateNudge', 'collectNudge', 'routineNudge', 'backupNudge']) if (D[f]) { const x = D[f](); if (x) strip.push(x); }
    if (strip.length) w.append(h('div', { class: 'strips' }, strip));

    const task = (t) => D.taskRow(t), make = {
      start: () => { const c = D.startCard && D.startCard(); if (c) c.setAttribute('data-blk', 'start'); return c; },
      focus: () => blk('focus', 'Focus', focus, task), /* pinned tasks can be on any of the lists, so the rest shows here */
      over: () => blk('over', 'Overdue', over, task, { late: true, plus: inFocus(B.overdue), where: 'Tasks', go: () => toTasks('open', { due: 'overdue' }), act: over.length > 1 && !(S.ws.score.on && !P.todayL.off.includes('score')) ? h('button', { type: 'button', class: 'lk', id: 'go-backlog', title: 'One at a time, with one key each (B)', on: { click: () => D.backlog(over) } }, 'Clear them one by one') : null }),
      today: () => blk('today', 'Due today', today, task, { plus: inFocus(B.today), where: 'Tasks', go: () => toTasks('open', { due: 'today' }) }), ev: () => blk('ev', 'Events today', evs, (e) => D.eventRow(e), { where: 'Events', go: () => D.go('events') }),
      mail: () => blk('mail', 'Mail to answer', mail, (r) => D.mailRow(r, { date: true }), { where: 'Mail', go: () => { P.sub.mail = 'action'; D.go('mail'); } }), wait: () => blk('wait', 'Waiting, past due', wait, task, { plus: inFocus(wait0), where: 'Waiting', go: () => toTasks('waiting', { due: 'overdue' }) }), alerts: () => blk('alerts', 'Open alerts', alerts, (a) => D.alertRow(a), { where: 'Alerts', go: () => D.go('alerts') }),
      score: scoreCard,
      week: () => { const ws = D.weekStart(T), days = []; for (let i = 0; i < 7; i++) days.push(D.addDays(ws, i));
        return h('section', { class: 'railc', 'data-blk': 'week' }, h('h3', null, 'This week', h('span', { class: 'num', text: D.shortD(ws) + ' to ' + D.shortD(days[6]) })), h('div', { class: 'week' }, days.map((y) => { const X = D.dayLoad(y), dots = []; for (let i = 0; i < Math.min(3, X.late); i++) dots.push(h('i', { class: 'l' })); for (let i = 0; i < Math.min(3, X.due); i++) dots.push(h('i')); for (let i = 0; i < Math.min(2, X.ev); i++) dots.push(h('i', { class: 'e' })); const say = plural(X.due + X.late, 'task') + ' due, ' + plural(X.ev, 'event') + (S.holMap[y] ? ', ' + S.holMap[y] : '');
          return h('button', { type: 'button', class: 'wd' + (y === T ? ' is-today' : '') + (!S.ws.workdays.includes(D.dow(y)) ? ' we' : '') + (S.holMap[y] ? ' hol' : ''), 'data-tip': say, 'aria-label': D.longD(y) + ', ' + say, on: { click: () => { ui.calDay = y; ui.calMonth = y.slice(0, 7); D.savePrefs({ cal: 'month' }); D.go('events'); } } }, h('span', { class: 'dn', text: D.DOW[D.dow(y)].slice(0, 2) }), h('span', { class: 'dd', text: Number(y.slice(8)) }), h('span', { class: 'ld' }, dots.slice(0, 5))); }))); },
      next: () => { const up = D.upcoming(60).filter((x) => x.date > T && (!F.length || (x.type === 'task' && okC(x.cat)))).slice(0, 6); if (!up.length) return null;
        return h('section', { class: 'railc', 'data-blk': 'next' }, h('h3', null, 'Next up'), up.map((x) => h('button', { type: 'button', class: 'dl', on: { click: () => D.open(x.type, x.id) } }, h('span', { class: 'when' }, D.shortD(x.date), h('small', { text: x.time || D.DOW[D.dow(x.date)] })), h('span', { class: 'what' }, x.type === 'event' ? ic(x.kind === 'deadline' ? 'flag' : 'calendar', 'sm') : h('i', { class: 'dot' + (x.cat ? '' : ' ring'), style: '--c:' + (x.cat ? D.catColor(x.cat) : 'var(--ink-4)') }), h('span', { text: x.title }))))); },
      matrix: () => { const qn = { q1: 0, q2: 0, q3: 0, q4: 0 }; for (const t of S.ws.matrix.waiting ? B.open.concat(B.waiting) : B.open) if (okT(t)) qn[D.quadOf(t).q]++;
        return h('section', { class: 'railc', 'data-blk': 'matrix' }, h('h3', null, 'Priority matrix'), h('div', { class: 'mxm' }, D.QUADS.map((q) => h('button', { type: 'button', class: q[0], title: q[2], style: '--qc:' + D.quadColor(q[0]), on: { click: () => { ui.filt = Object.assign(D.blankFilt(), { cat: F.slice() }); D.savePrefs({ layout: 'matrix' }); P.sub.tasks = 'open'; D.go('tasks', { keepView: true }); } } }, h('b', { text: qn[q[0]] }), h('span', { text: q[1] }))))); },
    };
    const col = (c) => { const el = h('div', { class: 'tc tc-' + c }); for (const id of L[c]) if (make[id]) { const x = make[id](); if (x) el.append(x); } return el; };
    const main = col('main'), second = col('second'), side = col('side'); side.setAttribute('role', 'complementary'); side.setAttribute('aria-label', 'At a glance');
    if (!main.querySelector('.grp') && !second.querySelector('.grp')) {
      const nx = B.week.concat(B.nextweek, B.later.filter((t) => t.due)).filter(okT).slice(0, 5), el = D.elsewhere((sp) => S.tasks.filter((t) => t.area === sp && (D.overdue(t) || (D.live(t) && D.mine(t) && t.due === T))).length);
      if (side.querySelector('.grp')) main.append(D.empty('Nothing else here today', 'What needs you is in the other column.')); /* a block can stand in the side column too */
      else main.append(F.length ? D.empty('Nothing in ' + F.map((c) => c || 'No category').join(' or ') + ' today', 'Clear the category to see the rest.', D.btn('Show all', () => { ui.tcat = []; D.render(); })) : el ? D.empty('Nothing needs you in ' + ui.space + ' today', D.cap(el.text) + '.', el.btn) : (D.syncEmpty && D.syncEmpty()) || D.empty('A clean page', S.tasks.length ? 'Nothing open is due. Add something, or enjoy the quiet.' : D.collecting() === 'wait' ? 'Your tasks arrive here once Claude has collected them. You can also add one yourself.' : D.collecting() === 'on' ? 'Your tasks arrive here with the next collection. You can also add one yourself.' : 'Let Claude collect your tasks, or add one yourself.', D.btn('New task', () => D.newTask(), { cls: 'pr', icon: 'plus' })));
      if (nx.length) main.append(D.group('t-coming', 'Coming up next', nx, (t) => D.taskRow(t)));
    }
    w.append(h('div', { class: 'tg' + (second.children.length ? '' : ' no2') + (side.children.length ? '' : ' no3') }, main, second, side));
  };

  /* ---------- clear the backlog: one overdue task at a time, one key each ---------- */
  /* inside Claude a change shows in the data a moment after it is saved, so the score in the last window follows the data, as the card on Today does */
  let endScore = null; D.onData(() => { if (endScore && !endScore()) endScore = null; });
  D.backlog = function (list) {
    const ids = (list && list.length ? list : S.tasks.filter((t) => D.inScope(t.area) && D.overdue(t)).sort((a, b) => a.due.localeCompare(b.due) || D.PR[a.priority] - D.PR[b.priority])).map((t) => t.id);
    if (!ids.length) { D.toast('Nothing is overdue. The backlog is clear.'); return; }
    const start = D.score(), tally = { done: 0, today: 0, date: 0, wait: 0, drop: 0, skip: 0 }, hist = []; let i = 0, ask = '', busy = false;
    const T = D.TODAY, mon = D.addDays(T, (8 - D.dow(T)) % 7 || 7), dates = []; /* three different dates, whatever the calendar does */
    for (const [l, d] of [['Next working day', D.workNext(D.addDays(T, 1))], ['Next Monday', mon], ['Next Friday', D.addDays(mon, 4)], ['In two weeks', D.addDays(T, 14)]]) if (dates.length < 3 && !dates.some((x) => x[2] === d)) dates.push([String(dates.length + 1), l, d]);
    D.dialog(function build(box, close) {
      const again = () => { box.textContent = ''; build(box, close); const f = box.querySelector('[data-focus]') || box; f.focus({ preventScroll: true }); };
      /* one key, one task: a key pressed while the last answer is still being saved would count for the wrong one */
      const act = async (t, how, patch) => { if (busy) return; busy = true; let ok = false; const was = Object.assign({}, t); try { ok = await D.act.patchTask(t, patch, ''); } finally { busy = false; } if (!ok) return; tally[how]++; hist.push([was, D.act.wrote(was, patch), how]); i++; ask = ''; again(); };
      const does = { d: (t) => act(t, 'done', { status: 'done', closed: T, closed_by: 'me', snooze: '', hint: '' }), t: (t) => act(t, 'today', { due: T, snooze: '' }), n: () => { ask = ask === 'n' ? '' : 'n'; again(); }, w: () => { ask = ask === 'w' ? '' : 'w'; again(); }, x: (t) => act(t, 'drop', { status: 'dropped', closed: T, closed_by: 'me', snooze: '', hint: '' }) };
      const skip = () => { if (busy) return; tally.skip++; hist.push([null, null, 'skip']); i++; ask = ''; again(); }, undo = async () => { if (busy) return; const u = hist.pop(); if (!u) return; tally[u[2]]--; i--; ask = ''; busy = true; try { if (u[0]) await D.act.putBack('tasks', u[0], u[1], ''); } finally { busy = false; } again(); };
      const toWait = (t) => { const e = D.$('#bl-who'); act(t, 'wait', { kind: 'waiting', who: clean(e ? e.value : t.who) || t.who }); };
      const t = S.taskById[ids[i]]; box.tabIndex = -1;
      endScore = null;
      if (i >= ids.length || !t) { let art = h('i'); const sc = h('p', { class: 'bl-sc' }), said = [[tally.done, 'done'], [tally.today, 'moved to today'], [tally.date, 'given a new date'], [tally.wait, 'waiting on someone'], [tally.drop, 'dropped'], [tally.skip, 'left as they were']].filter((x) => x[0]).map((x) => x[0] + ' ' + x[1]);
        const score = () => { const s = D.score(), up = s.value - start.value, a = D.cairnArt(s.today, s.dayGoal); art.replaceWith(a); art = a; sc.textContent = ''; sc.hidden = !(S.ws.score.on && s.ready); if (!sc.hidden) D.put(sc, ['Score ', h('b', { class: 'num', text: s.value }), up > 0 ? ', up ' + up + ' since you started.' : '.']); return sc.isConnected; };
        box.append(h('div', { class: 'bl-end' }, art, h('h2', { text: tally.skip === ids.length ? 'Still there when you are ready' : 'That is all of them' }), h('p', { text: said.length ? D.cap(said.join(', ')) + '.' : '' }), sc, h('div', { class: 'bl-ef' }, hist.length ? D.btn('Undo the last one', undo, { icon: 'undo' }) : null, D.btn('Back to Today', () => { close(); D.go('today'); }, { cls: 'pr' })))); score(); endScore = score;
        box.onkeydown = (ev) => { if (ev.key.toLowerCase() === 'z' && !ev.ctrlKey) { ev.preventDefault(); undo(); } }; return; }
      const key = (k, label, icon, cls) => h('button', { type: 'button', class: 'blk-b' + (cls ? ' ' + cls : '') + (ask === k ? ' on' : ''), id: 'bl-' + k, 'data-focus': k === 'd' && !ask ? '1' : null, on: { click: () => does[k](t) } }, ic(icon), h('span', { text: label }), h('kbd', { text: k.toUpperCase() })), note = t.log.filter((l) => l.by === 'me').slice(-1)[0], mail = S.mailRows.find((r) => r.task === t.id || t.mail.includes(r.id));
      box.append(h('div', { class: 'bl-h' }, h('b', { class: 'num', id: 'bl-at', text: (i + 1) + ' of ' + ids.length }), h('div', { class: 'prog', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': String(ids.length), 'aria-valuenow': String(i), 'aria-label': 'Backlog cleared' }, h('i', { style: 'width:' + Math.round((i / ids.length) * 100) + '%' })), hist.length ? h('button', { type: 'button', class: 'btn gh sm', title: 'Undo (Z)', on: { click: undo } }, ic('undo', 'sm'), h('span', { text: 'Undo' })) : null, h('button', { type: 'button', class: 'btn gh ico', title: 'Stop here (Esc)', 'aria-label': 'Stop here', on: { click: close } }, ic('x'))),
        h('div', { class: 'bl-b' }, h('p', { class: 'bl-late', text: plural(D.diff(t.due, T), 'day') + ' late, due ' + D.longD(t.due) }), h('h2', { id: 'bl-title', text: t.title }), h('div', { class: 'facts row-m' }, D.facts(t, {})),
          clean(t.next) ? h('p', { class: 'bl-n' }, h('b', { text: 'Next step ' }), t.next) : null, note ? h('p', { class: 'bl-n' }, h('b', { text: 'Your last note ' }), note.t) : null, mail && clean(mail.summary) ? h('p', { class: 'bl-n' }, h('b', { text: 'From ' + mail.from + ' ' }), mail.summary) : null),
        ask === 'n' ? h('div', { class: 'bl-q' }, h('span', { text: 'New date' }), dates.map(([k, l, d], j) => h('button', { type: 'button', class: 'btn', 'data-focus': j ? null : '1', on: { click: () => act(t, 'date', { due: d, snooze: '' }) } }, h('kbd', { text: k }), l, h('span', { class: 'num mut', text: D.pretty(d) }))), D.dateBtn('', (v) => { if (v) act(t, 'date', { due: v, snooze: '' }); }, 'Another date', { boxed: true, none: 'Another date' })) : ask === 'w' ? h('div', { class: 'bl-q' }, h('label', { for: 'bl-who', text: 'Waiting on' }), h('input', { type: 'text', class: 'in', id: 'bl-who', 'data-focus': '1', value: t.who || '', placeholder: 'A person or a company', maxlength: '80', on: { keydown: (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); toWait(t); } } } }), D.btn('Move to Waiting', () => toWait(t), { cls: 'pr' })) : null,
        h('div', { class: 'bl-k' }, key('d', 'Done', 'check', 'pr'), key('t', 'Today', 'today'), key('n', 'New date', 'calendar'), key('w', 'Waiting', 'wait'), key('x', 'Drop', 'trash')),
        h('div', { class: 'bl-f' }, h('button', { type: 'button', class: 'lk', id: 'bl-open', text: 'Open the task', on: { click: () => { close(); D.open('task', t.id); } } }), h('button', { type: 'button', class: 'lk', id: 'bl-skip', on: { click: skip } }, 'Leave it for now ', h('kbd', { text: 'S' }))));
      box.onkeydown = (ev) => { if (ev.ctrlKey || ev.metaKey || ev.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(ev.target.tagName)) return; const k = ev.key.toLowerCase(); if (ask === 'n') { const x = dates.find((y) => y[0] === k); if (x) { ev.preventDefault(); act(t, 'date', { due: x[2], snooze: '' }); return; } } if (does[k]) { ev.preventDefault(); does[k](t); } else if (k === 's' || k === 'arrowright') { ev.preventDefault(); skip(); } else if (k === 'z' || k === 'arrowleft') { ev.preventDefault(); undo(); } };
    }, 'dlg blg');
  };
  void arr;
})();
