/* DueDesk score: one number, 0 to 100, that only rises when work is closed and that says what holds it back.
   Three parts:
   - pace   tasks closed in the last seven days (and today) against the weekly goal. Today can only add.
   - dates  of the dated tasks finished in the last 30 days or still open past their date: 1 on time, 0.5 late or moved, 0 still open.
   - clear  the share of your list, open now or closed in the last seven days, that is not past due.
   Built so that no close can ever lower it. Dropped tasks never count, and neither does pushing a date back or snoozing. */
(function () {
  'use strict';
  const D = window.D, S = D.store, ui = D.ui, { arr } = D;
  D.PRESETS = { balanced: ['Balanced', 'Pace first, then dates and a clear list.', [40, 30, 30]], backlog: ['Clear the backlog', 'Half of the score is about having nothing past due.', [25, 25, 50]], dates: ['Keep dates', 'Half of the score is about finishing on time.', [25, 50, 25]] };
  D.SCORE_NEED = 5;

  let memo = {}; D.onData(() => { memo = {}; });
  const keep = (k, fn) => { k = D.TODAY + '|' + k; if (!(k in memo)) memo[k] = fn(); return memo[k]; };
  const scoped = (space) => keep('t' + space, () => S.tasks.filter((t) => space === 'All' || t.area === space));
  const startOf = (t) => t.opens || t.opened || '0';
  const openAt = (t, y) => (t.status === 'open' || (!!t.closed && t.closed > y)) && startOf(t) <= y;
  const doneAt = (t, y) => t.status === 'done' && !!t.closed && t.closed <= y;
  const firstDue = (t) => (D.isYMD(t.due0) && t.due0 < (t.due || '9') ? t.due0 : t.due);

  /* a week that ends before the first recorded close says nothing about pace */
  D.weeklyCloses = (space, n) => keep('w' + space + n, () => {
    const ts = scoped(space), ws0 = D.weekStart(D.TODAY), stored = (S.stats && S.stats.weeks) || {}, out = [];
    let first = ''; for (const t of ts) if (t.status === 'done' && t.closed && (!first || t.closed < first)) first = t.closed;
    for (let i = n; i >= 1; i--) { const ws = D.addDays(ws0, -7 * i), we = D.addDays(ws, 6), st = space === 'All' ? stored[D.isoWeek(D.addDays(ws, 3))] : null; let c = ts.filter((t) => t.status === 'done' && t.closed >= ws && t.closed <= we).length; if (st) c = Math.max(c, Number(st.closed) || 0); if (st || (first && we >= first)) out.push({ ws, we, closed: c, est: !st }); }
    return out;
  });
  D.autoGoal = (space) => keep('g' + space, () => { const v = D.weeklyCloses(space, 8).map((x) => x.closed).filter((x) => x > 0).sort((a, b) => a - b); return Math.max(5, v.length ? v[Math.floor(v.length / 2)] : 5); });
  D.weekGoal = (space) => { space = space || ui.space; return space === 'All' && S.ws.score.goal > 0 ? S.ws.score.goal : D.autoGoal(space); };
  D.dayGoal = (space) => Math.max(1, Math.ceil(D.weekGoal(space) / Math.max(1, S.ws.workdays.length)));

  D.scoreParts = (space, y) => {
    const ts = scoped(space), a7 = D.addDays(y, -7), a30 = D.addDays(y, -30), goal = D.weekGoal(space);
    let closed = 0, all = 0, open = 0, od = 0, sum = 0, n = 0, onTime = 0, lateN = 0;
    for (const t of ts) {
      if (doneAt(t, y)) {
        all++; if (t.closed >= a7) closed++;
        const d = firstDue(t); if (d && t.closed >= a30) { const ok = t.closed <= d; if (ok) { sum += 1; n++; onTime++; } else if (D.mine(t) && startOf(t) <= t.closed) { /* before its start it was not counted, so closing it then is not late either */ sum += 0.5; n++; lateN++; } }
      } else if (openAt(t, y) && D.mine(t)) {
        open++; const d = firstDue(t);
        if (t.due && t.due < y) { od++; n++; } else if (d && d < y) { sum += 0.5; n++; lateN++; } /* moved to a later date: already counted as late, so closing it changes nothing here */
      }
    }
    const work = D.workBetween(a7, D.addDays(y, -1)), per = Math.max(1, S.ws.workdays.length), need = (goal * Math.min(work, per)) / per;
    return { all, closed, goal, need, open, od, n, onTime, lateN,
      pace: need > 0 ? Math.min(1, closed / need) : 1, dates: n ? sum / n : null, clear: open + closed ? 1 - od / (open + closed) : null };
  };
  D.scoreOf = (space, y) => keep('s' + space + y + S.ws.score.preset + S.ws.score.goal, () => {
    const p = D.scoreParts(space, y), W = (D.PRESETS[S.ws.score.preset] || D.PRESETS.balanced)[2], v = [p.pace, p.dates, p.clear]; let sum = 0, w = 0;
    v.forEach((x, i) => { if (x != null) { sum += W[i] * x; w += W[i]; } });
    return Object.assign(p, { w: W, ready: p.all >= D.SCORE_NEED, value: w ? Math.round((sum / w) * 100) : 0, raw: w ? (sum / w) * 100 : 0 });
  });

  /* working days in a row with at least one close; a day off neither breaks it nor adds to it */
  const closeDays = (space) => keep('d' + space, () => { const m = {}; for (const t of scoped(space)) if (t.status === 'done' && t.closed) m[t.closed] = (m[t.closed] || 0) + 1; return m; });
  D.streak = (space) => keep('k' + space, () => { const m = closeDays(space); let n = 0, d = D.TODAY; if (!m[d]) d = D.addDays(d, -1); for (let i = 0; i < 400; i++, d = D.addDays(d, -1)) { if (!D.workday(d)) continue; if (!m[d]) break; n++; } return n; });
  D.bestStreak = (space) => keep('b' + space, () => { const m = closeDays(space), ys = Object.keys(m).sort(); if (!ys.length) return 0; let best = 0, n = 0; for (let d = ys[0]; d <= D.TODAY; d = D.addDays(d, 1)) { if (!D.workday(d)) continue; if (m[d]) { n++; best = Math.max(best, n); } else if (d < D.TODAY) n = 0; } return best; });

  /* everything the card shows */
  D.score = (space) => {
    space = space || ui.space; const T = D.TODAY, s = D.scoreOf(space, T), was = D.scoreOf(space, D.addDays(T, -7)), today = scoped(space).filter((t) => t.status === 'done' && t.closed === T);
    return Object.assign({}, s, { was: was.ready ? was.value : null, change: was.ready && s.ready ? s.value - was.value : null, today: today.length, titles: today.map((t) => t.title), dayGoal: D.dayGoal(space), streak: D.streak(space), next: D.scoreNext(space, s) });
  };
  /* the weakest part in one sentence, and one real thing to do about it */
  D.scoreNext = (space, s) => {
    const mineOpen = scoped(space).filter((t) => D.live(t) && D.mine(t)), past = mineOpen.filter((t) => t.due && t.due < D.TODAY), od = past.filter((t) => !D.snoozed(t)).sort((a, b) => a.due.localeCompare(b.due) || D.PR[a.priority] - D.PR[b.priority]), ahead = mineOpen.filter((t) => t.due && t.due >= D.TODAY && !D.snoozed(t)).sort((a, b) => a.due.localeCompare(b.due) || D.PR[a.priority] - D.PR[b.priority]);
    const lost = [s.pace, s.dates, s.clear].map((v, i) => (v == null ? 0 : s.w[i] * (1 - v))), worst = Math.max.apply(null, lost), i = lost.indexOf(worst), nx = ahead[0] || null;
    if (od.length && (i === 2 || i === 1 || worst < 1)) return { why: 'Held back by ' + od.length + ' past due.', task: od[0], backlog: od.length };
    if (past.length && !od.length && i && worst >= 1) return { why: 'Held back by ' + D.plural(past.length, 'task') + ' past due that you snoozed.', task: nx, backlog: 0 };
    if (worst < 1) return { why: 'Nothing is holding it back.', task: nx, backlog: 0 };
    if (i === 0) { const more = Math.max(1, Math.ceil(s.need) - s.closed); return { why: D.plural(more, 'more close', 'more closes') + ' would bring you to your usual pace.', task: od[0] || nx, backlog: od.length }; }
    return { why: s.lateN + ' of the last ' + s.n + ' dated tasks finished late or were moved.', task: nx, backlog: 0 };
  };
  D.scoreWeeks = (space, n) => { const out = [], ws0 = D.weekStart(D.TODAY); for (let i = n - 1; i >= 0; i--) { const we = i ? D.addDays(ws0, -7 * i + 6) : D.TODAY, s = D.scoreOf(space, we); if (s.ready) out.push({ ws: D.addDays(ws0, -7 * i), v: s.value, now: i === 0 }); } return out; };

  /* what one close did, said in the message that already appears */
  const before = {};
  D.scoreBefore = () => { before.v = S.ws.score.on ? D.scoreOf(ui.space, D.TODAY).raw : null; };
  D.cheerText = (n) => {
    if (D.prefs.cheer === false || !S.ws.score.on) return '';
    memo = {}; const s = D.scoreOf(ui.space, D.TODAY), today = D.score(ui.space).today; if (!s.ready) return (today > 1 ? today + ' closed today. ' : '') + (D.SCORE_NEED - s.all > 0 ? (D.SCORE_NEED - s.all) + ' more to start your score.' : '');
    const up = before.v == null ? 0 : Math.round(s.raw) - Math.round(before.v); void n;
    return today + ' today. Score ' + s.value + (up > 0 ? ', up ' + up : '') + '.';
  };
  void arr;
})();
