/* DueDesk collecting, inside Claude: the days and the time the owner chose, the scheduled tasks that keep to them, and the button that
   collects at once. Claude makes the tasks (claude-setup/START HERE.md). This page may do two things with them: start one, and change its time.
   config/workspace.collect   { auto, days, at } is the owner's choice; { words, cloud, computer } is the same choice as Claude's tools take it
   config/app                 trigger_id, cron, schedule and work_trigger_id, work_cron, work_schedule: the tasks, and the times they really have
                              cron '' = never had a time, 'off' = switched off; work_now = { at, back } while the work mail task was moved to right now */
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
  /* 'ok', 'refused' (the owner or Claude said no), 'gone' (the task was deleted) or 'silent' (no answer after three tries) */
  D.askClaude = async function (tool, args) {
    if (!(await mcp())) return 'refused';
    D.lastErr = null;
    for (let i = 0; i < 2; i++) { try { await S.mcp.callTool(REMOTE, tool, args, { cache: false }); D.lastErr = null; return 'ok'; } catch (e) { const code = String((e && e.code) || ''), m = code + ' ' + String((e && e.message) || e || ''); D.lastErr = { code, text: String((e && e.message) || e || '').replace(/\s+/g, ' ').slice(0, 320), tool }; console.error('DueDesk', tool, m); if (/^(needs_reauth|server_not_connected|selection_required|server_not_found)$/.test(code)) return 'silent'; if (/^(approval_required|not_in_manifest|blocked_by_policy|not_granted|cancelled)$/.test(code)) return 'refused'; if (/denied|refus|not allowed|forbidden|reject|unauthori|not connected|permission|invalid/i.test(m)) return 'refused'; if (/not.?found|no such|does not exist/i.test(m)) return 'gone'; /* starting twice is worse than not starting: only a call that surely never ran is tried again */ if (code !== 'rate_limited' || i) return 'silent'; await new Promise((r) => setTimeout(r, Math.min((e && e.retryAfterMs) || 5000, 30000))); } }
    return 'silent';
  };
  const cloudOnes = () => D.accounts().filter((a) => a.via !== 'computer' && a.on !== false), needsCloud = () => cloudOnes().length > 0 || !D.pcAccounts().length;
  /* give the tasks the chosen time. Returns true when each task that exists has it */
  /* give the tasks the chosen time. Returns true when each task that exists has it. D.timesNo says which one did not, and why.
     force (the owner pressed Save): send the time even when config/app says the task has it already, since that record can be out of date */
  D.timesNo = [];
  D.applyTimes = async function (force) {
    const t = D.times(), patch = {}; let ok = true; D.timesNo = [];
    for (const [id, f, words, used, pc] of [[app('trigger_id'), 'cron', 'schedule', needsCloud(), false], [app('work_trigger_id'), 'work_cron', 'work_schedule', true, true]]) {
      if (!id) continue; const have = S.app[f], want = t.auto && used ? D.cronOf(t, pc) : have === '' ? '' : 'off', name = pc ? D.pcAccounts().map((a) => a.label).join(' and ') || 'Work mail' : 'The cloud collection';
      if (have === want && !(force && want && isId(id))) { if (app(words) !== (want ? D.timesWords(t) : '')) patch[words] = want ? D.timesWords(t) : ''; continue; }
      if (!want) continue;
      /* a task made by hand on the computer: no page reaches it. The others still get their time */
      if (!isId(id)) { ok = false; D.timesNo.push({ name, hand: true }); continue; }
      if (await D.askClaude('update_trigger', want === 'off' ? { trigger_id: id, enabled: false } : { trigger_id: id, cron_expression: want, enabled: true }) !== 'ok') { ok = false; D.timesNo.push({ name, why: D.lastErr ? D.lastErr.text || D.lastErr.code : '' }); continue; }
      patch[f] = want; patch[words] = D.timesWords(t); if (pc && S.app.work_now) patch.work_now = null;
    }
    if (Object.keys(patch).length) { try { await saveApp(patch); } catch (e) { ok = false; D.timesNo.push({ name: 'DueDesk', why: 'the new time could not be saved on this page' }); } }
    return ok;
  };
  D.saveTimes = async function (t) {
    const c = { auto: t.auto, days: t.days.slice(), at: t.at };
    await D.act.saveWs({ collect: Object.assign(c, { words: D.timesWords(c), cloud: D.cronOf(c), computer: D.cronOf(c, true) }) }, '');
    return S.mode !== 'claude' || D.ownProcedure() || D.preview() ? true : D.applyTimes(true);
  };

  /* ---------- collect now, every account from one button ---------- */
  let busy = false; const soon = () => { const w = S.app && S.app.work_now; return w && Date.parse(w.at) > Date.now() - 10 * 6e4 ? w : null; };
  D.workSoon = soon;
  /* Only a run that starts by its schedule reaches the computer. So "now" means: move its task to two minutes from now, and put the usual time
     back once it has run (the run does that itself; settle() does it when the run could not) */
  const kickWork = async () => {
    const id = app('work_trigger_id'), back = (S.app.work_now && S.app.work_now.back) || app('work_cron'); if (!isId(id) || !back) return 'hand'; if (soon()) return 'ok';
    const at = new Date(Math.ceil((Date.now() + 9e4) / 6e4) * 6e4), day = D.dow(D.dayOf(at.toISOString())), days = D.times().days, r = await D.askClaude('update_trigger', { trigger_id: id, cron_expression: cron(D.hmOf(at.toISOString()), days.includes(day) ? days : days.concat([day])), enabled: true });
    if (r === 'ok') await saveApp({ work_now: { at: at.toISOString(), back } }); return r;
  };
  let settling = false;
  const settle = async () => {
    const w = S.app && S.app.work_now, id = app('work_trigger_id'); if (!w || settling || S.canWrite === false || !isId(id) || !S.mcp) return;
    const t0 = Date.parse(w.at), src = (S.review && S.review.sources) || {}, read = D.pcAccounts().some((a) => src[a.id] && Date.parse(src[a.id].read_to || '') > t0 - 6e4); if (!(read && Date.now() > t0 + 6e4) && Date.now() < t0 + 20 * 36e5) return;
    settling = true; if (await D.askClaude('update_trigger', !w.back || w.back === 'off' ? { trigger_id: id, enabled: false } : { trigger_id: id, cron_expression: w.back, enabled: true }) === 'ok') { try { await saveApp({ work_now: null }); settling = false; } catch (e) { /* the next visit tries again */ } }
  };
  D.onData(() => { if (S.mode === 'claude' && S.app && S.app.work_now) settle(); }); setInterval(() => { if (S.mode === 'claude' && S.app && S.app.work_now) settle(); }, 6e4);
  /* start a task's run now. One that is switched off is on for that moment only */
  D.fireTask = async function (id, text) { const off = app('trigger_id') === id && S.app.cron === 'off'; if (off && await D.askClaude('update_trigger', { trigger_id: id, enabled: true }) !== 'ok') return 'refused'; const r = await D.askClaude('fire_trigger', D.ownProcedure() ? { trigger_id: id, text } : { trigger_id: id }); if (off) await D.askClaude('update_trigger', { trigger_id: id, enabled: false }); return r; };
  /* a request on the page, taken back when nothing started */
  D.startCloud = async function (text, note, first) {
    const prev = S.refresh, at = D.nowISO(); D.lastErr = null; try { await D.db.set('meta/refresh', { status: 'requested', requested_at: at, started_at: '', finished_at: '', note: note || '', first: !!first, scope: 'cloud', progress: '', runs: Object.assign({}, (prev && prev.runs) || {}, { cloud: { status: 'requested', requested_at: at } }) }); } catch (e) { return 'silent'; }
    const r = await D.fireTask(app('trigger_id'), 'On-demand refresh requested from the tracker at ' + D.hmOf(at) + ' (' + D.tz + '). ' + text + (note ? ' Note from ' + (S.ws.owner || 'the owner') + ': ' + note : ''));
    if (r !== 'ok') { try { if (prev) await D.db.set('meta/refresh', prev); else await D.db.del('meta/refresh'); } catch (e) { /* leave it */ } } return r;
  };
  D.NO_START = { get refused() { const e = D.lastErr; return 'Claude did not let this page start it. Approve "Claude Code Remote" when Claude asks, then try again.' + (e && e.code ? ' (Reason: ' + e.code + ')' : ''); }, get silent() { const e = D.lastErr; if (!e) return 'DueDesk could not save the request, so nothing was started. Reload the page and try again.'; if (/^(needs_reauth|server_not_connected|selection_required|server_not_found)$/.test(e.code)) return 'Claude Code Remote is not connected for this page. Open claude.ai/customize/connectors, connect it, then reload this page. (Reason: ' + e.code + ')'; if (e.code === 'tool_error' || e.code === 'rate_limited') return 'The cloud collection was not started, because Claude answered with a problem. Send a picture of this message to the chat with Claude. (Reason: ' + (e.text || e.code) + ')'; return 'It is not certain that the collection started. Wait a few minutes before you try again. (Reason: ' + (e.code || 'unknown') + (e.text ? ', ' + e.text : '') + ')'; }, gone: 'The scheduled task is no longer there. Go to the chat with Claude and send: continue. Claude makes it again.' };
  D.collectNow = async function (note, first) {
    if (busy) { D.toast('DueDesk is still waiting for Claude to answer. If Claude asks for permission, allow it. If you see no question, reload this page.'); return false; } if (S.canWrite === false) { D.toast('This tracker is read-only for you, so it cannot start a collection.', null, true); return false; }
    const c = D.collecting(); if (c === 'wait') { D.nextStep(); return false; } if (c === 'start' && !first) { D.startDialog(); return false; }
    busy = true; try {
      const pc = D.pcAccounts(), cloud = needsCloud() && isId(app('trigger_id')); if (cloud && D.cloudBusy()) { D.toast('Claude is already collecting. New tasks show up here by themselves.'); if (!D.workOn()) return true; }
      let r = 'none', w = 'none'; if (cloud && !D.cloudBusy()) r = await D.startCloud(first ? 'This is the first collection, and the cloud run: follow the part "The first run".' : 'Collect now. This is the cloud run: read every account that it is given.', note, !!first);
      const no = D.NO_START[r]; if (D.workOn() && pc.length && (!first || !no)) w = await kickWork();
      if (first) return r === 'ok' || r === 'none'; if (no) { D.toast(no + (w === 'ok' ? ' ' + pc.map((a) => a.label).join(' and ') + ' will start in about 2 minutes.' : ''), null, true); return false; }
      if (w === 'none') { if (r === 'ok') D.toast('Started. New tasks show up here in a few minutes.'); else if (pc.length) D.accountHow(pc[0]); return true; }
      if (w !== 'ok') { const e = D.lastErr; if (e && e.tool === 'update_trigger') D.toast((r === 'ok' ? 'The cloud collection started. ' : '') + pc.map((a) => a.label).join(' and ') + ' could not be started from here. (Reason: ' + (e.text || e.code) + ')', null, true); D.workNow(r === 'ok'); return true; } const names = pc.map((a) => a.label).join(', ');
      D.toast('Started. ' + names + ' follows in about 2 minutes, when your computer is on and the Claude app is open there.'); return true;
    } finally { busy = false; D.render(); D.redrawDlg(); }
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
        h('div', { class: 'dlg-b' }, D.timesPick(t, redraw), pc.length && t.auto ? h('p', { class: 'set-p3', text: pc.map((a) => a.label).join(', ') + ': that computer must be on, with the Claude app open. If it was off, the mail is read as soon as you open the app.' }) : null,
          state !== 'no' ? null : h('div', { class: 'note-c hint', id: 'tm-no' }, h('small', { text: 'Saved here, one step left' }), D.timesNo.map((x) => h('p', { text: x.hand ? x.name + ': its scheduled task is saved only on your computer, so this page cannot change its time. Change it in the Claude app there (Scheduled), or link it: Settings, Accounts, How to connect.' : x.name + ' still has its old time. ' + (x.why ? 'Reason: ' + x.why + '.' : '') })), D.timesNo.some((x) => !x.hand) || !D.timesNo.length ? ['Send this in the chat with Claude, and it does it:', D.say(D.timesSentence(), 'say-times')] : null)),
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
    return [rows.length ? h('div', { class: 'cns' }, rows) : null, go ? h('p', { class: 'fh', text: 'Each button opens Claude\'s own page. Press Connect next to that name and sign in with your normal password. If it already says Connected, you are done there.' }) : null];
  };
  D.START_NOTE = 'Claude may ask once whether DueDesk may use "Claude Code Remote". That is what starts your collections. Approve it.';
  /* after the first questions, or from the reminder on Today */
  D.begin = async function () {
    const timed = await D.applyTimes(), went = timed && await D.collectNow('', true); if (!went) { D.nextStep(true); return; }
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
