/* DueDesk dialogs and services: forms, command palette, sources and refresh, backup, install, first run, routines engine. */
(function () {
  'use strict';
  const D = window.D, S = D.store, ui = D.ui, P = D.prefs, { h, ic, clean, arr, plural } = D;

  const field = (label, node, hint) => h('label', { class: 'fl' }, label, node, hint ? h('span', { style: 'font-weight:400;color:var(--ink-4);font-size:var(--fs-xs)', text: hint }) : null);
  const inp = (id, o) => h('input', Object.assign({ type: 'text', class: 'in', id }, o || {}));
  const val = (id) => { const e = document.getElementById(id); return e ? (e.type === 'checkbox' ? e.checked : clean(e.value)) : ''; };
  const head = (title, close) => h('div', { class: 'dlg-h' }, h('h2', { text: title }), h('button', { type: 'button', class: 'btn gh ico', 'aria-label': 'Close', on: { click: close } }, ic('x')));
  const submitOn = (box, fn) => box.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && (ev.metaKey || ev.ctrlKey || (ev.target.tagName === 'INPUT' && ev.target.type !== 'date' && ev.target.type !== 'time'))) { ev.preventDefault(); fn(); } });
  const spaceOpts = () => S.spaces.map((s) => s.id), catOpts = () => [['', 'Choose for me']].concat(S.catNames.map((c) => [c, c]));

  /* ---------- new task ---------- */
  D.newTask = function (pre) {
    pre = pre || {};
    D.dialog((box, close) => {
      /* what the title says beside the name of the task. A day that was picked below wins over one in the title */
      let sent = false; const read = () => { const p = D.parseLine(val('nt-title'), { task: true, cats: S.catNames, spaces: spaceOpts(), noDate: !!val('nt-due') }); return p.title && p.found.length ? p : null; }, seen = h('div', { class: 'parse', id: 'nt-parse', hidden: '' });
      const show = () => { const p = read(); seen.hidden = !p; seen.textContent = ''; if (p) D.put(seen, ['Understood:', p.found.map((x) => h('span', { text: x })), 'Title: ' + p.title]); };
      const go = () => {
        if (sent) return;
        let title = val('nt-title'); if (!title) { D.toast('Give the task a title.', null, true); D.$('#nt-title').focus(); return; }
        const f = { title, due: val('nt-due'), opens: val('nt-open'), priority: val('nt-pri') || 'Normal', area: val('nt-space'), kind: val('nt-kind') || 'action', who: val('nt-who'), next: val('nt-next') };
        { const q = read(); if (q) { f.title = q.title; if (q.due) f.due = q.due; if (q.priority) f.priority = q.priority; if (q.cat) f.cat = q.cat; if (q.space) f.area = q.space; if (q.opens && !f.opens) f.opens = q.opens; } }
        if (val('nt-cat')) f.cat = val('nt-cat');
        const note = val('nt-note'); if (note) f.log = [{ d: D.nowISO(), t: note, by: 'me' }];
        sent = true; close(); D.act.addTask(f);
      };
      box.append(head('New task', close), h('div', { class: 'dlg-b' },
        field('Title', inp('nt-title', { 'data-focus': '1', value: pre.title || '', placeholder: 'What needs doing', maxlength: '200', autocomplete: 'off' }), 'Dates typed here are understood too, for example "Submit the return fri !high".'), seen,
        h('div', { class: 'g3' }, field('Due', D.dateField('nt-due', pre.due || (P.newDue === 'today' ? D.TODAY : P.newDue === 'tomorrow' ? D.addDays(D.TODAY, 1) : ''), { aria: 'Due date' })), field('Start', D.dateField('nt-open', pre.opens, { aria: 'Start date', none: 'Now' }), 'Hidden until then.'), field('Priority', D.select(D.PRI, pre.priority || (D.PR[P.newPri] != null ? P.newPri : 'Normal'), () => {}, { id: 'nt-pri' }))),
        h('div', { class: 'g3' }, field('Category', D.select(catOpts(), pre.cat || '', () => {}, { id: 'nt-cat' })), S.spaces.length ? field('Space', D.select(spaceOpts(), pre.area || (ui.space !== 'All' ? ui.space : spaceOpts()[0]), () => {}, { id: 'nt-space' })) : null, field('Type', D.select([['action', 'To do'], ['reply', 'Reply owed'], ['waiting', 'Waiting on someone']], pre.kind || 'action', () => {}, { id: 'nt-kind' }))),
        h('div', { class: 'g2' }, field('Person', inp('nt-who', { placeholder: 'Who it is with or for', maxlength: '80' })), field('Next step', inp('nt-next', { placeholder: 'The very next action', maxlength: '160' }))),
        field('Note', h('textarea', { class: 'in', id: 'nt-note', rows: '2', maxlength: '600' }))),
        h('div', { class: 'dlg-f' }, h('span', { class: 'sp', text: 'Ctrl + Enter saves' }), D.btn('Cancel', close), D.btn('Add task', go, { cls: 'pr' })));
      submitOn(box, go); box.addEventListener('input', show); box.addEventListener('click', () => setTimeout(show, 0)); show();
    });
  };

  /* ---------- new event ---------- */
  D.newEvent = function (date) {
    D.dialog((box, close) => {
      const go = () => {
        const title = val('ne-title'), d = val('ne-date'), st = val('ne-start'), en = val('ne-end'), link = val('ne-link');
        if (!title || !D.isYMD(d)) { D.toast('An event needs a title and a date.', null, true); return; }
        if (link && !/^https:\/\//.test(link)) { D.toast('The link must start with https://', null, true); return; }
        if (st && en && en <= st) { D.toast('The event ends before it starts. Check the times.', null, true); D.$('#ne-end').focus(); return; }
        close(); D.act.addEvent({ title, date: d, all_day: !st, start: st ? d + 'T' + st : d, end: st && en ? d + 'T' + en : '', where: val('ne-where'), link, area: val('ne-space'), kind: val('ne-kind') || 'event', note: val('ne-note') });
      };
      box.append(head('New event', close), h('div', { class: 'dlg-b' },
        field('Title', inp('ne-title', { 'data-focus': '1', maxlength: '200', autocomplete: 'off' })),
        h('div', { class: 'g3' }, field('Date', D.dateField('ne-date', date || D.TODAY, { aria: 'Event date', required: true })), field('Starts', inp('ne-start', { type: 'time' }), 'Leave empty for all day.'), field('Ends', inp('ne-end', { type: 'time' }))),
        h('div', { class: 'g2' }, field('Where', inp('ne-where', { maxlength: '120' })), field('Meeting link', inp('ne-link', { placeholder: 'https://', maxlength: '300', inputmode: 'url' }))),
        h('div', { class: 'g2' }, S.spaces.length ? field('Space', D.select(spaceOpts(), ui.space !== 'All' ? ui.space : spaceOpts()[0], () => {}, { id: 'ne-space' })) : null, field('Kind', D.select([['event', 'Event'], ['deadline', 'Deadline']], 'event', () => {}, { id: 'ne-kind' }))),
        field('Note', h('textarea', { class: 'in', id: 'ne-note', rows: '2', maxlength: '600' })),
        h('p', { style: 'color:var(--ink-4);font-size:var(--fs-xs)', text: 'Events you add here stay in DueDesk. They are not written to any outside calendar.' })),
        h('div', { class: 'dlg-f' }, D.btn('Cancel', close), D.btn('Add event', go, { cls: 'pr' })));
      submitOn(box, go);
    });
  };

  /* ---------- routines and rules ---------- */
  D.ruleDialog = function (i) {
    const cur = i >= 0 ? S.rules[i] : null;
    D.dialog((box, close) => {
      const go = () => { const t = clean(D.$('#rl-text').value); if (!t) { D.toast('Write the rule first.', null, true); return; } close(); const items = S.rules.slice(); if (cur) items[i] = Object.assign({}, cur, { text: t }); else items.push({ date: D.TODAY, text: t }); D.act.saveRules(items); };
      box.append(head(cur ? 'Edit rule' : 'New rule', close), h('div', { class: 'dlg-b' }, field('Rule, in your own words', h('textarea', { class: 'in', id: 'rl-text', rows: '4', maxlength: '500', 'data-focus': '1' }, cur ? cur.text : ''), 'Claude reads every active rule before it sorts your mail. One rule per sentence works best.')),
        h('div', { class: 'dlg-f' }, cur ? D.btn('Delete', () => { close(); D.act.saveRules(S.rules.filter((x, j) => j !== i)); }, { cls: 'gh dg', icon: 'trash' }) : null, h('span', { class: 'sp' }), D.btn('Cancel', close), D.btn('Save rule', go, { cls: 'pr' })));
    });
  };

  /* ---------- message Claude ---------- */
  D.tellDialog = function (prefill) {
    D.dialog((box, close) => {
      const go = () => { const e = D.$('#tl-text'), t = clean(e.value); if (!t) { D.toast('Write your message first.', null, true); e.focus(); return; } close(); D.act.tell(t); };
      const msgs = S.inbox.slice().sort((a, b) => String(b.at).localeCompare(String(a.at))).slice(0, 8);
      box.append(head('Tell Claude', close), h('div', { class: 'dlg-b' },
        D.preview() ? h('div', { class: 'note-c' }, h('small', { text: 'Preview copy' }), 'Messages written here stay in this preview. Use your live tracker to reach Claude until you switch over.') : null,
        field('Message', h('textarea', { class: 'in', id: 'tl-text', rows: '4', maxlength: '1500', 'data-focus': '1', placeholder: 'A correction, a question, or something to remember' }, prefill || ''), S.mode === 'claude' ? 'Claude reads this at the next refresh and answers here.' : 'It goes to Claude with the next file you save for it (Settings, Data and backup).'),
        msgs.length ? h('div', { class: 'pk-sec' }, h('h4', { text: 'Earlier messages' }), msgs.map((m) => h('div', { class: 'mref', style: 'cursor:default' }, h('div', { class: 'a' }, h('b', { text: m.status === 'done' || m.reply ? 'Answered' : 'Waiting for the next refresh' }), h('span', { class: 'num', text: D.shortD(D.dayOf(m.at)) + ' ' + D.hmOf(m.at) })), h('div', { class: 's', text: m.text }), m.reply ? h('div', { class: 'note-c hint', style: 'margin-top:6px' }, h('small', { text: 'Claude' }), m.reply) : h('div', null, h('button', { type: 'button', class: 'lk', style: 'padding-left:0', text: 'Withdraw', on: { click: () => { D.act.untell(m); close(); } } }))))) : null),
        h('div', { class: 'dlg-f' }, D.btn('Cancel', close), D.btn('Send', go, { cls: 'pr' })));
    });
  };

  /* ---------- saved views ---------- */
  D.saveViewDialog = function () {
    if (!D.filtCount() && ui.tab === 'tasks') { D.toast('Pick a slicer on the task list first, then save it as a view.'); return; }
    if (ui.tab !== 'tasks') { D.go('tasks'); D.toast('Slice the task list, then choose "Save view".'); return; }
    D.dialog((box, close) => {
      const f = ui.filt, guess = [f.due ? D.DUE_L[f.due] : '', f.pri.join(' and '), f.cat.join(' and '), f.who.join(' and '), f.kind.includes('waiting') ? 'Waiting' : ''].filter(Boolean).join(', ').slice(0, 32);
      const go = () => { const name = val('sv-name'); if (!name) return; const filt = JSON.parse(JSON.stringify(f)); filt.q = ''; const v = { id: D.uid('v'), name, filt, group: P.group, sort: P.sort, layout: P.layout, sub: P.sub.tasks, space: ui.space !== 'All' ? ui.space : '' }; close(); ui.view = v.id; D.act.saveWs({ views: arr(S.ws.views).concat([v]) }, 'View saved to the sidebar'); };
      box.append(head('Save this list as a view', close), h('div', { class: 'dlg-b' }, field('Name', inp('sv-name', { value: guess, maxlength: '32', 'data-focus': '1' }), 'Keeps the slicers, grouping, sorting and layout you see now.')), h('div', { class: 'dlg-f' }, D.btn('Cancel', close), D.btn('Save view', go, { cls: 'pr' })));
      submitOn(box, go);
    });
  };

  /* ---------- command palette ---------- */
  D.palette = function () {
    let q = '', kb = 0, items = [];
    const cmds = () => [['New task', 'plus', () => D.newTask()], ['New event', 'calendar', () => D.newEvent()], ['Tell Claude', 'chat', () => D.tellDialog()]]
      .concat(D.NAV.map((n) => ['Go to ' + n[1], n[2], () => D.go(n[0])]), [['Go to Settings', 'gear', () => D.openSetting('index')], ['Open the guide', 'help', () => D.go('guide')], ['Take the tour', 'target', () => D.tour()], ['Change the font', 'type', () => { D.openSetting('type'); }], ['Choose the slicers', 'sliders', () => { D.openSetting('slicers'); }], ['Choose how items open', 'window', () => { D.openSetting('layout'); }], ['Select several tasks', 'select', () => { D.savePrefs({ layout: 'list' }); P.sub.tasks = 'open'; ui.multi = new Set(); D.go('tasks'); ui.multi = new Set(); D.render(); }]],
        arr(S.ws.views).map((v) => ['View: ' + v.name, 'star', () => D.applyView(v)]),
        S.spaces.length > 1 ? [['Show everything', 'group', () => D.setSpace('All')]].concat(S.spaces.map((s) => ['Show only ' + s.id, 'group', () => D.setSpace(s.id)])) : [],
        [['Switch to ' + (D.isDark() ? 'light' : 'dark') + ' theme', 'moon', () => { D.savePrefs({ theme: D.isDark() ? 'light' : 'dark' }); D.applyLook(); D.render(); }], ['Use ' + (P.density === 'compact' ? 'comfortable' : 'compact') + ' rows', 'list', () => { D.savePrefs({ density: P.density === 'compact' ? 'roomy' : 'compact' }); D.applyLook(); D.render(); }],
          ['How tasks get in, and refresh', 'mail', () => D.syncDialog()], ['Import an update file', 'upload', () => D.pickImport()], ['Back up my data', 'save', () => D.backup()], ['Keyboard shortcuts', 'bolt', () => { D.openSetting('keys'); }]]).map((c) => ({ type: 'cmd', title: c[0], icon: c[1], run: c[2] }));
    D.dialog(function build(box, close) {
      const list = h('div', { class: 'pal-l', role: 'listbox', id: 'pal-list' });
      const fill = () => {
        const lq = D.lc(q).trim(), C = cmds().filter((c) => !lq || D.lc(c.title).includes(lq)), R = lq ? D.searchAll(q, 30) : [];
        items = (lq ? R.map((r) => ({ type: r.type, title: r.title, sub: r.sub, icon: r.type === 'task' ? 'tasks' : r.type === 'event' ? 'calendar' : r.type === 'mail' ? 'mail' : 'alert', run: () => { const tab = r.type === 'task' ? 'tasks' : r.type === 'event' ? 'events' : r.type === 'mail' ? 'mail' : 'alerts'; if (ui.tab !== tab && ui.tab !== 'today') D.go(tab); D.open(r.type, r.id); } })) : []).concat(C.slice(0, lq ? 6 : 40));
        if (lq) items.push({ type: 'cmd', title: 'Add task: ' + q.trim(), icon: 'plus', run: () => { const p = D.parseLine(q, { task: true, cats: S.catNames, spaces: S.spaces.map((s) => s.id) }); const f = { title: p.title || q.trim() }; if (p.due) f.due = p.due; if (p.opens) f.opens = p.opens; if (p.priority) f.priority = p.priority; if (p.cat) f.cat = p.cat; if (p.space) f.area = p.space; D.act.addTask(f); } });
        if (kb >= items.length) kb = Math.max(0, items.length - 1);
        list.textContent = ''; let lastType = '';
        items.forEach((it, i) => { const grp = it.type === 'cmd' ? 'Actions' : it.type === 'task' ? 'Tasks' : it.type === 'event' ? 'Events' : it.type === 'mail' ? 'Mail' : 'Alerts'; if (grp !== lastType) { list.append(h('h5', { text: grp })); lastType = grp; }
          list.append(h('button', { type: 'button', class: 'pal-i' + (i === kb ? ' kb' : ''), role: 'option', 'aria-selected': String(i === kb), on: { click: () => { close(); it.run(); }, pointermove: () => { if (kb !== i) { kb = i; D.$$('.pal-i', list).forEach((e, j) => e.classList.toggle('kb', j === kb)); } } } }, ic(it.icon, 'sm'), h('span', { class: 't' }, lq && it.type !== 'cmd' ? D.mark(it.title, q) : it.title), it.sub ? h('span', { class: 's', text: it.sub }) : h('span'))); });
        if (!items.length) list.append(h('p', { style: 'padding:22px;text-align:center;color:var(--ink-4)', text: 'Nothing found.' }));
      };
      const input = h('input', { type: 'text', id: 'pal-q', 'data-focus': '1', placeholder: 'Search tasks, mail and events, or type a command', 'aria-label': 'Search or run a command', autocomplete: 'off', 'aria-controls': 'pal-list', on: { input: (ev) => { q = ev.target.value; kb = 0; fill(); }, keydown: (ev) => {
        if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') { ev.preventDefault(); kb = (kb + (ev.key === 'ArrowDown' ? 1 : items.length - 1)) % Math.max(1, items.length); D.$$('.pal-i', list).forEach((e, j) => { e.classList.toggle('kb', j === kb); if (j === kb) e.scrollIntoView({ block: 'nearest' }); }); }
        else if (ev.key === 'Enter') { ev.preventDefault(); const it = items[kb]; if (it) { close(); it.run(); } } } } });
      box.append(h('div', { class: 'pal-in' }, ic('search'), input, h('kbd', { text: 'Esc' })), list); fill();
    }, 'pal');
  };

  /* ---------- sources, refresh ---------- */
  let refreshing = false;
  /* one button for every tracker: DueDesk's own way is in 58-collect. A tracker with a procedure of its own starts its cloud task as it always did */
  D.refresh = async function (note) {
    if (D.preview()) { D.toast('This is a preview copy. Refresh from your live tracker until you switch over.', null, true); return; }
    if (!D.ownProcedure()) { await D.collectNow(note); return; } if (refreshing) return;
    if (!clean(S.app && S.app.trigger_id)) { D.toast('No daily task is linked to this tracker, so there is nothing to start.', null, true); return; }
    if (!S.canWrite) { D.toast('This tracker is read-only for you, so it cannot start a refresh.', null, true); return; }
    refreshing = true; const r = await D.startCloud('MODE A. Scope: cloud only.', note); D.toast(r === 'ok' ? 'Refresh requested. This page updates when Claude finishes.' : D.whyNot(r), null, r !== 'ok'); refreshing = false; D.render(); D.redrawDlg();
  };
  /* what Collect now really reaches: a computer mailbox only when a task the page can start is linked to it */
  D.collectWords = function () {
    const on = D.accounts().filter((a) => a.on !== false), cloud = on.filter((a) => a.via !== 'computer'), pc = on.filter((a) => a.via === 'computer'), left = pc.filter((a) => D.pcUnlinked(a)), names = D.names;
    if (!left.length) return '"Collect now" reads ' + (on.length > 1 ? (on.length === 2 ? 'both' : 'all ' + on.length) + ' accounts' : on.length ? names(on) : 'your accounts') + ' straight away. It takes a few minutes' + (pc.length ? '. ' + names(pc) + (pc.length > 1 ? ' need' : ' needs') + ' your computer on, with the Claude app open.' : '.');
    return '"Collect now" reads ' + (cloud.length ? names(cloud) : 'nothing in the cloud') + ' straight away. ' + names(left) + (left.length > 1 ? ' are' : ' is') + ' not included yet: ' + (left.length > 1 ? 'their' : 'its') + ' scheduled task ' + (D.workHand() ? 'is saved only on your computer.' : 'has not been made yet.');
  };
  D.sourcesSection = function () {
    const out = [h('h2', { text: 'How tasks get in' })];
    if (D.synced()) return out.concat(D.syncRows()); if (S.mode !== 'claude') return out.concat(D.waysIn());
    const rv = S.review, rf = S.refresh, src = (rv && rv.sources) || {}, boxes = arr(S.app && S.app.mailboxes), running = D.running();
    out.push(h('p', { text: rv && rv.at ? 'Last review ' + D.pretty(D.dayOf(rv.at)) + ' at ' + D.hmOf(rv.at) + (rv.by ? ', by ' + rv.by : '') + (rf && rf.duration_min ? '. It took ' + plural(rf.duration_min, 'minute') + '.' : '.') : D.collecting() === 'wait' && !D.preview() ? 'Claude has not collected anything yet.' : 'Nothing collected yet. The first tasks arrive with the next collection.' }));
    if (D.preview()) out.push(h('div', { class: 'note-c hint', style: 'margin-bottom:14px' }, h('small', { text: 'Preview copy' }), 'This is a copy of your tracker data taken on ' + (S.ws.previewAt || 'the day it was built') + '. Scheduled refreshes still write to your live tracker, not here.'));
    if (D.collecting() === 'wait' && !D.preview()) out.push(h('div', { class: 'note-c hint', style: 'margin-bottom:14px' }, h('small', { text: 'One step left' }), 'Go back to the chat with Claude and type "continue". Claude connects your mail, collects your tasks for the first time and keeps to the times you chose.'));
    else if (!D.ownProcedure()) {
      const pc = D.pcAccounts(), names = D.names(pc), many = pc.length > 1, soon = D.workSoon(), t = D.times(), ask = D.startsAsk(), row = (b, d, ctl) => h('div', { class: 'set-row' }, h('div', null, h('b', { text: b }), h('span', { class: 'd', text: d })), h('div', { class: 'ctl' }, ctl));
      out.push(row('When Claude collects', (t.set ? D.startsWords() : clean(S.app.schedule) || clean(S.app.work_schedule) || 'No time set yet') + '. ' + (t.set && !t.auto ? '' : 'Claude starts to read then, and your new tasks are here some minutes later. Your computer can be off' + (pc.length ? ', except for ' + names + ': ' + (many ? 'those wait' : 'that one waits') + ' until the computer is on and the Claude app is open.' : '.')), D.btn('Change', () => D.timesDialog(), { icon: 'clock', id: 'times-change', aria: 'Change when Claude collects' })));
      if (ask) out.push(row(ask[0], ask[1], D.btn(ask[2], () => D.startExact(), { icon: 'clock', id: 'times-exact' })));
      if (pc.length && !D.workOn()) out.push(row(names + (many ? ' have' : ' has') + ' no scheduled task yet', 'Only your computer reaches ' + (many ? 'these mailboxes' : 'this mailbox') + '. A small add-on, DueDesk Mail, reads ' + (many ? 'them' : 'it') + ' there, and a scheduled task on that computer does it by itself. Setting both up takes three minutes.', D.btn('Connect it', () => D.accountHow(pc[0]), { cls: 'pr', icon: 'link', id: 'pc-connect' })));
      else if (pc.length && D.workHand()) out.push(row(names + ': Collect now cannot start ' + (many ? 'them' : 'it'), (many ? 'Their' : 'Its') + ' scheduled task was made by hand, so it is saved only on your computer. It still runs at its time. Link it once, and Collect now and the time above reach it too.', D.btn('Link it', () => D.linkHand(), { cls: 'pr', icon: 'link', id: 'pc-connect' })));
      if (soon) out.push(h('div', { class: 'note-c hint', id: 'work-soon', style: 'margin:14px 0' }, h('small', { text: names + (many ? ' start' : ' starts') + ' at ' + D.hmOf(soon.at) }), 'It needs that computer to be on, with the Claude app open. Nothing happened? ', h('button', { type: 'button', class: 'lk', text: 'Start it there yourself', on: { click: () => D.workNow() } })));
    }
    if (!D.ownProcedure()) out.push(D.progBox('in')); else if (running) out.push(h('div', { class: 'note-c hint', style: 'margin-bottom:14px' }, h('small', { text: D.ownProcedure() ? 'Refresh ' + (rf.status === 'requested' ? 'requested' : 'running') : rf.status === 'requested' ? 'Asked for' : 'Collecting now' }), rf.progress || 'Claude is reading your sources. This page updates by itself.'));
    const names = Object.keys(src).length ? Object.keys(src) : boxes.map((b) => b.id), mine = D.ownProcedure() ? [] : D.accounts().filter((a) => a.on !== false);
    if (mine.length) out.push(h('div', null, mine.map((a) => { const st = D.accountState(a), at = src[a.id] && src[a.id].read_to; return h('div', { class: 'src', 'data-src': a.id }, h('i', { class: 'pulse' + (st.k === 'ok' ? '' : ' warn') }), h('div', null, h('b', { text: a.label }), h('small', { text: (a.via === 'computer' ? 'Read by DueDesk Mail on your computer' : 'Read in the cloud') + (a.address ? ', ' + a.address : '') + (st.note ? '. ' + st.note : '') })), h('div', { class: 'when' }, at ? [D.shortD(D.dayOf(at)), h('br'), D.hmOf(at)] : st.text)); })));
    else out.push(h('div', null, names.map((k) => { const s = src[k] || {}, b = boxes.find((x) => x.id === k), ok = !s.state || s.state === 'ok';
      return h('div', { class: 'src' }, h('i', { class: 'pulse' + (ok ? '' : ' warn') }), h('div', null, h('b', { text: (b && b.label) || D.BOXL[k] || D.cap(k) }), h('small', { text: (b ? (b.via === 'computer' ? 'Read through your computer' : 'Read in the cloud') + (b.address ? ', ' + b.address : '') : k === 'calendar' ? 'Read in the cloud' : k === 'sheet' ? 'Read in the cloud, never written' : '') + (s.note ? '. ' + s.note : '') + (ok ? '' : '. State: ' + s.state) })), h('div', { class: 'when' }, s.read_to ? [D.shortD(D.dayOf(s.read_to)), h('br'), D.hmOf(s.read_to)] : '')); })));
    if (rv && arr(rv.unreachable).length) out.push(h('div', { class: 'note-c', style: 'margin-top:12px' }, h('small', { text: 'Not reached last time' }), arr(rv.unreachable).map((x) => (x && typeof x === 'object' ? [(D.accounts().find((a) => a.id === x.account) || {}).label || x.account, x.what, x.why].filter(Boolean).map((y) => String(y).replace(/\.$/, '')).join(', ') : String(x))).filter(Boolean).join('. ') + '.'));
    const c = D.collecting(), none = !D.preview() && (c === 'wait' || (!D.ownProcedure() && !clean(S.app && S.app.trigger_id) && !D.workOn()));
    out.push(h('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;padding-top:16px;align-items:center' }, none ? null : D.btn(D.collectLabel(), () => D.refresh(''), { cls: 'pr', icon: 'bolt', id: 'collect-now' }), D.btn('Tell Claude', () => D.tellDialog(), { icon: 'chat' }), /^https:\/\//.test(S.ws.chatUrl || '') ? h('a', { class: 'btn', href: S.ws.chatUrl, target: '_blank', rel: 'noopener' }, ic('out', 'sm'), 'Open the chat') : null));
    out.push(h('p', { style: 'color:var(--ink-4);font-size:var(--fs-sm);margin-top:12px', text: D.ownProcedure() ? 'The button reads the cloud sources only. Mailboxes read through a computer refresh on their schedule, or when you ask Claude in a chat linked to that computer. Procedure: ' + String(S.app.procedure).replace('config/', '') + '.' : D.collectWords() + ' What you ticked, changed, noted or deleted stays as you left it.' }));
    return out;
  };
  D.syncDialog = () => D.dialog((box, close) => { box.append(head(S.mode === 'claude' ? 'Collecting' : 'How tasks get in', close), h('div', { class: 'dlg-b set-sec' }, D.sourcesSection().slice(1))); }, 'dlg lg');

  /* ---------- backup, restore ---------- */
  /* true once the file is really saved (or its text is copied); false when it was called off or failed */
  let hostDone = null;
  D.saveFile = async function (filename, text, mime) {
    if (S.downloads) { try { await S.downloads.save({ filename, data: text }); D.toast('Saved ' + filename); return true; } catch (e) { if (!e || e.code !== 'declined') D.toast('The file could not be saved here.', null, true); return false; } }
    /* the Android app asks where to put it, and says so through D.hostSaved */
    if (D.host()) { if (hostDone) hostDone(false); try { const p = new Promise((r) => { hostDone = r; }); D.host().save(String(filename), String(text)); return await p; } catch (e) { hostDone = null; D.toast('The file could not be saved here.', null, true); return false; } }
    if (!window.claude) { const a = document.createElement('a'), url = URL.createObjectURL(new Blob([text], { type: mime || 'application/json' })); a.href = url; a.setAttribute('download', filename); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000); D.toast('Saved ' + filename + ' to your downloads.'); return true; }
    let copied = false; D.dialog((box, close) => { box.append(head(mime ? 'Copy the file' : 'Copy your backup', close), h('div', { class: 'dlg-b' }, h('p', { style: 'color:var(--ink-3)', text: 'This view cannot save files. Copy the text and keep it in a file named ' + filename + '.' }), h('textarea', { class: 'in code', id: 'bk-text', rows: '8', readonly: '' }, text)), h('div', { class: 'dlg-f' }, D.btn('Copy', () => { navigator.clipboard.writeText(text).then(() => { copied = true; D.toast('Copied'); }, () => D.toast('Select the text and copy it by hand.', null, true)); }, { cls: 'pr' }), D.btn('Close', close))); const e = D.$('#bk-text', box); if (e) e.addEventListener('copy', () => { copied = true; }); });
    return new Promise((r) => { ui.dlgEnd = () => r(copied); });
  };
  D.backup = async function () { try { const data = await D.exportAll(); const ok = await D.saveFile('duedesk-backup-' + D.TODAY + '.json', JSON.stringify(data)); if (ok) { D.savePrefs({ lastBackup: D.TODAY }); D.render(); } return ok; } catch (e) { console.error(e); D.toast('The backup could not be made.', null, true); return false; } };
  D.saveForClaude = async function () { try { const f = await D.fileForClaude(); await D.saveFile('duedesk-for-claude-' + D.TODAY + '.json', JSON.stringify(f)); } catch (e) { console.error(e); D.toast('The file could not be made.', null, true); } };
  /* The dialog says what the file would do before anything happens: how much is new, what changes, and what of the owner's stays. */
  D.importText = async function (name, text) {
    let obj = null; try { obj = JSON.parse(String(text).replace(/^\uFEFF/, '')); } catch (e) { obj = null; }
    if (!D.isFile(obj)) { D.toast('That is not a DueDesk backup or update file.', null, true); return; }
    if (obj.kind === 'for-claude') { D.toast('That is the file you saved for Claude. Give it to Claude, and import the update file it sends back.', null, true); return; }
    let r = null; try { r = await D.planImport(obj); } catch (e) { console.error(e); D.toast('That file could not be read.', null, true); return; }
    const isB = D.fileKind(obj) === 'backup', here = S.tasks.length + S.events.length + S.series.length + S.mailDocs.length;
    D.dialog((box, close) => {
      const bad = (e) => { console.error(e); D.toast(e && e.code === 'full' ? 'This device has no room for that file, so nothing was changed. Settings, Data and backup shows how to free some space.' : S.mode === 'local' ? 'The import failed. Nothing was changed.' : 'The import stopped half-way. Import the same file again: nothing will be doubled.', null, true); };
      const run = async (mode) => { close(); try { if (mode === 'replace' && here && !(await D.backup())) { D.toast('Nothing was replaced, because what is here now was not saved to a file first. Try again and save that file.', null, true); return; } const x = await D.importAll(obj, mode); if (S.mode === 'local') await D.runRoutines(); D.toast(D.importSays(x), x.undo && (x.n || x.replaced) ? async () => { try { await x.undo(); D.toast('Undone. Everything is as it was before the import.'); } catch (e) { bad(e); } } : null); D.render(); } catch (e) { bad(e); } };
      const line = (n, a, b) => (n ? h('li', null, h('b', { class: 'num', text: n }), h('span', null, a, b ? h('small', { text: b }) : null)) : null);
      const what = h('ul', { class: 'imp-l' }, line(r.added, 'new', r.tasks ? plural(r.tasks, 'task') + ' among them' : ''), line(r.updated, 'updated'), line(r.same, 'already here'), line(r.kept, r.kept === 1 ? 'change of yours stays' : 'changes of yours stay', 'The file has something else, but what you set is kept.'), line(r.gone, 'left out', 'You deleted ' + (r.gone === 1 ? 'it' : 'them') + ' here.'), line(r.maybe.length, r.maybe.length === 1 ? 'new task looks like one you have' : 'new tasks look like ones you have', 'Delete what you do not need: ' + r.maybe.slice(0, 3).join('; ') + (r.maybe.length > 3 ? ' and more.' : '.')));
      box.append(head(isB ? 'Import a backup' : 'Import an update', close), h('div', { class: 'dlg-b' }, h('p', { style: 'color:var(--ink-2)', text: (name || 'The chosen file') + (obj.exported ? ', made ' + D.pretty(D.dayOf(obj.exported)) : '') + '.' }), r.n ? what : h('p', { text: r.left.length ? 'There is nothing in this file that can be added.' : 'Everything in this file is already here. There is nothing to add.' }), r.left.length ? h('p', { style: 'color:var(--ink-2)', text: 'Left out, because the name or the date cannot be used: ' + r.left.slice(0, 3).join('; ') + (r.left.length > 3 ? ' and ' + (r.left.length - 3) + ' more.' : '.') }) : null,
        isB && S.mode === 'local' ? h('div', { class: 'pick' }, h('button', { type: 'button', id: 'imp-add', on: { click: () => run('merge') } }, h('b', { text: here ? 'Add it to what is here' : 'Add it' }), h('span', { text: 'New items come in and newer ones are updated. Nothing is removed.' })), h('button', { type: 'button', id: 'imp-replace', on: { click: () => (here ? D.ask('Put the backup in the place of everything here?', 'What is on this device now is saved to a file first, then the backup takes its place, settings too.', 'Replace', () => run('replace'), true) : run('replace')) } }, h('b', { text: 'Replace what is here' }), h('span', { text: 'For moving to a new device: brings the accounts, routines, rules, name and logo too. What is here now is saved to a file first.' }))) : null),
        h('div', { class: 'dlg-f' }, D.btn(r.n ? 'Cancel' : 'Close', close), (isB && S.mode === 'local') || !r.n ? null : D.btn('Import', () => run('merge'), { cls: 'pr', icon: 'upload', id: 'imp-go' })));
    });
  };
  /* The Android app has no file input, so it hands files over through CairnHost (DocketHost in the first build). */
  D.host = function () { const H = window.CairnHost || window.DocketHost; return H && typeof H.save === 'function' ? H : null; };
  D.hostImport = function (why) { const H = D.host(); if (!H) return; let t = ''; try { t = String(H.takeImport() || ''); } catch (e) { t = ''; } if (!t) { D.toast(why === 1 ? 'That file is too large to be a DueDesk backup.' : why === 2 ? 'That file could not be read. Save it on this phone first, then choose it again.' : 'That file is empty.', null, true); return; } if (t.length > 30e6) { D.toast('That file is too large to be a DueDesk backup.', null, true); return; } D.importText('', t); };
  D.hostSaved = function (ok) { const f = hostDone; hostDone = null; if (f) f(!!ok); D.toast(ok ? 'Saved.' : 'The file was not saved.', null, !ok); };
  D.pickImport = function () {
    const H = D.host(); if (H) { try { H.pick(); } catch (e) { D.toast('The file picker could not open.', null, true); } return; }
    const inp = h('input', { type: 'file', accept: '.json,application/json', style: 'display:none', on: { change: () => { const f = inp.files && inp.files[0]; inp.remove(); if (!f) return; if (f.size > 30e6) { D.toast('That file is too large to be a DueDesk backup.', null, true); return; } const rd = new FileReader(); rd.onload = () => D.importText(f.name, rd.result); rd.readAsText(f); } } });
    document.body.append(inp); inp.click();
  };
  D.dataSection = function () {
    let used = 0; if (S.mode === 'local') { try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.indexOf('cairn.') === 0) used += (localStorage.getItem(k) || '').length; } } catch (e) { used = 0; } }
    const row = (t, d, c) => h('div', { class: 'set-row' }, h('div', null, h('b', { text: t }), h('span', { class: 'd', text: d })), h('div', { class: 'ctl' }, c));
    return [h('h2', { text: 'Data and backup' }), h('p', { text: S.mode === 'claude' ? 'Your data sits in the private database of this Claude artifact.' : D.synced() ? 'Your tasks are kept in your DueDesk in Claude. This phone has a copy, so it works without internet.' : 'Your data sits in this browser on this device. Clearing the browser data for this app removes it, so keep a backup. Mail summaries are kept for 30 days and newsletters for 7, unless an open task needs them. The messages themselves stay in your mailbox.' }),
      row('Back up', 'One file with every task, event and mail summary, and with your accounts, routines, categories and rules. Colours, fonts and the layout belong to this device, so they are not in it.' + (P.lastBackup ? ' Last backup ' + D.pretty(P.lastBackup) + '.' : ''), D.btn('Save a backup', () => D.backup(), { icon: 'save' })),
      S.mode === 'local' && !D.synced() ? row('A file for Claude', 'Your open work, your rules and the instructions, in one file. Give it to Claude and it sends back an update file. Settings, Accounts has the sentence to send with it.', D.btn('Save a file for Claude', () => D.saveForClaude(), { icon: 'save' })) : null,
      D.synced() ? null : row('Import', 'An update file from Claude, or a backup. You see what it would change first. What you ticked, changed, noted or deleted stays as you left it.', D.btn('Choose a file', () => D.pickImport(), { icon: 'upload' })),
      S.mode === 'local' && !D.synced() && (S.ws.demo || !D.hasOwn()) ? row('Sample data', S.ws.demo ? 'Sample data is loaded.' : 'Load a made-up week to see how everything works.', S.ws.demo ? D.btn('Clear sample data', () => D.clearDemo()) : D.btn('Load sample data', () => D.loadDemo())) : null,
      S.mode === 'local' ? row('Storage used', (used / 1024).toFixed(0) + ' KB of about 5,000 KB in this browser.' + (used > 4e6 ? ' It is nearly full.' : ''), S.mailDocs.length ? D.btn('Free some space', () => D.ask('Remove older mail summaries?', 'Summaries older than a week go, except those an open task needs. Tasks, events and notes stay, and so do the messages in your mailbox.', 'Remove them', () => D.freeSpace(), true)) : null) : row('Counts', S.tasks.length + ' tasks, ' + S.events.length + ' events, ' + S.mailRows.length + ' mail threads, ' + S.alerts.length + ' alerts.', null),
      S.mode === 'local' && !D.synced() ? row('Erase everything', 'Removes all DueDesk data from this device.', D.btn('Erase', () => D.ask('Erase all DueDesk data on this device?', 'Tasks, events, mail summaries and settings are removed. This cannot be undone. Save a backup first if you may want it back.', 'Erase everything', () => { D.wipeLocal(); D.toast('Everything was erased.'); D.onboard(); }, true), { cls: 'dg' })) : null];
  };
  D.loadDemo = function () { if (!D.sample) return Promise.resolve(false); if (D.hasOwn()) { D.toast('The sample was not loaded, because there are tasks of your own here.'); D.go('today'); return Promise.resolve(false); } return D.importAll({ data: D.sample() }, 'merge').then(() => { D.act.saveWs({ demo: true, setupDone: true }, 'Sample data loaded'); D.go('today'); return true; }).catch((e) => { console.error(e); D.toast('The sample could not be loaded. Nothing of yours was changed.', null, true); return false; }); };

  /* ---------- install ---------- */
  D.installSection = function () {
    const out = [h('h2', { text: 'Install' }), h('p', { text: 'Installed, DueDesk opens in its own window with its own icon, like any other app.' })], st = ui.dstate;
    const row = (t, d, c) => h('div', { class: 'set-row' }, h('div', null, h('b', { text: t }), h('span', { class: 'd' }, D.withLink(d))), h('div', { class: 'ctl' }, c));
    if (S.desktop && S.desktop.install) {
      if (!st && !ui.dask) { /* asked once: an empty answer, or none at all, must not start another drawing that asks again */
        const said = (x) => { ui.dstate = x === 'installed' || x === 'available' ? x : 'unavailable'; if (ui.dstate !== 'unavailable') D.render(); };
        ui.dask = true; try { Promise.resolve(S.desktop.install.state()).then(said, () => said('')); } catch (e) { said(''); }
      }
      out.push(row('Claude desktop app', st === 'installed' ? 'DueDesk is installed on this computer.' : st === 'available' ? 'Install DueDesk as a desktop app from here.' : 'Open this page in the Claude desktop app, then choose "Install as app" from the artifact menu.', st === 'available' ? D.btn('Install as app', () => Promise.resolve().then(() => S.desktop.install.request()).then((r) => { if (r === 'installed') { ui.dstate = 'installed'; D.toast('DueDesk is installing.'); D.render(); } else D.toast('DueDesk was not installed. Press the button again when you want it.'); }, () => D.toast('The install did not start.', null, true)), { cls: 'pr', icon: 'download' }) : st === 'installed' && S.desktop.install.open ? D.btn('Open the app', () => Promise.resolve().then(() => S.desktop.install.open()).catch(() => D.toast('The app did not open. Open it the way you open other apps on this computer.', null, true)), { icon: 'out' }) : null));
    }
    if (D.host()) out.push(row('This phone', D.synced() ? 'DueDesk is running as the Android app, in step with your DueDesk in Claude.' : 'DueDesk is running as the Android app. Your data stays on this phone.', h('span', { class: 'tag ok', text: 'Installed' })), D.linkRow());
    else if (ui.installEvt) out.push(row('This device', 'Add DueDesk to your home screen or apps list.', D.btn('Install', () => { const e = ui.installEvt; ui.installEvt = null; e['prompt'](); D.render(); }, { cls: 'pr', icon: 'download' })));
    else if (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) out.push(row('This device', 'DueDesk is running as an installed app.', h('span', { class: 'tag ok', text: 'Installed' })));
    out.push(row('Windows', 'On the PC, download ' + D.fileUrl('DueDesk.zip') + '. Right-click the file and choose Extract All. Open the DueDesk folder you get, and double-click "Install DueDesk on Windows.cmd". It adds DueDesk to the Start menu and the desktop, in its own window.', null),
      S.mode === 'claude' ? D.linkShare() : row('Android phone', 'On the phone, open ' + D.fileUrl('DueDesk.apk') + ' and open the file it downloads. The same app is in the zip, as "DueDesk for Android.apk". The guide shows each screen.', null),
      row('iPhone and iPad', 'There is no app to install. Use DueDesk inside Claude and open its link in Safari or in the Claude app.', null),
      h('p', { style: 'color:var(--ink-4);font-size:var(--fs-sm);margin-top:12px', id: 'ins-guide' }, D.withLink('The illustrated guide shows each way step by step. Open it at ' + D.fileUrl('DueDesk-guide.pdf') + '. It is also in the zip, as "START HERE".')));
    return out;
  };

  /* ---------- first run ---------- */
  D.onboard = function () {
    const f = { step: 0, tour: true, name: S.ws.name || D.APP, owner: S.ws.owner || '', logo: S.logo || { kind: 'stones' }, spaces: [['Work', true, 'Your job: reports, requests, deadlines'], ['Personal', true, 'Home, money, appointments'], ['School', false, 'Courses, assignments, exams']], cats: D.catStart(), catSet: 'finance', start: 'empty', accs: { work: [true, ''], personal: [true, ''], school: [false, ''], slack: [false, ''], calendar: [false, ''], other: [false, ''] }, when: D.times() }, hadCats = !!S.catsDoc, inC = S.mode === 'claude' && !D.ownProcedure() && !D.preview(),
      STEPS = inC ? [['name', 'Name it'], ['spaces', 'Choose your spaces'], ['accs', 'Your accounts'], ['when', 'When to collect'], ['cats', 'What you track'], ['go', 'Start']] : [['name', 'Name it'], ['spaces', 'Choose your spaces'], ['accs', 'Your accounts'], ['cats', 'What you track'], ['look', 'Pick a look'], ['start', 'Start']], LAST = STEPS.length - 1;
    D.dialog(function build(box, close) {
      box.textContent = '';
      const keep = () => { for (const k of ['name', 'owner']) { const e = document.getElementById('ob-' + k); if (e) f[k] = clean(e.value); } for (const k of Object.keys(f.accs)) { const e = document.getElementById('ob-acc-' + k); if (e) f.accs[k][1] = clean(e.value); const q = document.getElementById('ob-prov-' + k); if (q) f.accs[k][2] = q.value; } };
      const next = (n, id) => { keep(); f.step = n; build(box, close); const e = (id && document.getElementById(id)) || box.querySelector('[data-focus]'); if (e) e.focus(); };
      const at = STEPS[f.step][0], pal = ['#1D4ED8', '#0D9488', '#9333EA', '#C2410C', '#15803D', '#BE185D'], spaces = f.spaces.filter((x) => x[1]).map((x, i) => ({ id: x[0], color: pal[i % pal.length] }));
      /* Google or Outlook? What the mailboxes say, until the person picks one */
      const mails = () => ['work', 'personal', 'school', 'other'].filter((k) => f.accs[k][0]).map((k) => D.guessProvider(f.accs[k][1], k) || f.accs[k][2]), calProv = () => f.accs.calendar[2] || (mails().includes('microsoft') && !mails().includes('google') ? 'mscal' : 'gcal'), calShow = () => { const e = document.getElementById('ob-cal'); if (e) e.value = calProv(); };
      const sp = (k) => { const hit = spaces.find((x) => D.lc(x.id) === k); return hit ? hit.id : (spaces[0] && spaces[0].id) || ''; }, accounts = Object.keys(f.accs).filter((k) => f.accs[k][0]).map((k) => { const addr = f.accs[k][1], prov = k === 'calendar' ? calProv() : D.guessProvider(addr, k) || f.accs[k][2] || ''; return { id: k === 'other' ? 'mail' : k, kind: k, label: D.ACC_KINDS.find((x) => x[0] === k)[1], address: /@/.test(addr) || k === 'slack' ? addr : '', prov, via: D.defaultVia(prov), area: sp(k), on: true, added: D.TODAY }; });
      const finish = async () => { keep(); if (f.busy) return; f.busy = true; f.no = false; const go = document.getElementById('ob-finish'); if (go) go.disabled = true;
        /* Everything is kept first, then the window closes: answers that were not kept would be gone, and nobody would be told. The answers that end
           the questions (setupDone) go last and in one piece, so a try that failed half-way can simply be made again */
        const kept = (f.logo.kind === 'stones' || await D.act.saveLogo(f.logo, '')) && (hadCats || await D.act.saveCats(f.cats.filter((c) => c.on).map((c) => ({ name: c.name, about: c.about })), ''))
          && await D.act.saveWs({ name: f.name || D.APP, owner: f.owner, spaces: spaces.length ? spaces : [{ id: 'Personal', color: pal[1] }], tz: S.ws.tz || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC', setupDone: true, ...(accounts.length ? { accounts } : {}), ...(inC ? { collect: D.timesDoc(f.when) } : {}) }, '');
        f.busy = false; if (!kept) { f.no = true; if (inC) f.start = 'empty'; if (document.contains(box)) next(LAST, 'ob-finish'); return; } close();
        if (inC) { D.go('today'); if (f.start === 'sample') { D.loadDemo(); return; } if (D.collecting() === 'wait') D.nextStep(); else D.begin(); return; }
        if (f.start === 'sample') D.loadDemo(); else { D.toast('You are set.'); D.go('today'); } if (f.tour) setTimeout(() => D.tour(), 700); };
      const seg = (label, el) => h('div', { class: 'fl' }, label, el), addSpace = () => { const e = document.getElementById('ob-sp'), v = clean(e.value).slice(0, 24); if (!v) return; const old = f.spaces.find((x) => D.lc(x[0]) === D.lc(v)); if (old) old[1] = true; else if (f.spaces.length < 6) f.spaces.push([v, true, 'Your own space']); next(1, 'ob-sp'); };
      const logos = [['DueDesk', { kind: 'stones' }]].concat(Object.keys(D.MARKS).map((m) => [D.MARKS[m][0], { kind: 'mark', mark: m, color: '' }]), [['Initials', { kind: 'initials', color: '', text: '' }]]);
      const body = at === 'name' ? [inC ? null : D.linkBox(), h('h3', { text: 'Make it yours' }), h('p', { class: 'sub', text: 'You can change any of this later in Settings.' }), field('App name', inp('ob-name', { value: f.name, maxlength: '40', 'data-focus': '1' }), 'It shows in the corner and on the browser tab. Use your company or your own name if you like.'), field('Your name', inp('ob-owner', { value: f.owner, maxlength: '40', placeholder: 'For the greeting on your Today screen' })), seg('Logo', h('div', { class: 'lgts' }, logos.map(([n, d]) => h('button', { type: 'button', class: 'lgt sm', title: n, 'aria-label': 'Logo: ' + n, 'aria-pressed': String(f.logo.kind === d.kind && (f.logo.mark || '') === (d.mark || '')), on: { click: () => { f.logo = d; next(0, 'x'); } } }, D.brandMark(24, d, { name: (document.getElementById('ob-name') || {}).value || f.name }))))), h('p', { class: 'set-p3', text: 'Your own picture can go in later: Settings, Name, logo and basics.' })]
        : at === 'spaces' ? [h('h3', { text: 'Which areas of life go in here?' }), h('p', { class: 'sub', text: 'Each becomes a space you can switch to in one click.' }), h('div', { class: 'pick' }, f.spaces.map((x) => h('button', { type: 'button', 'aria-pressed': String(x[1]), on: { click: () => { x[1] = !x[1]; next(1); } } }, h('b', { text: x[0] }), h('span', { text: x[2] })))), f.spaces.length < 6 ? h('div', { class: 'cci new' }, ic('plus', 'sm'), h('input', { type: 'text', class: 'in bare', id: 'ob-sp', maxlength: '24', placeholder: 'Add your own, such as Church or Side business', 'aria-label': 'Add a space of your own', on: { keydown: (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); ev.stopPropagation(); addSpace(); } } } }), h('button', { type: 'button', class: 'act', 'aria-label': 'Add this space', on: { click: addSpace } }, ic('check', 'sm'))) : null]
        : at === 'accs' ? [h('h3', { text: 'Which accounts should it follow?' }), h('p', { class: 'sub', text: 'Claude reads these for you and turns them into tasks. Pick each one you use and type its address. DueDesk never asks for a password here. You can add more later in Settings, Accounts.' }), h('div', { class: 'pick' }, Object.keys(f.accs).map((k) => {
            const kd = D.ACC_KINDS.find((x) => x[0] === k), A = f.accs[k], mail = k !== 'calendar' && k !== 'slack', name = k === 'other' ? 'Another mailbox' : kd[1];
            return h('div', { class: 'ob-acc' }, h('button', { type: 'button', id: 'ob-k-' + k, 'aria-pressed': String(A[0]), on: { click: () => { A[0] = !A[0]; next(2, 'ob-k-' + k); } } }, h('b', { text: name }), h('span', { text: k === 'other' ? 'A second Gmail, a side business' : kd[3] })),
              A[0] && k !== 'calendar' ? inp('ob-acc-' + k, { value: A[1], maxlength: '120', placeholder: k === 'slack' ? 'yourteam.slack.com (optional)' : 'name@example.com', 'aria-label': name + ' address', autocomplete: 'off', on: { input: (ev) => { A[1] = clean(ev.target.value); const q = document.getElementById('ob-pw-' + k); if (q) q.hidden = !/@[^@\s]+\.[^@\s]{2,}$/.test(A[1]) || !!D.guessProvider(A[1], k); calShow(); } } }) : null,
              A[0] && k === 'calendar' ? h('label', { class: 'ob-pw' }, 'Which calendar?', D.select(D.ACC_PROVS.filter((x) => x[2] === 'calendar').map((x) => [x[0], x[1]]), calProv(), (v) => { A[2] = v; }, { id: 'ob-cal', aria: 'Which calendar' })) : null,
              A[0] && mail ? h('label', { class: 'ob-pw', id: 'ob-pw-' + k, hidden: !/@[^@\s]+\.[^@\s]{2,}$/.test(A[1]) || !!D.guessProvider(A[1], k) }, 'Who runs this mailbox?', D.select([['', 'Not sure']].concat(D.ACC_PROVS.filter((x) => x[2] === 'mail').map((x) => [x[0], x[1]])), A[2] || '', (v) => { A[2] = v; const d = document.getElementById('ob-ph-' + k); if (d) d.textContent = D.provHint(v); calShow(); }, { id: 'ob-prov-' + k, aria: 'Who runs ' + name }), h('span', { class: 'fh', id: 'ob-ph-' + k, text: D.provHint(A[2] || '') })) : null); }))]
        : at === 'cats' ? [h('h3', { text: 'What do you track?' }), h('p', { class: 'sub', text: 'Categories colour your tasks and let you slice them. Take the closest set, then rename, drop or add.' }), D.catChooser(f, (id) => next(f.step, id))]
        : at === 'when' ? [h('h3', { text: 'When should Claude collect your tasks?' }), h('p', { class: 'sub', text: 'Claude reads your accounts by itself on these days and starts at this time. You can change it at any time in Settings, Accounts.' }), D.timesPick(f.when, (id) => next(f.step, id))]
        : at === 'go' ? [h('h3', { text: D.collecting() === 'wait' ? 'Almost there' : 'Connect, then start' }), D.collecting() === 'wait' ? h('p', { class: 'sub', text: 'When you finish, go back to the chat with Claude and type: continue. Claude then connects your mail and collects your tasks.' }) : [h('p', { class: 'sub', text: 'Let Claude reach these, once. Then it does the rest.' }), D.connectList(accounts), h('p', { class: 'set-p3', text: D.START_NOTE })], h('p', { class: 'fh' }, 'Only want to look around? ', h('button', { type: 'button', class: 'lk', id: 'ob-sample', text: 'Open it with sample data', on: { click: () => { f.start = 'sample'; finish(); } } }))]
        : at === 'look' ? [h('h3', { text: 'Pick a look' }), h('p', { class: 'sub', text: 'It changes live behind this window. Every part of it can be adjusted later.' }), h('div', { class: 'looks' }, D.LOOKS.map(([, n, v]) => D.lookTile(n, v, { after: () => next(4) }))), h('div', { style: 'display:grid;gap:12px;justify-items:start' }, seg('Typeface', D.select(D.FONTS.map((x) => [x[0], x[1] + ': ' + D.lc(x[3])]), P.font || 'figtree', (v) => { D.savePrefs({ font: v }); D.applyLook(); D.render(); next(4); }, { aria: 'Typeface' })), seg('Rows', D.seg([['roomy', 'Comfortable'], ['compact', 'Compact']], P.density === 'compact' ? 'compact' : 'roomy', (v) => { D.savePrefs({ density: v }); D.applyLook(); next(4); }, 'Density')))]
        : [h('h3', { text: 'How do you want to start?' }), h('p', { class: 'sub', text: 'Sample data can be cleared with one click.' }), h('div', { class: 'pick' }, h('button', { type: 'button', 'aria-pressed': String(f.start === 'empty'), on: { click: () => { f.start = 'empty'; next(LAST); } } }, h('b', { text: 'Start with a clean page' }), h('span', { text: 'Tasks come from Claude, from your routines, and from you.' })), h('button', { type: 'button', 'aria-pressed': String(f.start === 'sample'), on: { click: () => { f.start = 'sample'; next(LAST); } } }, h('b', { text: 'Explore with sample data' }), h('span', { text: 'A made-up week of tasks, mail and events to click through.' }))), h('label', { class: 'ckl' }, h('input', { type: 'checkbox', checked: !!f.tour, on: { change: (ev) => { f.tour = ev.target.checked; } } }), 'Show me around when I finish (one minute)'), h('p', { style: 'color:var(--ink-3);font-size:var(--fs-sm)', text: 'This copy is on your device, where Claude cannot reach it. The first line on your Today screen shows how to let Claude collect your tasks. ' + (D.canLink() ? 'Already have DueDesk inside Claude? Go back to the first step and link this phone to it. ' : '') + 'Have a backup from another device? Finish here, then use Settings, Data and backup, Import.' })];
      box.append(h('div', { class: 'ob' }, h('div', { class: 'ob-s' }, h('div', { class: 'brand-mark', 'aria-hidden': 'true' }, D.logo(48)), h('h2', { text: 'Welcome to ' + D.APP }), h('p', { text: 'One calm place for what you owe, what is owed to you, and what your inbox is asking for.' }), h('div', { class: 'ob-steps' }, STEPS.map((s, i) => h('span', { class: i <= f.step ? 'on' : null }, h('i', { text: i < f.step ? '\u2713' : String(i + 1) }), s[1])))),
        h('div', { class: 'ob-b' }, body, f.no ? h('div', { class: 'note-c', id: 'ob-no', role: 'alert' }, h('small', { text: 'Not saved' }), S.mode === 'claude' ? 'Your answers could not be saved, so nothing was started. They are all still here. Check the connection, then press the button again.' : 'Your answers could not be saved. They are all still here. This happens in a private window, or when the storage of this device is full. Then press the button again.') : null, h('div', { class: 'ob-f' }, f.step ? D.btn('Back', () => next(f.step - 1), { cls: 'gh' }) : h('span'), f.step < LAST ? D.btn('Continue', () => next(f.step + 1), { cls: 'pr' }) : D.btn(at === 'go' && D.collecting() !== 'wait' ? 'Start collecting' : 'Open ' + D.APP, finish, { cls: 'pr', id: 'ob-finish', icon: at === 'go' && D.collecting() !== 'wait' ? 'bolt' : '' })))));
      box.onkeydown = (ev) => { if (ev.key === 'Enter' && ev.target.tagName === 'INPUT' && ev.target.type === 'text' && !ev.defaultPrevented && !/^cc-n/.test(ev.target.id)) { ev.preventDefault(); next(Math.min(LAST, f.step + 1)); } };
    }, 'dlg lg');
  };

})();
