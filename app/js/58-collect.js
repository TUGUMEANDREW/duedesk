/* DueDesk collecting, inside Claude: the days and the time the owner chose, the scheduled tasks that keep to them, and the button that
   collects at once. Claude makes the tasks (claude-setup/START HERE.md). This page may do two things with them: start one, and change its time.
   config/workspace.collect   { auto, days, at } is the owner's choice; { words, cloud, computer } is the same choice as Claude's tools take it
   config/app                 trigger_id, cron, schedule and work_trigger_id, work_cron, work_schedule: the tasks, and the times they really have
                              cron '' = never had a time, 'off' = switched off; work_now = { at, back } while the work mail task was moved to right now;
                              work_missed = when it was moved and did not start; left_on = since when the cloud task is on although it should be off */
(function () {
  'use strict';
  const D = window.D, S = D.store, { h, ic, clean, arr } = D, REMOTE = 'Claude Code Remote', HM = /^([01]\d|2[0-3]):[0-5]\d$/;
  const isId = (x) => !!x && !/\s/.test(x), mins = (hm) => Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3)), hmOf = (n) => D.pad2(Math.floor(n / 60)) + ':' + D.pad2(n % 60);
  const app = (k) => clean(S.app && S.app[k]), saveApp = async (patch) => { await D.db.update('config/app', patch); S.app = Object.assign({}, S.app, patch); };

  /* ---------- the choice ---------- */
  D.times = () => { const c = S.ws.collect || {}, days = arr(c.days).map(Number).filter((d, i, a) => d >= 0 && d <= 6 && a.indexOf(d) === i); return { set: !!S.ws.collect, auto: c.auto !== false, days: days.length ? days : S.ws.workdays.slice(), at: HM.test(c.at || '') ? c.at : '08:00' }; };
  const ORDER = [1, 2, 3, 4, 5, 6, 0];
  D.dayWords = (days) => {
    const on = ORDER.filter((d) => days.includes(d)), n = on.length; if (n === 7) return 'Every day'; if (n === 5 && !days.includes(0) && !days.includes(6)) return 'Weekdays'; if (n === 2 && days.includes(0) && days.includes(6)) return 'Weekends';
    /* a run of days, also over the weekend, such as Sunday to Thursday */
    if (n > 2) { const first = ORDER.filter((d) => days.includes(d) && !days.includes((d + 6) % 7)); if (first.length === 1) return D.DOWL[first[0]] + ' to ' + D.DOWL[(first[0] + n - 1) % 7]; }
    const L = on.map((d) => D.DOWL[d]); return n === 1 ? 'Every ' + L[0] : L.slice(0, -1).join(', ') + ' and ' + L[n - 1];
  };
  D.timesWords = (t) => { t = t || D.times(); return t.auto ? D.dayWords(t.days) + ' at ' + t.at : 'Only when you press Collect now'; };
  /* The time is when the tasks should be there, so Claude starts earlier: the cloud run about half an hour, the run on the computer some ten minutes,
     so that the two do not meet. A few minutes differ from person to person, because on the hour everybody's tasks start at once and wait. */
  const spread = (n) => { let x = 7; for (const ch of app('link') || S.ws.owner || 'duedesk') x = (x * 31 + ch.charCodeAt(0)) % 9973; return x % n; };
  D.cronOf = (t, computer) => { const lead = computer ? 6 + spread(9) : 31 + spread(14); let m = Math.max(0, mins(t.at) - lead); if (m && m % 30 === 0) m++; return cron(hmOf(m), t.days); };
  const cron = (hm, days) => 'CRON_TZ=' + (S.ws.tz || D.tz) + ' ' + Number(hm.slice(3)) + ' ' + Number(hm.slice(0, 2)) + ' * * ' + (days.length === 7 ? '*' : days.slice().sort().join(','));
  /* collections that should have happened since that day. Today counts an hour after its time */
  D.missed = (day) => { const t = D.times(); if (!t.auto) return 0; const due = t.set ? mins(t.at) + 60 : 570, on = (d) => (t.set ? t.days.includes(D.dow(d)) : D.workday(d)); let n = on(D.TODAY) && mins(D.nowHM()) >= due ? 1 : 0; for (let d = D.addDays(day, 1), i = 0; d < D.TODAY && i < 60; d = D.addDays(d, 1), i++) if (on(d)) n++; return day >= D.TODAY ? 0 : n; };

  /* ---------- the two calls to Claude ---------- */
  const mcp = async () => { if (!S.mcp && window.claude) { try { S.mcp = await Promise.race([window.claude.use('mcp'), new Promise((r) => setTimeout(() => r(null), 10000))]); } catch (e) { S.mcp = null; } } return S.mcp; };
  /* What Claude answered goes by its code: the words may change, the codes do not. The answers of askClaude:
     'ok'; 'refused' (this page may not, or the owner said no); 'gone' (the task was deleted); 'failed' (it surely did not happen); 'unsure' (it may have happened) */
  const NO_LINK = /^(needs_reauth|server_not_connected|selection_required|server_not_found)$/, NO_LEAVE = /^(approval_required|not_in_manifest|blocked_by_policy|self_only|not_granted|capability_disabled|capability_removed|held_export)$/, NOT_THERE = /not.?found|no such|does not exist/i;
  D.askClaude = async function (tool, args) {
    D.lastErr = null; const no = (code, text) => { D.lastErr = { code, text: String(text || '').replace(/\s+/g, ' ').trim().slice(0, 320), tool }; };
    if (!(await mcp())) { no('not_granted', ''); return 'refused'; }
    for (let i = 0; ; i++) {
      try { await S.mcp.callTool(REMOTE, tool, args, { cache: false }); return 'ok'; } catch (e) {
        const code = String((e && e.code) || ''), text = String((e && e.message) || e || ''); no(code, text); console.error('DueDesk', tool, code, text);
        /* starting twice is worse than not starting: only a call that surely never ran is tried again, once */
        if (code === 'rate_limited' && !i) { await new Promise((r) => setTimeout(r, Math.min((e && e.retryAfterMs) || 5000, 30000))); continue; }
        if (NO_LEAVE.test(code)) return 'refused'; if (NO_LINK.test(code) || code === 'rate_limited' || code === 'bad_request' || code === 'transform_error') return 'failed';
        if (code === 'tool_error') return NOT_THERE.test(text) ? 'gone' : 'failed';
        if (code) return 'unsure'; /* an older Claude app gives words only */ return NOT_THERE.test(text) ? 'gone' : /denied|refus|not allowed|forbidden|reject|unauthori|not connected|permission/i.test(text) ? 'refused' : 'unsure';
      }
    }
  };
  /* that answer as a sentence for the owner: what happened, and what to do. e: the answer it is about. time: it was about a new time, not a start */
  D.whyNot = function (r, e, time) {
    e = e === undefined ? D.lastErr : e; const code = (e && e.code) || '', said = e && e.text && e.text !== code ? e.text : '', open = 'Open claude.ai/customize/connectors', left = time ? 'the old time stays' : 'nothing was started';
    const why = ' (Reason: ' + (code || 'no answer') + ')';
    if (r === 'gone') return 'The scheduled task is no longer there. Go to the chat with Claude and send: continue. Claude makes it again.';
    if (!e) return 'DueDesk could not save the request, so ' + left + '. Reload the page and try again.';
    if (code === 'needs_reauth') return 'Claude Code Remote has to be connected again. ' + open + ', connect it, then reload this page.' + why;
    if (code === 'server_not_connected' || code === 'server_not_found') return 'Claude Code Remote is not connected for this page. ' + open + ', connect it, then reload this page.' + why;
    if (code === 'selection_required') return 'Your Claude has more than one connection with the name Claude Code Remote. Reload this page, try again, and choose one when Claude asks.' + why;
    if (code === 'approval_required') return 'It was not allowed, so ' + left + '. Try again, and approve "Claude Code Remote" when Claude asks.' + why;
    if (code === 'not_in_manifest') return 'This page may not use "Claude Code Remote" now, because it was refused or switched off for this page. Reload the page, try again and approve it when Claude asks. No question? Go to the chat with Claude and send: continue.' + why;
    if (code === 'blocked_by_policy') return 'Claude does not offer this to the page. It may be switched off for Claude Code Remote in claude.ai/customize/connectors, or by your organisation.' + why;
    if (code === 'held_export' && said) return said;
    if (r === 'refused') return NO_LEAVE.test(code) ? 'This view of DueDesk cannot reach your scheduled tasks. Open DueDesk in Claude, signed in as yourself, and try again.' + why : 'Claude did not allow it. Approve "Claude Code Remote" when Claude asks, then try again.' + (said ? ' (Reason: ' + said + ')' : '');
    if (code === 'rate_limited') return 'Claude takes no more requests from this page for the moment, so ' + left + '. Try again in a few minutes.' + why;
    if (r === 'failed') return 'Claude answered with a problem, so ' + left + '.' + (time ? '' : ' Send a picture of this message to the chat with Claude.') + ' (Reason: ' + (said || code) + ')';
    return (time ? 'It is not certain that the new time arrived. Try again in a few minutes.' : 'It is not certain that it started. Wait a few minutes before you try again.') + ' (Reason: ' + (code || 'no answer') + (said ? ', ' + said : '') + ')';
  };
  const cloudOnes = () => D.accounts().filter((a) => a.via !== 'computer' && a.on !== false), needsCloud = () => cloudOnes().length > 0 || !D.pcAccounts().length;
  /* give the tasks the chosen time. Returns true when each task that exists has it. D.timesNo says which one did not, and why.
     force (the owner pressed Save): send the time even when config/app says the task has it already, since that record can be out of date */
  D.names = (L) => { const n = L.map((a) => a.label); return n.length < 2 ? n[0] || '' : n.slice(0, -1).join(', ') + ' and ' + n[n.length - 1]; };
  D.timesNo = [];
  D.applyTimes = async function (force) {
    const t = D.times(), patch = {}; let ok = true; D.timesNo = [];
    for (const [id, f, words, used, pc] of [[app('trigger_id'), 'cron', 'schedule', needsCloud(), false], [app('work_trigger_id'), 'work_cron', 'work_schedule', true, true]]) {
      if (!id) continue; const have = S.app[f], want = t.auto && used ? D.cronOf(t, pc) : have === '' ? '' : 'off', name = pc ? D.names(D.pcAccounts()) || 'Work mail' : 'The cloud collection';
      if (have === want && !(force && want && isId(id))) { if (app(words) !== (want ? D.timesWords(t) : '')) patch[words] = want ? D.timesWords(t) : ''; continue; }
      if (!want) continue;
      /* a task made by hand on the computer: no page reaches it. The others still get their time */
      if (!isId(id)) { ok = false; D.timesNo.push({ name, hand: true }); continue; }
      /* it waits for its minute after Collect now: that start stays, and the run puts back the new time instead of the old one */
      if (pc && soon()) { patch[f] = want; patch[words] = D.timesWords(t); patch.work_now = { at: S.app.work_now.at, back: want }; continue; }
      const r = await D.askClaude('update_trigger', want === 'off' ? { trigger_id: id, enabled: false } : { trigger_id: id, cron_expression: want, enabled: true });
      if (r !== 'ok') { ok = false; D.timesNo.push({ name, r, e: D.lastErr }); continue; }
      patch[f] = want; patch[words] = D.timesWords(t); if (pc && S.app.work_now) patch.work_now = null; if (!pc && S.app.left_on) patch.left_on = '';
    }
    if (Object.keys(patch).length) { try { await saveApp(patch); } catch (e) { ok = false; D.timesNo.push({ name: 'DueDesk', r: 'failed', e: { code: '', text: 'DueDesk could not note the new time' } }); } }
    return ok;
  };
  /* The accounts or the time zone changed, and with them who has to run and when. The change itself is saved already and stays, whatever Claude answers.
     One after the other: two switches pressed quickly must not leave the times of the first */
  let line = Promise.resolve();
  D.retime = (zone) => (line = line.then(async () => {
    if (!S.ws.collect || S.canWrite === false || S.mode !== 'claude' || D.ownProcedure() || D.preview()) return true;
    /* before the first start nothing runs yet, and "Start collecting" sets the times */
    if (D.collecting() === 'start') return zone ? D.saveTimes(D.times(), true) : true;
    const ok = zone ? await D.saveTimes(D.times()) : await D.applyTimes(), x = D.timesNo.find((y) => zone || !y.hand);
    if (!ok && x) D.toast(x.hand ? x.name + ': its scheduled task is saved only on your computer. Change its time there, in the Claude app, under Scheduled.' : 'Saved. The time of a scheduled task did not change with it. ' + D.whyNot(x.r, x.e, true) + ' Then open "When Claude collects" and press Save.', null, true);
    return ok;
  }).catch((e) => { console.error(e); return false; }));
  D.saveTimes = async function (t, only) { /* only: note them, and leave Claude's tasks as they are */
    const c = { auto: t.auto, days: t.days.slice(), at: t.at };
    await D.act.saveWs({ collect: Object.assign(c, { words: D.timesWords(c), cloud: D.cronOf(c), computer: D.cronOf(c, true) }) }, '');
    return only || S.mode !== 'claude' || D.ownProcedure() || D.preview() ? true : D.applyTimes(true);
  };

  /* ---------- collect now, every account from one button ---------- */
  const ms = (v) => { const t = Date.parse(v || ''); return isFinite(t) ? t : 0; };
  /* the last run on the computer, when it began after Collect now moved its task: then nothing waits any more, also when that run failed */
  const ranSince = (t0) => { const c = D.runOf && D.runOf('computer'); return !!c && (c.status === 'running' || c.status === 'done' || c.status === 'failed') && Math.max(ms(c.started_at), ms(c.finished_at)) > t0 - 6e4 ? c.status : ''; };
  /* how long a moved start is waited for: after that the computer is off, and the usual time goes back */
  const WAIT = 20 * 6e4, LATE = 3 * 6e4;
  let busy = false; const soon = () => { const w = S.app && S.app.work_now; return w && Date.parse(w.at) > Date.now() - WAIT && !ranSince(Date.parse(w.at)) ? w : null; };
  D.workSoon = soon; D.workMissed = () => { const t = ms(S.app && S.app.work_missed); return t && !soon() && !ranSince(t) ? t : 0; };
  /* Only a run that starts by its schedule reaches the computer. So "now" means: move its task to two minutes from now, and put the usual time
     back once it has run (the run does that itself; settle() does it when the run could not) */
  const kickWork = async () => {
    const id = app('work_trigger_id'), back = (S.app.work_now && S.app.work_now.back) || app('work_cron'); if (!isId(id) || !back) return 'hand'; const was = (S.app && S.app.work_now) || null, w = soon(); if (w && Date.now() < Date.parse(w.at) + LATE) return 'ok';
    const at = new Date(Math.ceil((Date.now() + 9e4) / 6e4) * 6e4), day = D.dow(D.dayOf(at.toISOString())), days = D.times().days;
    /* the usual time is noted before the task moves: without the note nothing would put it back */
    try { await saveApp({ work_now: { at: at.toISOString(), back }, work_missed: '' }); } catch (e) { console.error(e); return 'failed'; }
    const r = await D.askClaude('update_trigger', { trigger_id: id, cron_expression: cron(D.hmOf(at.toISOString()), days.includes(day) ? days : days.concat([day])), enabled: true }), e = D.lastErr;
    if (r !== 'ok' && r !== 'unsure') { try { await saveApp({ work_now: was }); } catch (x) { /* settle() puts the usual time back, which it has already */ } }
    D.lastErr = e; return r;
  };
  let settling = false, notBefore = 0;
  const settle = async () => {
    const w = S.app && S.app.work_now, id = app('work_trigger_id'); if (!w || settling || Date.now() < notBefore || S.canWrite === false || !isId(id) || !S.mcp) return;
    const t0 = Date.parse(w.at), src = (S.review && S.review.sources) || {}, ran = ranSince(t0), read = ran === 'done' || ran === 'failed' || (!ran && D.pcAccounts().some((a) => src[a.id] && Date.parse(src[a.id].read_to || '') > t0 - 6e4)); if (!(read && Date.now() > t0 + 6e4) && Date.now() < t0 + WAIT) return;
    settling = true; const e = D.lastErr, r = await D.askClaude('update_trigger', !w.back || w.back === 'off' ? { trigger_id: id, enabled: false } : { trigger_id: id, cron_expression: w.back, enabled: true }); D.lastErr = e;
    if (r === 'ok') { try { await saveApp({ work_now: null, work_missed: read ? '' : w.at }); D.tickProg(); } catch (x) { notBefore = Date.now() + 5 * 6e4; } settling = false; }
    /* asked again later, unless the answer was no: then the next visit tries */
    else if (r !== 'refused' && r !== 'gone') { notBefore = Date.now() + 5 * 6e4; settling = false; }
  };
  /* the cloud task that was switched on for one start and did not go off again: tried until it is off */
  let offing = false; const idle = () => S.app.cron === 'off' || (!app('cron') && !D.times().auto && !D.ownProcedure()); /* switched off, or made switched off from the start because the owner wanted no times */
  D.putOff = async (now) => {
    if (!S.app || !S.app.left_on || !idle() || offing || (busy && !now) || S.canWrite === false || !S.mcp) return; offing = true; const e = D.lastErr, r = await D.askClaude('update_trigger', { trigger_id: app('trigger_id'), enabled: false }); if (!now) D.lastErr = e;
    if (r === 'ok') { try { await saveApp({ left_on: '' }); } catch (x) { /* later */ } offing = false; D.tickProg(); } else if (r !== 'refused' || now) offing = false; return r;
  };
  D.onData(() => { if (S.mode === 'claude' && S.app && S.app.work_now) settle(); }); setInterval(() => { if (S.mode !== 'claude' || !S.app) return; if (S.app.work_now) settle(); if (S.app.left_on) D.putOff(); }, 6e4);
  /* Start a task's run now. One that is switched off is on for that moment only. A task that starts a new chat at each run refuses added text,
     so only a tracker with a procedure of its own sends it, and sends the start again without it when Claude says so */
  D.fireTask = async function (id, text) {
    const off = app('trigger_id') === id && idle(); if (off) { const r0 = await D.askClaude('update_trigger', { trigger_id: id, enabled: true }); if (r0 !== 'ok') return r0; }
    let r = await D.askClaude('fire_trigger', D.ownProcedure() && text ? { trigger_id: id, text } : { trigger_id: id });
    if (r === 'failed' && D.ownProcedure() && text && D.lastErr.code === 'tool_error' && /text/i.test(D.lastErr.text)) r = await D.askClaude('fire_trigger', { trigger_id: id });
    const e = D.lastErr; if (off && await D.askClaude('update_trigger', { trigger_id: id, enabled: false }) !== 'ok' && await D.askClaude('update_trigger', { trigger_id: id, enabled: false }) !== 'ok') { try { await saveApp({ left_on: D.nowISO() }); } catch (x) { console.error(x); } }
    D.lastErr = e; return r;
  };
  const put = async (patch) => { try { await D.db.update('meta/refresh', patch); } catch (e) { if (S.refresh) throw e; await D.db.set('meta/refresh', patch); } };
  /* A request on the page, taken back when nothing started. The run finds the note and "first" there. Only the page's own fields are written:
     the run on the computer may be writing its own at the same moment */
  D.startCloud = async function (text, note, first) {
    const own = D.ownProcedure(), none = !S.refresh, prev = S.refresh || {}, was = (prev.runs && prev.runs.cloud) || null, at = D.nowISO(), blank = { requested_at: '', started_at: '', finished_at: '', at: '', pct: 0, progress: '', note: '' };
    const doc = { status: 'requested', requested_at: at, started_at: '', finished_at: '', note: note || '', scope: 'cloud', progress: '' }; if (!own) Object.assign(doc, { first: !!first, runs: { cloud: Object.assign({}, blank, { status: 'requested', requested_at: at }) } });
    D.lastErr = null; D.fired = ''; try { await put(doc); } catch (e) { return 'failed'; }
    const r = await D.fireTask(app('trigger_id'), 'On-demand refresh requested from the tracker at ' + D.hmOf(at) + ' (' + D.tz + '). ' + text + (note ? ' Note from ' + (S.ws.owner || 'the owner') + ': ' + note : ''));
    if (r === 'ok') { D.fired = at; return r; }
    /* it may be on its way after all: the request stays, and says so by itself when nothing comes */
    if (r === 'unsure') return r;
    let now = S.refresh; try { now = await D.db.get('meta/refresh'); } catch (e) { /* what the page knows */ } now = now || {}; if (now.status && now.status !== 'requested') return r; if (none && !(now.runs && now.runs.computer)) { try { await D.db.del('meta/refresh'); } catch (e) { /* leave it */ } return r; }
    const back = {}; for (const k of Object.keys(doc)) if (k !== 'runs') back[k] = prev[k] === undefined ? (k === 'first' ? false : '') : prev[k]; if (!own) back.runs = { cloud: Object.assign({}, blank, was || { status: '' }) };
    try { await put(back); } catch (e) { /* leave it */ } return r;
  };
  /* only: 'computer' starts the work mail alone */
  D.collectNow = async function (note, first, only) {
    if (busy) { D.toast('DueDesk is still waiting for Claude to answer. If Claude asks for permission, allow it. If you see no question, reload this page.'); return false; } if (S.canWrite === false) { D.toast('This tracker is read-only for you, so it cannot start a collection.', null, true); return false; }
    const c = D.collecting(); if (c === 'wait') { D.nextStep(); return false; } if (c === 'start' && !first) { D.startDialog(); return false; }
    busy = true; D.lastErr = null; D.startNo = null; try {
      const pc = D.pcAccounts(), names = D.names(pc), cloud = only !== 'computer' && needsCloud() && isId(app('trigger_id')), going = cloud && D.cloudBusy(), here = pc.length && D.workOn(), pcBusy = here && D.runs().some((x) => x.scope === 'computer' && x.k === 'run');
      let r = 'none', w = 'none', e = null; if (cloud && !going) { r = await D.startCloud(first ? 'This is the first collection, and the cloud run: follow the part "The first run".' : 'Collect now. This is the cloud run: read every account that it is given.', note, !!first); e = D.lastErr; }
      const no = r === 'ok' || r === 'none' ? '' : D.whyNot(r, e); if (no) D.startNo = { at: Date.now(), r, text: no };
      /* after "no", or without the connection, a second question would only get the same answer */
      if (here && !pcBusy && !(first && no) && !(no && e && (NO_LINK.test(e.code) || /^(approval_required|cancelled|not_in_manifest|not_granted|capability_|held_export)/.test(e.code)))) { D.lastErr = null; w = await kickWork(); }
      const wait2 = w === 'ok' ? names + ' will start in about 2 minutes, when your computer is on and the Claude app is open there.' : pcBusy ? names + (pc.length > 1 ? ' are' : ' is') + ' being read now.' : '';
      if (first) return !no; if (no) { D.toast(no + (wait2 ? ' ' + wait2 : ''), null, true); return false; }
      const lead = r === 'ok' ? 'Started.' : going ? 'Claude is already collecting.' : '';
      if (w === 'none' || w === 'ok') { if (r === 'none' && !going && !here && pc.length) { D.accountHow(pc[0]); return true; } D.toast([lead || (w === 'ok' ? 'Started.' : ''), wait2 || 'New tasks show up here ' + (going ? 'by themselves.' : 'in a few minutes.')].filter(Boolean).join(' ')); return true; }
      D.workNow(r === 'ok' || going, w === 'hand' ? '' : D.whyNot(w)); return true;
    } finally { busy = false; D.tickProg(); D.render(); D.redrawDlg(); }
  };

  /* ---------- choosing the time ---------- */
  D.timesPick = function (t, redraw) {
    const kind = (on, b, s) => h('button', { type: 'button', id: on ? 'tm-auto' : 'tm-hand', 'aria-pressed': String(t.auto === on), on: { click: () => { t.auto = on; redraw(on ? 'tm-auto' : 'tm-hand'); } } }, h('b', { text: b }), h('span', { text: s }));
    return h('div', { class: 'tm' }, h('div', { class: 'pick' }, kind(true, 'By itself, at a set time', 'You can still press Collect now whenever you like.'), kind(false, 'Only when I ask', 'Nothing runs until you press Collect now.')),
      !t.auto ? null : h('div', { class: 'tm-b' }, h('div', { class: 'fl' }, 'Days', h('div', { class: 'wdays' }, ORDER.map((d) => h('button', { type: 'button', class: 'st', id: 'tm-d' + d, 'aria-pressed': String(t.days.includes(d)), 'aria-label': D.DOWL[d], on: { click: () => { const n = t.days.includes(d) ? t.days.filter((x) => x !== d) : t.days.concat([d]); if (n.length) t.days = n; redraw('tm-d' + d); } } }, D.DOW[d].slice(0, 2))))),
        h('label', { class: 'fl' }, 'Tasks ready at', h('input', { type: 'time', class: 'in', id: 'tm-at', value: t.at, required: '', 'aria-label': 'Time', on: { input: (ev) => { if (HM.test(ev.target.value)) { t.at = ev.target.value; const w = document.getElementById('tm-w'); if (w) w.textContent = D.timesWords(t) + ', ' + D.tz.replace(/_/g, ' ') + ' time.'; } } } }))),
      h('p', { class: 'fh', id: 'tm-w', text: D.timesWords(t) + (t.auto ? ', ' + D.tz.replace(/_/g, ' ') + ' time.' : '.') }));
  };
  D.timesSentence = () => { const t = D.times(); return t.auto ? 'Set my DueDesk collection to ' + D.lcFirst(D.dayWords(t.days)) + ' at ' + t.at + '.' : 'Pause my DueDesk collection. I will ask for it myself.'; };
  D.lcFirst = (s) => (/^(Every|Weekdays|Weekends|Only)/.test(s) ? s[0].toLowerCase() + s.slice(1) : s);
  D.timesDialog = function () {
    const t = D.times(); let state = '';
    D.dialog(function build(box, close) { box.textContent = '';
      const redraw = (id) => { build(box, close); const e = document.getElementById(id); if (e) e.focus(); }, pc = D.pcAccounts();
      const save = async () => { if (state === 'busy') return; state = 'busy'; redraw('tm-save'); const ok = await D.saveTimes(t); if (ok) { close(); D.toast(D.workOn() || app('trigger_id') ? 'Saved. ' + D.timesWords(t) + '.' : 'Saved.'); D.render(); D.redrawDlg(); } else { state = 'no'; if (document.contains(box)) redraw('say-times'); } };
      box.append(h('div', { class: 'dlg-h' }, h('h2', { text: 'When should Claude collect?' }), h('button', { type: 'button', class: 'btn gh ico', 'aria-label': 'Close', on: { click: close } }, ic('x'))),
        h('div', { class: 'dlg-b' }, D.timesPick(t, redraw), pc.length && t.auto ? h('p', { class: 'set-p3', text: D.names(pc) + ': that computer must be on, with the Claude app open. If it was off, the mail is read as soon as you open the app.' }) : null,
          state !== 'no' ? null : h('div', { class: 'note-c hint', id: 'tm-no' }, h('small', { text: 'Saved here, one step left' }), D.timesNo.map((x) => h('p', { text: x.hand ? x.name + ': its scheduled task is saved only on your computer, so this page cannot change its time. Change it there, in the Claude app, under Scheduled. Or press Link it, under Settings, Accounts: then this page can.' : x.name + ': ' + D.whyNot(x.r, x.e, true) })), D.timesNo.some((x) => !x.hand) || !D.timesNo.length ? ['Send this in the chat with Claude, and it does it:', D.say(D.timesSentence(), 'say-times')] : null)),
        h('div', { class: 'dlg-f' }, D.btn(state === 'no' ? 'Close' : 'Cancel', close), state === 'no' ? null : D.btn(state === 'busy' ? 'Saving' : 'Save', save, { cls: 'pr', id: 'tm-save' })));
    });
  };

  /* ---------- the start: connect what is not connected, then one button ---------- */
  D.connectList = function (accounts) {
    const have = arr(S.app && S.app.connectors).map((x) => D.lc(x)), on = accounts.filter((a) => a.on !== false), seen = {};
    const row = (a) => { const con = D.CON[a.prov], twin = con && seen[con]; if (con) seen[con] = 1; const ready = con && !twin && have.includes(D.lc(con)), icon = (D.ACC_KINDS.find((k) => k[0] === a.kind) || [0, 0, 'mail'])[2];
      const st = a.via === 'computer' ? ['next', 'Next, on your computer'] : !con ? ['find', a.address ? 'Claude finds out' : 'No address yet'] : ready ? ['ok', con + ' is connected'] : ['go', twin ? 'Add another account' : 'Connect ' + con];
      return h('div', { class: 'cn', 'data-cn': a.id, 'data-st': st[0] }, ic(icon), h('div', null, h('b', { text: a.label }), a.address ? h('span', { text: a.address }) : null), st[0] === 'go' ? h('a', { class: 'btn sm', href: D.CONNECTORS, target: '_blank', rel: 'noopener' }, ic('out', 'sm'), h('span', { text: st[1] })) : h('span', { class: 'cn-s ' + st[0] }, st[0] === 'ok' ? ic('check', 'sm') : null, st[1])); };
    const rows = on.map(row), go = rows.some((r) => r.getAttribute('data-st') === 'go');
    return [rows.length ? h('div', { class: 'cns' }, rows) : null, go ? h('p', { class: 'fh', text: 'Each button opens Claude\'s own page. Press Connect next to that name and sign in with your normal password. No Connect button next to it any more? Then it is connected already.' }) : null];
  };
  D.START_NOTE = 'Claude may ask once whether DueDesk may use "Claude Code Remote". That is what starts your collections. Approve it.';
  /* after the first questions, or from the reminder on Today */
  D.begin = async function () {
    const timed = await D.applyTimes(), went = timed && await D.collectNow('', true); if (!went) { const n = D.startNo ? D.startNo.text : D.timesNo[0] ? D.whyNot(D.timesNo[0].r, D.timesNo[0].e) : ''; D.nextStep(true, n); return; }
    const pc = D.pcAccounts().filter((a) => D.pcUnlinked(a)), t = D.times(), cloud = needsCloud(); if (!cloud) { D.accountHow(pc[0] || D.pcAccounts()[0]); return; }
    D.dialog((box, close) => { box.append(h('div', { class: 'dlg-h' }, h('h2', { text: 'Claude is reading your mail' }), h('button', { type: 'button', class: 'btn gh ico', 'aria-label': 'Close', on: { click: close } }, ic('x'))),
      h('div', { class: 'dlg-b' }, h('p', { text: 'The first time takes 10 to 30 minutes. Your tasks then appear here by themselves. You can close this page meanwhile.' }), h('p', { text: 'After that: ' + D.lcFirst(D.timesWords(t)) + '. "Collect now" is always there too, under Settings, Accounts.' }),
        pc.length ? h('div', { class: 'note-c hint', id: 'begin-pc' }, h('small', { text: 'One mailbox is left' }), pc[0].label + ' is on a mail server that only your computer reaches. Connecting it takes three minutes.') : null),
      h('div', { class: 'dlg-f' }, D.btn('Show me around', () => { close(); D.tour(); }, { cls: pc.length ? 'gh' : 'pr', icon: 'target' }), pc.length ? D.btn('Connect ' + pc[0].label, () => { close(); D.accountHow(pc[0]); }, { cls: 'pr', icon: 'link', id: 'begin-connect' }) : null)); });
  };
  D.startDialog = function () {
    const t = D.times();
    D.dialog(function build(box, close) { box.textContent = ''; const redraw = (id) => { build(box, close); const e = document.getElementById(id); if (e) e.focus(); };
      box.append(h('div', { class: 'dlg-h' }, h('h2', { text: 'Start collecting' }), h('button', { type: 'button', class: 'btn gh ico', 'aria-label': 'Close', on: { click: close } }, ic('x'))),
        h('div', { class: 'dlg-b' }, D.connectList(D.accounts()), t.set ? null : D.timesPick(t, redraw), h('p', { class: 'set-p3', text: D.START_NOTE })),
        h('div', { class: 'dlg-f' }, D.btn('Not now', close, { cls: 'gh' }), D.btn('Start collecting', async () => { if (!t.set) await D.saveTimes(t); close(); D.begin(); }, { cls: 'pr', icon: 'bolt', id: 'start-go' })));
    }, 'dlg lg');
  };
})();
