/* DueDesk screens: Tasks (list, table, board, matrix), Events, Mail, Alerts, and the furniture every screen shares. */
(function () {
  'use strict';
  const D = window.D, S = D.store, ui = D.ui, P = D.prefs, { h, ic, clean, arr, plural } = D;
  ui.lim = {};

  /* ---------- shared page furniture ---------- */
  /* every screen starts the same way: its name, the space you are in, one line of what matters, then the actions */
  D.headActions = (actions) => h('div', { class: 'vh-a' }, h('button', { type: 'button', class: 'btn gh ico', id: 'btn-custom', title: 'Customise this screen (,)', 'aria-label': 'Customise this screen', 'aria-pressed': String(!!ui.panel), on: { click: () => (ui.panel ? D.closePanel() : D.customise()) } }, ic('sliders')), actions || null);
  D.head = (eyebrow, title, lede, actions) => { const quiet = ui.tab === 'setup' || ui.tab === 'guide'; return h('header', { class: 'vh' }, h('div', { class: 'vh-t' }, eyebrow ? h('div', { class: 'eyebrow' }, eyebrow) : null, h('div', { class: 'vh-1' }, h('h1', { class: 'title' }, title), quiet ? null : D.spaceChip()), lede ? h('p', { class: 'lede' }, lede) : null), quiet ? (actions ? h('div', { class: 'vh-a' }, actions) : null) : D.headActions(actions)); };
  D.tabsBar = function (tabs, cur, onPick, tools, aria) {
    return h('div', { class: 'bar' }, h('div', { class: 'tabs', role: 'tablist', 'aria-label': aria || 'Lists' }, tabs.map((t) => h('button', { type: 'button', class: 'tab' + (t.late && t.n ? ' late' : ''), role: 'tab', 'aria-selected': String(t.id === cur), 'data-tab': t.id, title: t.title || null, on: { click: () => onPick(t.id) } }, t.label, t.n != null ? h('span', { class: 'n', text: t.n }) : null, t.x ? h('span', { class: 'x', text: t.x }) : null))), tools ? h('div', { class: 'tools' }, tools) : null);
  };
  D.findBox = (ph) => h('label', { class: 'find' }, ic('search', 'sm'), h('input', { type: 'search', id: 'find', value: ui.filt.q, placeholder: ph || 'Find in this list', 'aria-label': ph || 'Find in this list', autocomplete: 'off', on: { input: (ev) => { ui.filt.q = ev.target.value; ui.kb = -1; D.render(); }, keydown: (ev) => { if (ev.key === 'Escape') { ev.stopPropagation(); if (ui.filt.q) { ui.filt.q = ''; D.render(); } else ev.target.blur(); } } } }));
  D.empty = (title, body, action) => h('div', { class: 'empty' }, h('b', { text: title }), body, action ? h('div', { style: 'margin-top:14px' }, action) : null);
  const moreBtn = (key, total, step) => (total > (ui.lim[key] || step) ? h('button', { type: 'button', class: 'more', text: 'Show ' + Math.min(step, total - (ui.lim[key] || step)) + ' more of ' + total, on: { click: () => { ui.lim[key] = (ui.lim[key] || step) + step; D.render(); } } }) : null);
  const cut = (key, rows, step) => rows.slice(0, ui.lim[key] || step);
  D.group = function (key, label, rows, draw, o) {
    o = o || {};
    const shut = !!P.collapsed[key] && !ui.filt.q, step = o.step || 40;
    return h('section', { class: 'grp' + (o.late ? ' late' : ''), id: 'sec-' + key },
      h('div', { class: 'bh' }, h('button', { type: 'button', class: 'grp-h', 'aria-expanded': String(!shut), on: { click: () => { P.collapsed[key] = !shut; D.savePrefs(); D.render(); } } }, ic('down', 'sm'), o.color ? h('i', { class: 'dot', style: '--c:' + o.color }) : o.icon ? ic(o.icon, 'sm ld') : null, h('span', { text: label }), h('span', { class: 'n', text: rows.length }), o.note ? h('span', { class: 'note', text: o.note }) : null), o.act || null),
      shut ? null : [cut(key, rows, step).map(draw), moreBtn(key, rows.length, step)]);
  };
  const dayHead = (y, n) => h('div', { class: 'day-h' + (y === D.TODAY ? ' today' : ''), 'data-day': y }, y === D.TODAY ? 'Today' : y === D.addDays(D.TODAY, 1) ? 'Tomorrow' : y === D.addDays(D.TODAY, -1) ? 'Yesterday' : D.DOWL[D.dow(y)], h('span', { class: 'n', text: D.shortD(y) + (y.slice(0, 4) !== D.TODAY.slice(0, 4) ? ' ' + y.slice(0, 4) : '') }), S.holMap[y] ? h('span', { class: 'tag soon', text: S.holMap[y] }) : null, n != null ? h('span', { class: 'n', style: 'margin-left:auto', text: n }) : null);

  /* ---------- jump strip: one click to any section of a long page, and it shows where you are ---------- */
  const stickH = () => { let n = 0; for (const el of D.$$('#pane .bar, #pane .jb')) if (getComputedStyle(el).position === 'sticky') n += el.offsetHeight; return n; };
  D.jumpTo = function (id, key) {
    if (key && P.collapsed[key]) { P.collapsed[key] = false; D.savePrefs(); D.renderNow(); }
    const pane = D.$('#pane'), el = document.getElementById(id); if (!el) return;
    ui.jbPick = id;
    pane.scrollTo({ top: Math.max(0, pane.scrollTop + el.getBoundingClientRect().top - pane.getBoundingClientRect().top - stickH() - 4), behavior: P.motion === false ? 'auto' : 'smooth' });
  };
  D.jumpBar = function (items, o) {
    if (P.jump === false || items.length < 2 || (o && o.rows && o.rows < 9)) return null; /* a list that fits the screen needs no shortcuts */
    const keyed = items.filter((it) => it.key), anyShut = keyed.some((it) => P.collapsed[it.key]);
    return h('nav', { class: 'jb', 'aria-label': 'Jump to a section' }, h('span', { class: 'jb-l', text: 'Jump to' }),
      h('div', { class: 'jb-s' }, items.map((it) => h('button', { type: 'button', class: 'jb-i' + (it.late ? ' late' : ''), 'data-to': it.id, on: { click: () => D.jumpTo(it.id, it.key) } }, it.color ? h('i', { class: 'dot', style: '--c:' + it.color }) : null, h('span', { text: it.label }), it.n != null ? h('span', { class: 'n', text: it.n }) : null))),
      o && o.fold && keyed.length ? h('button', { type: 'button', class: 'lk jb-f', text: anyShut ? 'Expand all' : 'Collapse all', on: { click: () => { for (const it of keyed) P.collapsed[it.key] = !anyShut; D.savePrefs(); D.render(); } } }) : null);
  };
  D.spy = function () {
    const pane = D.$('#pane'), jb = pane && pane.querySelector('.jb'); if (!jb) return;
    const btns = D.$$('.jb-i', jb), box = pane.getBoundingClientRect(), lim = box.top + stickH() + 28, atEnd = pane.scrollTop > 0 && pane.scrollTop + pane.clientHeight >= pane.scrollHeight - 2; let cur = null;
    for (const b of btns) { const el = document.getElementById(b.getAttribute('data-to')); if (el && el.getBoundingClientRect().top <= lim) cur = b; }
    /* at the very bottom the last sections can never reach the top: mark the one that was asked for, or the last one in view */
    if (atEnd) { const asked = ui.jbPick && btns.find((b) => b.getAttribute('data-to') === ui.jbPick); if (asked) cur = asked; else for (const b of btns) { const el = document.getElementById(b.getAttribute('data-to')); if (el && el.getBoundingClientRect().top < box.bottom - 40) cur = b; } }
    else if (ui.jbPick && cur && cur.getAttribute('data-to') !== ui.jbPick) { const el = document.getElementById(ui.jbPick); if (!el || Math.abs(el.getBoundingClientRect().top - lim) > 80) ui.jbPick = null; }
    for (const b of btns) { const on = b === cur; if (b.classList.contains('on') !== on) { b.classList.toggle('on', on); if (on) { const sc = b.parentNode, l = b.offsetLeft - sc.offsetLeft; if (l < sc.scrollLeft || l + b.offsetWidth > sc.scrollLeft + sc.clientWidth) sc.scrollLeft = Math.max(0, l - 24); } } }
  };

  /* ---------- Tasks ---------- */
  const TASK_TABS = ['open', 'waiting', 'upcoming', 'done'];
  const waitLate = (rows) => rows.filter(D.late).length;
  const toggleIn = (list, v) => { const i = list.indexOf(v); if (i >= 0) list.splice(i, 1); else list.push(v); };
  const touchFilter = () => { ui.view = ''; ui.kb = -1; D.render(); };
  D.touchFilter = touchFilter;
  const curSub = () => (TASK_TABS.includes(P.sub.tasks) ? P.sub.tasks : 'open');

  /* ---------- slicers: every filter value is on the page with its count; one click slices, another clears ---------- */
  const setF = (k, v) => { const f = ui.filt; if (k === 'due') f.due = f.due === v ? '' : v; else if (k === 'pin') f.pin = !f.pin; else { if (!Array.isArray(f[k])) f[k] = []; toggleIn(f[k], v); } if (D.guideDone) D.guideDone('slice'); touchFilter(); };
  const lead = (x) => (x.pri ? h('span', { class: 'pf ' + (x.pri === 'Critical' ? 'p0' : x.pri === 'High' ? 'p1' : x.pri === 'Low' ? 'p3' : 'p2') }, ic('flag', 'sm')) : x.icon ? ic(x.icon, 'sm') : x.dot ? h('i', { class: 'dot', style: '--c:' + x.dot }) : null);
  D.tile = (x, onClick) => h('button', { type: 'button', class: 'st' + (x.tone ? ' ' + x.tone : '') + (!x.n && !x.on ? ' zero' : ''), 'aria-pressed': String(!!x.on), title: x.label + ': ' + x.n + (x.on ? '. Click to clear.' : ''), on: { click: onClick } }, lead(x), h('span', { text: x.label }), P.slc.counts !== false && x.n != null ? h('span', { class: 'n', text: x.n }) : null);
  function slicerPop(anchor, k, label) {
    D.pop(anchor, function build(el) {
      el.textContent = ''; el.style.minWidth = '250px';
      const vals = D.facets(curSub())[k] || [], on = vals.filter((x) => x.on);
      el.append(h('h5', { text: label }));
      for (const x of vals) el.append(h('button', { type: 'button', class: 'mi' + (!x.n && !x.on ? ' zero' : ''), role: 'menuitemcheckbox', 'aria-checked': String(!!x.on), on: { click: () => { setF(k, x.v); build(el); } } }, lead(x), h('span', { text: x.label }), h('span', { class: 'r', text: x.n }), x.on ? ic('check', 'sm') : null));
      if (!vals.length) el.append(h('p', { style: 'padding:8px 10px;color:var(--ink-4);font-size:var(--fs-sm)', text: 'Nothing to slice by here yet.' }));
      if (on.length) el.append(h('div', { class: 'sep' }), D.mi('Clear ' + label.toLowerCase(), () => { if (k === 'due') ui.filt.due = ''; else ui.filt[k] = []; touchFilter(); }, { icon: 'x' }));
    }, { noFocus: true });
  }
  const dropSlicer = (k, label, vals) => { const on = vals.filter((x) => x.on); return h('button', { type: 'button', class: 'sdd' + (on.length ? ' on' : ''), 'aria-haspopup': 'true', title: 'Slice by ' + label.toLowerCase(), on: { click: (ev) => slicerPop(ev.currentTarget, k, label) } }, h('span', { class: 'k', text: label }), on.length ? h('span', { class: 'v', text: on.length === 1 ? on[0].label : on[0].label + ' +' + (on.length - 1) }) : null, ic('down', 'sm')); };
  D.slicerBar = function (sub) {
    const C = P.slc, F = D.facets(sub), small = window.innerWidth <= 760, side = D.slicerSide(), nf = D.filtCount(), groups = [];
    for (const [k, label] of D.SLICERS) {
      let mode = C[k] === 'tiles' || C[k] === 'dd' ? C[k] : 'off'; const vals = F[k] || [];
      if (mode === 'off' || !vals.length || (k === 'space' && (vals.length < 2 || ui.space !== 'All'))) continue;
      if (small) mode = 'dd';
      groups.push(h('div', { class: 'slc-g' + (mode === 'dd' ? ' dd' : ''), 'data-f': k }, mode === 'dd' ? dropSlicer(k, label, vals) : [h('span', { class: 'slc-l', text: label }), h('div', { class: 'slc-v' }, vals.map((x) => D.tile(x, () => setF(k, x.v))))]));
    }
    if (F.pinned || ui.filt.pin) groups.push(h('div', { class: 'slc-g dd', 'data-f': 'pin' }, D.tile({ label: 'Pinned', n: F.pinned, on: ui.filt.pin, icon: 'pin' }, () => setF('pin'))));
    if (!groups.length) return null;
    /* across the page: buttons first, the short dropdowns beside them, and categories on the line nearest the list */
    if (!side && !small) { const at = (g) => (g.getAttribute('data-f') === 'cat' && !g.classList.contains('dd') ? 2 : g.classList.contains('dd') ? 1 : 0); groups.sort((a, b) => at(a) - at(b)); const host = groups.filter((g) => at(g) === 0).pop(); if (host) for (const g of groups.filter((g) => at(g) === 1)) { host.querySelector('.slc-v').append(g); groups.splice(groups.indexOf(g), 1); } }
    return h('div', { class: 'slc' + (side ? ' col' : ''), id: 'slicers', role: 'group', 'aria-label': 'Slicers' }, groups,
      nf ? h('div', { class: 'slc-end' }, h('button', { type: 'button', class: 'lk', text: 'Clear all', on: { click: () => { const q = ui.filt.q; ui.filt = D.blankFilt(); ui.filt.q = q; touchFilter(); } } }), ui.view ? null : h('button', { type: 'button', class: 'lk', text: 'Save view', title: 'Keep this combination in the sidebar', on: { click: () => D.saveViewDialog() } })) : null);
  };
  function chips() {
    const f = ui.filt, out = [], chip = (k, label, off) => h('span', { class: 'chip' }, h('span', { class: 'k', text: k }), label, h('button', { type: 'button', 'aria-label': 'Remove slicer ' + label, on: { click: () => { off(); touchFilter(); } } }, ic('x', 'sm')));
    if (f.due) out.push(chip(D.CLOSED_S[f.due] ? 'Closed' : 'Due', D.DUE_S[f.due] || D.CLOSED_S[f.due] || (D.DUE_L[f.due] || '').replace(/^Due /, '') || D.pretty(f.due), () => { f.due = ''; }));
    for (const v of f.pri) out.push(chip('Priority', v, () => toggleIn(f.pri, v)));
    for (const v of f.cat) out.push(chip('Category', v || 'No category', () => toggleIn(f.cat, v)));
    for (const v of f.kind) out.push(chip('Type', D.KIND_L[v], () => toggleIn(f.kind, v)));
    for (const v of f.src) out.push(chip('Source', D.SRCL[v] || v, () => toggleIn(f.src, v)));
    for (const v of f.who) out.push(chip('Person', v, () => toggleIn(f.who, v)));
    for (const v of arr(f.space)) out.push(chip('Space', v, () => toggleIn(f.space, v)));
    if (f.pin) out.push(chip('Only', 'Pinned', () => { f.pin = false; }));
    if (!out.length) return null;
    return h('div', { class: 'chips' }, out, h('button', { type: 'button', class: 'lk', text: 'Clear all', on: { click: () => { const q = f.q; ui.filt = D.blankFilt(); ui.filt.q = q; touchFilter(); } } }), ui.view ? null : h('button', { type: 'button', class: 'lk', text: 'Save view', title: 'Keep this combination in the sidebar', on: { click: () => D.saveViewDialog() } }));
  }
  function quickAdd() {
    const val = ui.draft.qa || '', p = val ? D.parseLine(val, { task: true, cats: S.catNames, spaces: S.spaces.map((s) => s.id) }) : null;
    const go = () => { const v = clean(ui.draft.qa); if (!v) return; const q = D.parseLine(v, { task: true, cats: S.catNames, spaces: S.spaces.map((s) => s.id) }); if (!q.title) return; const f = { title: q.title }; if (q.due) f.due = q.due; if (q.opens) f.opens = q.opens; if (q.priority) f.priority = q.priority; if (q.cat) f.cat = q.cat; if (q.space) f.area = q.space; ui.draft.qa = ''; D.act.addTask(f); D.render(); };
    return [h('div', { class: 'add' }, ic('plus'), h('input', { type: 'text', id: 'qa', value: val, placeholder: 'Add a task. Try "Send the weekly report fri !high #Reports"', 'aria-label': 'Add a task', autocomplete: 'off', enterkeyhint: 'done', on: { input: (ev) => { ui.draft.qa = ev.target.value; D.render(); }, keydown: (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); go(); } else if (ev.key === 'Escape') { ui.draft.qa = ''; ev.target.blur(); D.render(); } } } }), val ? D.btn('Add', go, { cls: 'pr sm' }) : h('span', { class: 'hint' }, h('kbd', { text: 'N' }), ' for the full form'), h('button', { type: 'button', class: 'act', title: 'What can I type here?', 'aria-label': 'What can I type here?', on: { click: (ev) => D.pop(ev.currentTarget, (el) => { el.style.minWidth = '300px'; el.append(h('h5', { text: 'One line is enough' }), h('div', { class: 'qhelp' }, [['fri, tomorrow, 25 dec', 'sets the due date'], ['!high, !critical, !low', 'sets the priority'], ['#Reports', 'sets the category'], ['@work', 'sets the space'], ['from mon', 'hides the task until then']].map(([a, b]) => h('div', null, h('code', { text: a }), h('span', { text: b }))))); }, { right: true, noFocus: true }) } }, ic('help', 'sm'))),
      p && p.found.length ? h('div', { class: 'parse' }, 'Understood:', p.found.map((x) => h('span', { text: x }))) : null];
  }
  const card = (t, drag) => h('div', { class: 'card' + (ui.sel && ui.sel.id === t.id ? ' sel' : ''), role: 'button', tabindex: '0', draggable: drag ? 'true' : null, 'data-id': t.id, 'data-type': 'task', 'aria-label': 'Open task: ' + t.title, on: { click: () => D.open('task', t.id), keydown: (ev) => { if (ev.key === 'Enter') D.open('task', t.id); }, dragstart: (ev) => { ev.dataTransfer.setData('text/plain', t.id); ev.dataTransfer.effectAllowed = 'move'; } } },
    h('div', { class: 't' }, t.pin ? h('span', { class: 'pinm' }, ic('pin', 'sm')) : null, t.title), D.stamp(t), h('div', { class: 'm facts' }, D.facts(t).slice(0, 5), D.quadOf(t).manual && P.layout === 'matrix' ? h('span', { class: 'tag acc', title: 'You placed this one yourself', text: 'Placed' }) : null));
  const dropZone = (el, onDrop) => { el.addEventListener('dragover', (ev) => { ev.preventDefault(); el.classList.add('over'); }); el.addEventListener('dragleave', () => el.classList.remove('over')); el.addEventListener('drop', (ev) => { ev.preventDefault(); el.classList.remove('over'); const t = S.taskById[ev.dataTransfer.getData('text/plain')]; if (t) onDrop(t); }); return el; };
  function matrix(open) {
    const m = S.ws.matrix, rows = open.slice().sort(D.sorter()), by = { q1: [], q2: [], q3: [], q4: [] }; for (const t of rows) by[D.quadOf(t).q].push(t);
    return [h('div', { class: 'mx' }, D.QUADS.map((q) => dropZone(h('section', { class: 'mx-q ' + q[0], style: '--qc:' + D.quadColor(q[0]), 'aria-label': q[1] }, h('div', { class: 'mx-h' }, h('b', { text: q[1] }), h('span', { text: q[2] }), h('span', { class: 'n', text: by[q[0]].length })), h('div', { class: 'mx-l' }, by[q[0]].length ? cut('mx' + q[0], by[q[0]], 25).map((t) => card(t, true)) : h('p', { class: 'mx-0', text: 'Nothing here.' }), moreBtn('mx' + q[0], by[q[0]].length, 25))), (t) => { if (D.quadOf(t).q !== q[0]) D.act.patchTask(t, { quad: q[0] }, 'Moved to ' + q[1]); }))),
      h('p', { class: 'foot-n' }, 'Urgent means ' + (m.urgDays ? 'due within ' + plural(m.urgDays, 'day') : 'due today') + ' or overdue. Drag a card to place it yourself. ', h('button', { type: 'button', class: 'lk', id: 'mx-set', text: 'Change the rules', on: { click: () => D.openPanel('matrix') } }))];
  }
  function board(pool) {
    const by = P.group === 'none' || P.group === 'who' || P.group === 'src' ? 'due' : P.group, T = D.TODAY, groups = D.groupsOf(pool, by);
    if (by === 'due') { for (const k of ['today', 'week', 'nextweek', 'later']) if (!groups.some((g) => g.k === k)) groups.push({ k, label: D.BUCKET_L[k], rows: [] }); groups.sort((a, b) => D.DUE_KEYS.indexOf(a.k) - D.DUE_KEYS.indexOf(b.k)); }
    const fri = () => { const e = D.weekEnd(T); let d = e; while ((D.dow(d) === 0 || D.dow(d) === 6) && d > T) d = D.addDays(d, -1); return d > T ? d : e > T ? D.addDays(T, 1) : T; };
    const drop = (g) => (t) => {
      if (g.rows.includes(t)) return; /* back where it came from: nothing was asked for */
      if (by === 'due') { const d = g.k === 'today' ? T : g.k === 'week' ? fri() : g.k === 'nextweek' ? D.nextWeek() : g.k === 'later' ? D.nextWeek(2) : ''; if (g.k === 'overdue') D.toast('Tasks become overdue on their own. Drop it on another column to re-date it.'); else D.act.patchTask(t, { due: d, snooze: '' }, d ? 'Due ' + D.pretty(d) : 'Due date cleared'); return; }
      const v = g.label; if (by === 'cat') D.act.patchTask(t, { cat: v === 'No category' ? '' : v }, 'Category: ' + v); else if (by === 'pri') D.act.patchTask(t, { priority: v }, 'Priority: ' + v); else if (by === 'space') D.act.patchTask(t, { area: v === 'No space' ? '' : v }, 'Moved to ' + v);
    };
    return [h('div', { class: 'bd' }, groups.map((g) => dropZone(h('section', { class: 'bd-c', 'aria-label': g.label }, h('div', { class: 'bd-h' }, g.color ? h('i', { class: 'dot', style: '--c:' + g.color }) : null, g.label, h('span', { class: 'n', text: g.rows.length })), cut('bd' + g.k, g.rows, 30).map((t) => card(t, true)), moreBtn('bd' + g.k, g.rows.length, 30)), drop(g)))),
      h('p', { style: 'color:var(--ink-4);font-size:var(--fs-xs);margin-top:4px', text: by === 'due' ? 'Drag a card to another column to re-date it. Every move can be undone.' : 'Drag a card to another column to change its ' + D.GROUP_L[by].toLowerCase() + '.' })];
  }
  /* table layout: one row per task, columns line up, click a heading to sort */
  function table(rows) {
    const ts = P.tsort || { k: 'due', d: 1 }, showSpace = ui.space === 'All' && S.spaces.length > 1;
    const cols = [['title', 'Task'], ['pri', 'Priority'], ['cat', 'Category'], ['space', 'Space'], ['who', 'Person'], ['start', 'Start'], ['due', 'Due']].filter((c) => c[0] !== 'space' || showSpace);
    const val = { title: (t) => D.lc(t.title), pri: (t) => D.PR[t.priority], cat: (t) => D.lc(t.cat || '~'), space: (t) => D.lc(t.area || '~'), who: (t) => D.lc(t.who || '~'), start: (t) => t.opens || t.opened || '9', due: (t) => t.due || '9' };
    const get = val[ts.k] || val.due, sorted = rows.slice().sort((a, b) => { const x = get(a), y = get(b); return (x < y ? -1 : x > y ? 1 : 0) * (ts.d < 0 ? -1 : 1) || a.title.localeCompare(b.title); });
    const cell = { title: (t) => h('td', { class: 'tt-t' }, t.pin ? h('span', { class: 'pinm' }, ic('pin', 'sm')) : null, ui.filt.q ? D.mark(t.title) : t.title), pri: (t) => h('td', null, D.priChip(t.priority)), cat: (t) => h('td', null, D.catTag(t.cat)), space: (t) => h('td', null, t.area ? h('span', { class: 'cat' }, h('i', { class: 'dot ring', style: '--c:' + D.spaceColor(t.area) }), t.area) : null),
      who: (t) => h('td', { class: 'tt-w', text: (t.kind === 'waiting' ? 'Waiting' + (t.who ? ' on ' : '') : '') + (t.who || '') }), start: (t) => h('td', { class: 'num', text: D.shortD(t.opens || t.opened) }), due: (t) => h('td', { class: 'tt-d' }, D.stamp(t)) };
    return [h('div', { class: 'tt-wrap' }, h('table', { class: 'tt' }, h('thead', null, h('tr', null, h('th', { class: 'c0' }), cols.map(([k, l]) => h('th', { class: 'c-' + k, 'aria-sort': ts.k === k ? (ts.d < 0 ? 'descending' : 'ascending') : 'none' }, h('button', { type: 'button', title: 'Sort by ' + l.toLowerCase(), on: { click: () => { P.tsort = { k, d: ts.k === k ? -ts.d : 1 }; D.savePrefs(); D.render(); } } }, l, ts.k === k ? ic(ts.d < 0 ? 'down' : 'up', 'sm') : null))))),
      h('tbody', null, cut('tt', sorted, 100).map((t) => h('tr', { class: (ui.sel && ui.sel.id === t.id ? 'sel ' : '') + (t.status !== 'open' ? 'done' : ''), 'data-id': t.id, 'data-type': 'task', tabindex: '0', on: { click: () => D.open('task', t.id), keydown: (ev) => { if (ev.key === 'Enter' && ev.target === ev.currentTarget) D.open('task', t.id); } } }, h('td', { class: 'c0' }, D.check(t)), cols.map(([k]) => cell[k](t))))))), moreBtn('tt', sorted.length, 100)];
  }
  /* the list on screen as a spreadsheet file */
  D.exportCsv = function (rows) {
    const safe = (v) => { v = String(v == null ? '' : v); return /^[=+\-@\t\r]/.test(v) ? "'" + v : v; }, q = (v) => '"' + safe(v).replace(/"/g, '""') + '"';
    const head = ['Title', 'Status', 'Priority', 'Category', 'Space', 'Type', 'Person', 'Start', 'Due', 'Next step', 'Checklist', 'Link', 'Source', 'Added', 'Closed'];
    const lines = [head.map(q).join(',')].concat(rows.map((t) => [t.title, t.status === 'open' ? 'Open' : t.status === 'done' ? 'Done' : 'Removed', t.priority, t.cat, t.area, D.KIND_L[D.kindOf(t)], t.who, t.opens || t.opened, t.due, t.next, t.subs.length ? t.subs.filter((x) => x.d).length + '/' + t.subs.length : '', t.link, D.SRCL[D.srcOf(t)] || '', t.opened, t.closed].map(q).join(',')));
    return D.saveFile('duedesk-tasks-' + D.TODAY + '.csv', '\uFEFF' + lines.join('\r\n'), 'text/csv');
  };
  /* several tasks at once */
  D.bulkBar = function () {
    let el = document.getElementById('bulk');
    if (!ui.multi || ui.tab !== 'tasks') { if (el) el.remove(); if (ui.tab !== 'tasks') ui.multi = null; return; }
    if (!el) { el = h('div', { id: 'bulk', class: 'bulk', role: 'toolbar', 'aria-label': 'Actions for the selected tasks' }); document.body.append(el); }
    el.textContent = '';
    const ts = Array.from(ui.multi).map((id) => S.taskById[id]).filter(Boolean), n = ts.length, vis = D.listIds('task'), off = ts.filter((t) => !vis.includes(t.id)).length, all = vis.length > 0 && vis.every((id) => ui.multi.has(id)), end = () => { ui.multi = null; D.render(); };
    const run = (patch, msg) => { if (!n) { D.toast('Tick some tasks first.'); return; } D.act.patchMany(ts, patch, msg); end(); };
    /* a task that is closed already keeps the day it was closed */
    const shut = (status, word) => { const go = ts.filter((t) => t.status !== status), left = n - go.length; if (!n) { D.toast('Tick some tasks first.'); return; } if (go.length) D.act.patchMany(go, { status, closed: T, closed_by: 'me', snooze: '', hint: '' }, plural(go.length, 'task') + ' ' + word + (left ? '. ' + left + (left === 1 ? ' was' : ' were') + ' already' : '')); else D.toast(n === 1 ? 'That one is closed already.' : 'All of them are closed already.'); end(); };
    const menu = (label, icon, build) => h('button', { type: 'button', class: 'btn sm', on: { click: (ev) => D.pop(ev.currentTarget, build, { noFocus: true }) } }, ic(icon, 'sm'), h('span', { class: 'lbl', text: label }));
    const T = D.TODAY, nm = D.nextWeek();
    el.append(h('b', { class: 'num', text: n + ' selected' }),
      off ? h('button', { type: 'button', class: 'lk', id: 'bulk-off', title: 'A search, a slicer or a closed group hides them. Click to leave them out.', text: off + ' out of sight, leave out', on: { click: () => { ui.multi = new Set(vis.filter((id) => ui.multi.has(id))); D.render(); } } }) : null, /* a search or a slicer does not empty the selection, so it says what it holds */
      h('button', { type: 'button', class: 'lk', text: all ? 'Select none' : 'Select all ' + vis.length, on: { click: () => { ui.multi = new Set(all ? [] : Array.from(ui.multi).concat(vis)); D.render(); } } }), h('span', { class: 'sp' }),
      D.btn('Complete', () => shut('done', 'marked complete'), { cls: 'sm pr', icon: 'check' }),
      menu('Due', 'calendar', (p) => p.append(h('h5', { text: 'Set the due date' }), D.mi('Today', () => run({ due: T, snooze: '' }, 'Due today'), { right: D.pretty(T) }), D.mi('Tomorrow', () => run({ due: D.addDays(T, 1), snooze: '' }, 'Due tomorrow'), { right: D.pretty(D.addDays(T, 1)) }), D.mi('Next week', () => run({ due: nm, snooze: '' }, 'Due ' + D.pretty(nm)), { right: D.pretty(nm) }),
        D.pickDate('Pick a due date', '', (v) => run({ due: v, snooze: '' }, 'Due ' + D.pretty(v))), D.mi('No due date', () => run({ due: '' }, 'Due date cleared'), { icon: 'x' }))),
      menu('Priority', 'flag', (p) => p.append(h('h5', { text: 'Set the priority' }), D.PRI.map((x) => D.mi(x, () => run({ priority: x }, 'Priority: ' + x))))),
      menu('Category', 'group', (p) => p.append(h('h5', { text: 'Set the category' }), S.catNames.map((c) => D.mi(c, () => run({ cat: c }, 'Category: ' + c), { dot: D.catColor(c) })))),
      S.spaces.length > 1 ? menu('Space', 'side', (p) => p.append(h('h5', { text: 'Move to' }), S.spaces.map((sp) => D.mi(sp.id, () => run({ area: sp.id }, 'Moved to ' + sp.id), { dot: D.spaceColor(sp.id) })))) : null,
      D.btn('Remove', () => { if (!n) { D.toast('Tick some tasks first.'); return; } D.ask('Remove ' + plural(n, 'task') + '?', (off ? off + ' of them ' + (off === 1 ? 'is' : 'are') + ' not in the list you see now. ' : '') + 'They move to the Done list as removed. You can undo straight after.', 'Remove', () => shut('dropped', 'removed'), true); }, { cls: 'sm gh dg', icon: 'trash' }),
      h('button', { type: 'button', class: 'btn sm gh ico', title: 'Stop selecting (Esc)', 'aria-label': 'Stop selecting', on: { click: end } }, ic('x', 'sm')));
  };
  D.views.tasks = function (w) {
    const pool = D.pool(), B = D.buckets(pool), sub = curSub(), nf = D.filtCount(), C = P.slc, small = window.innerWidth <= 760;
    const v = ui.view && arr(S.ws.views).find((x) => x.id === ui.view);
    const pick = (id) => { P.sub.tasks = id; ui.kb = -1; ui.multi = null; D.savePrefs(); D.render(); D.$('#pane').scrollTop = 0; };
    const layout = sub === 'open' ? P.layout : P.layout === 'table' ? 'table' : 'list';
    const showSlc = C.show !== false, side = D.slicerSide();
    const foldKeys = () => D.groupsOf(pool, P.group).map((g) => 'g-' + g.k);
    const tools = [D.findBox('Find a task'),
      h('button', { type: 'button', class: 'btn gh' + (showSlc || nf ? ' on' : ''), title: (showSlc ? 'Hide' : 'Show') + ' the slicers (F)', id: 'btn-filter', 'aria-pressed': String(showSlc), on: { click: () => { C.show = !showSlc; D.savePrefs(); D.render(); } } }, ic('sliders', 'sm'), h('span', { class: 'lbl', text: 'Slicers' }), nf ? h('span', { class: 'n', text: nf }) : null),
      h('button', { type: 'button', class: 'btn gh', title: 'Group and sort', on: { click: (ev) => D.pop(ev.currentTarget, (el) => { el.append(h('h5', { text: 'Group by' }), Object.keys(D.GROUP_L).map((k) => D.mi(D.GROUP_L[k], () => { D.savePrefs({ group: k }); D.render(); }, { checked: P.group === k })), h('div', { class: 'sep' }), h('h5', { text: 'Sort by' }), Object.keys(D.SORT_L).map((k) => D.mi(D.SORT_L[k], () => { D.savePrefs({ sort: k }); D.render(); }, { checked: P.sort === k }))); }, { right: true, noFocus: true }) } }, ic('sort', 'sm'), h('span', { class: 'lbl', text: D.GROUP_L[P.group] || 'Group' })),
      D.seg([['list', 'List', 'list'], ['table', 'Table', 'table'], ['board', 'Board', 'board'], ['matrix', 'Matrix', 'matrix']], P.layout, (x) => { D.savePrefs({ layout: x }); if (x === 'board' || x === 'matrix') P.sub.tasks = 'open'; D.render(); }, 'Layout'),
      h('button', { type: 'button', class: 'btn gh ico', title: 'More: select several, export, print', 'aria-label': 'More list actions', id: 'btn-more', on: { click: (ev) => D.pop(ev.currentTarget, (el) => { el.append(
        D.mi(ui.multi ? 'Stop selecting' : 'Select several tasks', () => { ui.multi = ui.multi ? null : new Set(); if (P.layout !== 'list') D.savePrefs({ layout: 'list' }); D.render(); }, { icon: 'select' }),
        h('div', { class: 'sep' }), D.mi('Export this list as a spreadsheet', () => D.exportCsv(sub === 'open' ? B.open.slice().sort(D.sorter()) : B[sub]), { icon: 'download' }), (window.CairnHost || window.DocketHost) ? null : D.mi('Print this list', () => { D.closePop(); setTimeout(() => window.print(), 60); }, { icon: 'print' }),
        h('div', { class: 'sep' }), D.mi('Expand every group', () => { for (const k of foldKeys()) P.collapsed[k] = false; D.savePrefs(); D.render(); }, { icon: 'down' }), D.mi('Collapse every group', () => { for (const k of foldKeys()) P.collapsed[k] = true; D.savePrefs(); D.render(); }, { icon: 'right' }),
        h('div', { class: 'sep' }), D.mi('Choose the slicers', () => D.openPanel('slicers'), { icon: 'sliders' }), D.mi('Choose what a row shows', () => D.openPanel('rows'), { icon: 'rows' })); }, { right: true, noFocus: true }) } }, ic('more', 'sm'))];
    const dueWords = (B, more) => { const t = B.today.length, w = B.week.length; if (!t && !w) return more ? 'Nothing else is due this week.' : 'Nothing is due this week.'; return (t ? t + ' due today' : '') + (t && w ? ', ' : '') + (w ? w + (t ? ' more' : ' due') + ' later this week' : '') + '.'; };
    const od = B.overdue, oldest = od.length ? D.diff(od.map((t) => t.due).sort()[0], D.TODAY) : 0, soon = B.today.length + B.week.length, wl = waitLate(B.waiting);
    const says = { open: od.length ? [h('span', { class: 'late', text: od.length + ' overdue' }), od.length > 1 ? ', the oldest ' + plural(oldest, 'day') + ' late. ' : ', ' + plural(oldest, 'day') + ' late. ', dueWords(B, true)] : [dueWords(B, false), ' Nothing is overdue.'], waiting: [D.TAB_N.waiting, wl ? h('span', { class: 'late', text: ' ' + wl + (wl === 1 ? ' is' : ' are') + ' past due.' }) : null], upcoming: D.TAB_N.upcoming, done: 'Closed in the last ' + P.doneDays + ' days, newest first.' };
    w.append(D.head(v ? ['Saved view', h('button', { type: 'button', class: 'lk', style: 'padding:0 4px;letter-spacing:0;text-transform:none', text: 'Delete view', on: { click: () => { ui.view = ''; D.act.saveWs({ views: arr(S.ws.views).filter((x) => x.id !== v.id) }, 'View deleted'); } } })] : null, v ? v.name : 'Tasks', says[sub],
      [D.btn('New task', () => D.newTask(), { cls: 'pr fabdup', icon: 'plus', title: 'New task (N)' })]));
    w.append(D.tabsBar(TASK_TABS.map((id) => ({ id, label: D.BUCKET_L[id], n: B[id].length, title: D.TAB_N[id], x: id === 'waiting' && wl ? wl + ' late' : '' })), sub, pick, tools, 'Task lists'));
    const bar = showSlc ? D.slicerBar(sub) : null;
    let body = w;
    if (bar && side) { body = h('div', { class: 'slc-main' }); w.append(h('div', { class: 'with-slc' }, bar, body)); }
    else if (bar) w.append(bar); else w.append(chips());
    if (sub === 'open' && layout !== 'matrix') body.append(quickAdd());
    const none = () => { const el = nf || ui.filt.q || v ? null : D.elsewhere((sp) => S.tasks.filter((t) => t.area === sp && D.inTab(t, sub)).length); return el ? D.empty('Nothing ' + { open: 'open', waiting: 'waiting', upcoming: 'coming up', done: 'closed lately' }[sub] + ' in ' + ui.space, el.text + '.', el.btn) : D.empty(nf || ui.filt.q ? 'No task matches' : sub === 'done' ? 'Nothing closed lately' : 'Nothing here', nf || ui.filt.q ? 'Loosen the slicers or clear the search.' : sub === 'open' ? (layout === 'matrix' ? 'Add a task, and it shows up in one of the four boxes.' : 'Add a task on the line above.') : D.BUCKET_N[sub] || '', nf || ui.filt.q ? D.btn('Clear the slicers', () => { ui.filt = D.blankFilt(); touchFilter(); }) : sub === 'open' && layout === 'matrix' ? D.btn('New task', () => D.newTask(), { cls: 'pr', icon: 'plus' }) : null); };
    if (sub === 'open') {
      const boxes = S.ws.matrix.waiting ? B.open.concat(B.waiting) : B.open; if (layout === 'matrix' && boxes.length) { body.append(matrix(boxes)); return; }
      if (!B.open.length) { body.append(none()); return; }
      if (layout === 'board') { body.append(board(pool)); return; }
      if (layout === 'table') { body.append(table(B.open)); return; }
      const groups = D.groupsOf(pool, P.group);
      /* the Due slicer already names these groups, so the jump row only appears when it adds something */
      if (P.group !== 'due' || !showSlc || C.due !== 'tiles' || small) { const jb = D.jumpBar(groups.map((g) => ({ id: 'sec-g-' + g.k, key: 'g-' + g.k, label: g.label, n: g.rows.length, late: g.late, color: g.color })), { fold: true, rows: B.open.length }); if (jb) body.append(jb); }
      for (const g of groups) body.append(D.group('g-' + g.k, g.label, g.rows, (t) => D.taskRow(t, { noCat: P.group === 'cat' }), { late: g.late, color: g.color, note: P.group === 'due' && g.k === 'later' ? D.BUCKET_N[g.k] : '', act: g.late && g.rows.length > 1 ? h('button', { type: 'button', class: 'lk', title: 'One at a time, with one key each (B)', on: { click: () => D.backlog(g.rows) } }, 'Clear them one by one') : null }));
      return;
    }
    const rows = B[sub];
    if (!rows.length) { body.append(none()); return; }
    if (layout === 'table') { body.append(table(rows)); return; }
    if (sub === 'upcoming') { const m = new Map(); for (const t of cut('up', rows, 60)) { if (!m.has(t.opens)) m.set(t.opens, []); m.get(t.opens).push(t); } for (const [d, ts] of m) body.append(h('div', { class: 'day-h' }, 'Opens ' + D.pretty(d), h('span', { class: 'n', text: D.rel(d) })), ts.map((t) => D.taskRow(t))); body.append(moreBtn('up', rows.length, 60)); return; }
    if (sub === 'done') { const m = new Map(); for (const t of cut('done', rows, 60)) { const k = t.closed || ''; if (!m.has(k)) m.set(k, []); m.get(k).push(t); } for (const [d, ts] of m) body.append(d ? dayHead(d, ts.length) : h('div', { class: 'day-h' }, 'No close date'), ts.map((t) => D.taskRow(t))); body.append(moreBtn('done', rows.length, 60), h('p', { style: 'color:var(--ink-4);font-size:var(--fs-xs);padding:12px 4px', text: 'Showing the last ' + P.doneDays + ' days. Search to reach older tasks, or change the range in Settings.' })); return; }
    /* Waiting: by person, the longest wait first, so one message can cover everything they owe */
    const by = new Map(); for (const t of rows) { const k = D.people(t.who)[0] || 'Nobody named'; if (!by.has(k)) by.set(k, []); by.get(k).push(t); }
    const since = (list) => 'longest wait ' + plural(Math.max(...list.map((t) => (t.opened || t.opens ? D.diff(t.opened || t.opens, D.TODAY) : 0))), 'day'), wg = Array.from(by.entries()), many = wg.filter((x) => x[1].length > 1 && x[0] !== 'Nobody named');
    for (const [k, list] of many) body.append(D.group('w-' + k, k, list, (t) => D.taskRow(t, { noWho: true }), { note: since(list), icon: 'user' }));
    const ones = wg.filter((x) => !many.includes(x)).reduce((a, x) => a.concat(x[1]), []); if (ones.length) body.append(D.group('w-ones', many.length ? 'One thing each' : 'Longest wait first', ones, (t) => D.taskRow(t), { note: since(ones) }));
  };

  /* ---------- Events ---------- */
  const dayItems = (y) => {
    const L = P.calLayers, out = [];
    if (L.events) for (const e of D.eventsIn()) if (e.date === y && !e.merged) out.push({ type: 'event', x: e, time: D.evTime(e) || '' });
    if (L.tasks) for (const t of S.tasks) if (t.due === y && D.inScope(t.area) && (t.status === 'open' || (L.done && t.status === 'done')) && (!ui.filt.q || D.hitTask(t, ui.filt.q))) out.push({ type: 'task', x: t, time: '' });
    out.sort((a, b) => (a.type === b.type ? 0 : a.type === 'event' ? -1 : 1) || (a.time || '00').localeCompare(b.time || '00'));
    return out;
  };
  D.views.events = function (w) {
    const T = D.TODAY, mode = P.cal === 'month' ? 'month' : 'agenda', L = P.calLayers;
    const all = D.eventsIn().filter((e) => !e.merged), ahead = all.filter((e) => e.date >= T), todayN = ahead.filter((e) => e.date === T).length;
    const layer = (k, label) => h('button', { type: 'button', class: 'st', 'aria-pressed': String(!!L[k]), on: { click: () => { L[k] = !L[k]; D.savePrefs(); D.render(); } } }, h('span', { text: label }));
    w.append(D.head(null, 'Events', [h('b', { text: plural(todayN, 'event') + ' today' }), ', ' + ahead.length + ' ahead. Tasks with a due date share the same calendar.'],
      [D.btn('New event', () => D.newEvent(), { cls: 'pr fabdup', icon: 'plus' })]));
    w.append(h('div', { class: 'bar' }, h('div', { class: 'tabs' }, h('div', { class: 'slc flat', role: 'group', 'aria-label': 'Show on the calendar' }, h('div', { class: 'slc-g' }, h('span', { class: 'slc-l', text: 'Show' }), h('div', { class: 'slc-v' }, layer('events', 'Events'), layer('tasks', 'Task due dates'), layer('done', 'Done tasks'), layer('holidays', 'Holidays'))))), h('div', { class: 'tools' }, D.findBox('Find an event'), D.seg([['agenda', 'Agenda', 'list'], ['month', 'Month', 'calendar']], mode, (x) => { D.savePrefs({ cal: x }); D.render(); }, 'Calendar layout'))));
    if (mode === 'agenda') {
      /* on a wide screen two small months stand beside the agenda; a click goes to that day */
      const mon = (n) => D.addMonths(T.slice(0, 7) + '-01', n).slice(0, 7), info = (y) => { const X = dayItems(y); return X.length ? { cls: 'has', tip: plural(X.length, 'item') } : null; };
      w = D.twoCol(w, D.sideOn() ? h('aside', { class: 'sidecal', 'aria-label': 'Months' }, [0, 1, 2].map((n) => D.miniMonth(mon(n), info, (y) => { if (y < T) ui.agPast = true; ui.lim.ag = Math.max(ui.lim.ag || 21, 90); ui.calDay = y; ui.calJump = true; D.render(); }))) : null);
      const days = new Set(); for (const e of all) if (e.date >= T || ui.agPast) days.add(e.date);
      if (L.tasks) for (const t of S.tasks) if (t.status === 'open' && t.due && (t.due >= T || ui.agPast) && D.inScope(t.area) && (!ui.filt.q || D.hitTask(t, ui.filt.q))) days.add(t.due);
      if (L.holidays) for (const d of Object.keys(S.holMap)) if (d >= T && D.diff(T, d) <= 60) days.add(d);
      days.add(T);
      const list = Array.from(days).sort(), horizon = ui.lim.ag || 21; let shown = 0;
      if (!ui.agPast && (all.some((e) => e.date < T))) w.append(h('button', { type: 'button', class: 'more', text: 'Show earlier days', on: { click: () => { ui.agPast = true; D.render(); } } }));
      let more = false; for (const y of list) { const items = dayItems(y); if (!items.length && y !== T && !(L.holidays && S.holMap[y])) continue; if (shown >= horizon) { more = true; break; } shown++;
        w.append(dayHead(y, items.length || null)); if (!items.length) w.append(h('p', { style: 'padding:12px 6px;color:var(--ink-4);font-size:var(--fs-sm);border-bottom:1px solid var(--rule)', text: y === T ? 'Nothing scheduled today.' : 'Public holiday.' }));
        for (const it of items) w.append(it.type === 'event' ? D.eventRow(it.x) : D.taskRow(it.x)); }
      if (more) w.append(h('button', { type: 'button', class: 'more', text: 'Show later days', on: { click: () => { ui.lim.ag = horizon + 21; D.render(); } } }));
      if (ui.calDay && ui.calJump) { const y = ui.calDay; ui.calJump = false; setTimeout(() => { const el = D.$('[data-day="' + y + '"]'); if (el) el.scrollIntoView({ block: 'start' }); }, 0); }
      return;
    }
    const ym = /^\d{4}-\d{2}$/.test(ui.calMonth) ? ui.calMonth : T.slice(0, 7), first = ym + '-01', start = D.weekStart(first), end = D.weekEnd(D.monthEnd(first));
    const move = (n) => { ui.calMonth = D.addMonths(first, n).slice(0, 7); ui.calDay = ''; D.render(); };
    w.append(h('div', { class: 'cal-h' }, h('h2', { text: D.MONL[Number(ym.slice(5)) - 1] + ' ' + ym.slice(0, 4) }), D.btn('Today', () => { ui.calMonth = T.slice(0, 7); ui.calDay = T; D.render(); }), h('button', { type: 'button', class: 'btn ico', 'aria-label': 'Previous month', on: { click: () => move(-1) } }, ic('left', 'sm')), h('button', { type: 'button', class: 'btn ico', 'aria-label': 'Next month', on: { click: () => move(1) } }, ic('right', 'sm'))));
    const grid = h('div', { class: 'cal', role: 'grid', 'aria-label': 'Month' }); for (let i = 0; i < 7; i++) grid.append(h('div', { class: 'cal-dn', text: D.DOW[D.dow(D.addDays(start, i))] }));
    const small = window.innerWidth <= 760, cap = small ? 2 : 3;
    for (let y = start; y <= end; y = D.addDays(y, 1)) {
      const items = dayItems(y), wk = D.dow(y) === 0 || D.dow(y) === 6, hol = L.holidays && S.holMap[y];
      grid.append(h('button', { type: 'button', class: 'cal-d' + (y.slice(0, 7) !== ym ? ' out' : '') + (wk ? ' we' : '') + (hol ? ' hol' : '') + (y === T ? ' is-today' : '') + (y === ui.calDay ? ' is-sel' : ''), 'aria-label': D.longD(y) + ', ' + plural(items.length, 'item') + (hol ? ', ' + hol : ''), on: { click: () => { ui.calDay = y; D.render(); } } },
        h('span', { class: 'cal-n', text: Number(y.slice(8)) }), hol && !small ? h('span', { class: 'cal-e h', text: hol }) : null,
        items.slice(0, cap).map((it) => it.type === 'event' ? h('span', { class: 'cal-e', style: '--c:' + D.spaceColor(it.x.area), text: (it.time ? it.time + ' ' : '') + it.x.title }) : h('span', { class: 'cal-e t' + (it.x.status !== 'open' ? ' done' : y < T ? ' late' : ''), style: '--c:' + D.catColor(it.x.cat), text: it.x.title })),
        items.length > cap ? h('span', { class: 'cal-x', text: '+' + (items.length - cap) + ' more' }) : null));
    }
    w.append(grid);
    const sel = ui.calDay && ui.calDay >= start && ui.calDay <= end ? ui.calDay : ym === T.slice(0, 7) ? T : '';
    if (sel) { const items = dayItems(sel); w.append(dayHead(sel, items.length), items.length ? items.map((it) => (it.type === 'event' ? D.eventRow(it.x) : D.taskRow(it.x))) : h('p', { style: 'padding:14px 6px;color:var(--ink-4);font-size:var(--fs-sm)', text: 'Nothing on this day.' }), h('div', { style: 'padding:12px 4px' }, D.btn('Add an event on ' + D.shortD(sel), () => D.newEvent(sel), { cls: 'sm', icon: 'plus' }), ' ', D.btn('Add a task due ' + D.shortD(sel), () => D.newTask({ due: sel }), { cls: 'sm', icon: 'plus' }))); }
  };

  /* ---------- Mail ---------- */
  D.views.mail = function (w) {
    let rows = D.mailIn(); const boxes = Array.from(new Set(S.mailRows.map((r) => r.box).filter(Boolean)));
    const scoped = rows; if (!(ui.box && boxes.includes(ui.box))) ui.box = '';
    const cutMail = (list, but) => list.filter((r) => (but === 'box' || !ui.box || r.box === ui.box) && (but === 'pri' || !ui.mpri || r.priority === ui.mpri) && (but === 'att' || !D.ATT[ui.matt] || D.ATT[ui.matt][1](r))); rows = cutMail(scoped);
    const M = D.mailTabs(rows), keys = Object.keys(D.MAIL_L).filter((k) => k === 'action' || M[k].length), sub = keys.includes(P.sub.mail) ? P.sub.mail : 'action';
    const total = rows.length, handled = rows.filter((r) => clean(r.action) && r.kind !== 'auto' && !D.outstanding(r)).length, days = S.mailDocs.length ? D.diff(S.mailDocs.map((d) => d.date).sort()[0], D.TODAY) + 1 : 0;
    w.append(D.head(null, 'Mail', [M.action.length ? h('b', { text: plural(M.action.length, 'thread') + (M.action.length === 1 ? ' needs' : ' need') + ' an answer' }) : h('b', { text: 'Nothing is waiting for an answer' }), '. ' + handled + ' handled, ' + total + ' threads logged' + (days ? ' over ' + plural(days, 'day') : '') + '.'],
      S.mode === 'claude' || S.inbox.length ? [D.btn('Tell Claude', () => D.tellDialog(), { icon: 'chat' })] : null));
    w.append(D.tabsBar(keys.map((k) => ({ id: k, label: D.MAIL_L[k], n: M[k].length, late: false })), sub, (id) => { P.sub.mail = id; ui.kb = -1; D.savePrefs(); D.render(); D.$('#pane').scrollTop = 0; }, [D.findBox('Find mail')], 'Mail lists'));
    { const inTab = (list) => D.mailTabs(list)[sub].length, pr = ['Critical', 'High'].map((p) => ({ label: p, pri: p, n: inTab(cutMail(scoped, 'pri').filter((r) => r.priority === p)), on: ui.mpri === p })), at = Object.keys(D.ATT).map((k) => ({ label: D.ATT[k][0], icon: k === 'with' ? 'clip' : 'alert', k, n: inTab(cutMail(scoped, 'att').filter(D.ATT[k][1])), on: ui.matt === k })).filter((x) => x.on || x.n || x.k === 'with');
      const g = []; if (sub !== 'news' && boxes.length > 1) g.push(h('div', { class: 'slc-g' }, h('span', { class: 'slc-l', text: 'Mailbox' }), h('div', { class: 'slc-v' }, boxes.map((b) => D.tile({ label: D.BOXL[b] || D.cap(b), icon: b === 'slack' ? 'slack' : 'mail', n: inTab(cutMail(scoped, 'box').filter((r) => r.box === b)), on: ui.box === b }, () => { ui.box = ui.box === b ? '' : b; D.render(); })))));
      if (sub !== 'news' && pr.some((x) => x.n || x.on)) g.push(h('div', { class: 'slc-g' }, h('span', { class: 'slc-l', text: 'Priority' }), h('div', { class: 'slc-v' }, pr.map((x) => D.tile(x, () => { ui.mpri = ui.mpri === x.label ? '' : x.label; D.render(); })))));
      if (sub !== 'news' && at.some((x) => x.n || x.on)) g.push(h('div', { class: 'slc-g' }, h('span', { class: 'slc-l', text: 'Attachments' }), h('div', { class: 'slc-v' }, at.map((x) => D.tile(x, () => { ui.matt = ui.matt === x.k ? '' : x.k; D.render(); })))));
      const mside = D.sideOn() && P.slc.pos !== 'top', me = !g.length ? null : h('div', { class: 'slc' + (mside ? ' col' : ''), role: 'group', 'aria-label': 'Slicers' }, g, ui.box || ui.mpri || ui.matt ? h('div', { class: 'slc-end' }, h('button', { type: 'button', class: 'lk', text: 'Clear all', on: { click: () => { ui.box = ''; ui.mpri = ''; ui.matt = ''; D.render(); } } })) : null); if (me && mside) w = D.twoCol(w, me); else if (me) w.append(me); }
    const list = M[sub];
    if (!list.length && ui.filt.q && (S.mailRows.length || S.news.length)) { const nl = sub === 'news' ? 0 : M.news.length; w.append(D.empty('Nothing matches', 'No mail in this list holds "' + ui.filt.q + '".' + (nl ? ' ' + plural(nl, 'newsletter') + (nl === 1 ? ' does.' : ' do.') : ''), D.btn('Clear the search', () => { ui.filt.q = ''; D.render(); }))); return; }
    if (!total && !S.news.length) { w.append(D.empty('No mail here yet', S.mode === 'claude' ? 'Claude writes one line per thread each time it collects.' : 'Claude reads your mail and writes one line per thread. This copy is on your device, so it gets them from an update file.', D.btn('How mail gets here', () => D.openSetting('sources')))); return; }
    if (!list.length) { w.append(D.empty(sub === 'action' ? 'Inbox zero' : 'Nothing here', sub === 'action' ? 'Every thread that asked for something has a closed task.' : '')); return; }
    if (sub === 'news') { let last = ''; for (const r of cut('news', list, 50)) { if (r.date !== last) { w.append(dayHead(r.date)); last = r.date; } w.append(h('div', { class: 'row mrow' }, h('div', { class: 'etime', text: String(r.time || '').slice(0, 5) }), h('div', { class: 'row-b', style: 'cursor:default' }, h('div', { class: 'from', text: r.sender || '' }), h('div', { class: 'subj', text: r.title || '' }), r.line || r.brief ? h('div', { class: 'sum', text: r.line || r.brief }) : null), h('div', { class: 'row-r' }, r.topic ? h('span', { class: 'tag', text: r.topic }) : null))); } w.append(moreBtn('news', list.length, 50)); return; }
    if (sub === 'action') w.append(h('p', { style: 'color:var(--ink-3);font-size:var(--fs-sm);padding:14px 4px 0', text: 'A thread leaves this list when its task is closed. Open one to see the summary, then answer it in your mailbox.' }));
    let last = ''; for (const r of cut('mail' + sub, list, 60)) { if (r.date !== last) { w.append(dayHead(r.date)); last = r.date; } w.append(D.mailRow(r)); }
    w.append(moreBtn('mail' + sub, list.length, 60));
  };

  /* ---------- Alerts ---------- */
  D.views.alerts = function (w) {
    const all = D.alertsIn(), types = Array.from(new Set(all.map((a) => a.type || 'alert'))).sort(); if (ui.atype && !types.includes(ui.atype)) ui.atype = '';
    const A = D.alertTabs(ui.atype ? all.filter((a) => (a.type || 'alert') === ui.atype) : all), A0 = D.alertTabs(all), keys = Object.keys(D.ALERT_L), sub = keys.includes(P.sub.alerts) ? P.sub.alerts : 'open', list = A[sub];
    w.append(D.head(null, 'Alerts', [A.open.length ? h('span', { class: 'late', text: plural(A.open.length, 'open alert') }) : h('b', { text: 'No open alerts' }), '. Security, payment and phishing warnings found in your mail' + (A.deadlines.length ? ', plus ' + plural(A.deadlines.length, 'deadline') + ' to watch.' : '.')]));
    w.append(D.tabsBar(keys.map((k) => ({ id: k, label: D.ALERT_L[k], n: A[k].length, late: k === 'open' })), sub, (id) => { P.sub.alerts = id; ui.kb = -1; D.savePrefs(); D.render(); }, [D.findBox('Find an alert')], 'Alert lists'));
    if (types.length > 1) { const side = D.sideOn() && P.slc.pos !== 'top', me = h('div', { class: 'slc' + (side ? ' col' : ''), role: 'group', 'aria-label': 'Slicers' }, h('div', { class: 'slc-g' }, h('span', { class: 'slc-l', text: 'Type' }), h('div', { class: 'slc-v' }, types.map((t) => D.tile({ label: D.cap(t), n: A0[sub].filter((a) => (a.type || 'alert') === t).length, on: ui.atype === t }, () => { ui.atype = ui.atype === t ? '' : t; D.render(); }))))); if (side) w = D.twoCol(w, me); else w.append(me); }
    if (!list.length) { w.append(D.empty(sub === 'open' ? 'All clear' : 'Nothing here', sub === 'open' ? 'No warning needs you right now.' : '')); return; }
    w.append(cut('al' + sub, list, 50).map((a) => D.alertRow(a)), moreBtn('al' + sub, list.length, 50));
  };
})();
