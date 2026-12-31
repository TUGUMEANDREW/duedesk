/* DueDesk parts: controls shared by several screens. The colour field, the list you can put in order, one slicer row,
   the space chip, and the hexagon-free way of saying "you are looking at Work". */
(function () {
  'use strict';
  const D = window.D, S = D.store, ui = D.ui, P = D.prefs, { h, ic, clean, arr } = D;

  /* ---------- colour field: swatches, the device's own picker, and a box for the hex code ----------
     onLive runs while a colour is being dragged or typed and must only repaint; onSave runs once, when the choice is made.
     fix(hex) may return { hex, msg, act: [label, fn] } to keep a colour readable and say why. */
  D.colorField = function (o) {
    const id = o.id || 'cf-' + D.lc(o.aria || 'colour').replace(/[^a-z0-9]+/g, '-');
    let cur = D.hexIn(o.value) || '';
    const shown = () => cur || D.hexIn(o.auto) || '#64748B';
    const note = h('div', { class: 'cf-n', role: 'status', hidden: true });
    const say = (msg, act, bad) => { note.textContent = ''; note.hidden = !msg; note.className = 'cf-n' + (bad ? ' bad' : ''); if (msg) D.put(note, [msg, act ? h('button', { type: 'button', class: 'lk', text: act[0], on: { click: act[1] } }) : null]); };
    const fixed = (hex) => { const f = o.fix ? o.fix(hex) : null; if (f && f.hex !== hex) { say(f.msg, f.act); return f.hex; } say(''); return hex; };
    const pick = h('input', { type: 'color', value: shown(), 'aria-label': (o.aria || 'Colour') + ': pick a colour' });
    const box = h('input', { type: 'text', class: 'in cf-x', id, value: cur || shown(), 'aria-label': (o.aria || 'Colour') + ': hex code', spellcheck: 'false', autocomplete: 'off', maxlength: '9', placeholder: '#1D4ED8' });
    box.__saves = true; /* saved on change: what was typed is not carried into the next drawing once it is saved (keepTyped in 30-ui) */
    const live = (hex) => { cur = hex; pick.value = hex; if (o.onLive) o.onLive(hex); };
    pick.addEventListener('input', () => { const x = fixed(D.hexIn(pick.value)); box.value = x; live(x); });
    pick.addEventListener('change', () => { const x = fixed(D.hexIn(pick.value)); box.value = x; live(x); o.onSave(x); });
    box.addEventListener('input', () => { const x = D.hexIn(box.value); box.classList.toggle('bad', !!clean(box.value) && !x && clean(box.value).replace('#', '').length >= 6); if (x) live(fixed(x)); });
    box.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); box.blur(); } ev.stopPropagation(); });
    box.addEventListener('focus', () => box.select());
    box.addEventListener('change', () => { const x = D.hexIn(box.value); if (!x) { box.classList.remove('bad'); box.value = shown(); say('Use three or six digits, such as #0A7 or #1D4ED8.', null, true); return; } const y = fixed(x); box.value = y; live(y); o.onSave(y); });
    return h('div', { class: 'cf' + (o.compact ? ' cp' : '') },
      o.swatches ? h('div', { class: 'swatches' }, o.swatches.map(([n, c]) => h('button', { type: 'button', class: 'swatch', style: '--c:' + c, title: n + ' ' + c, 'aria-label': n, 'aria-pressed': String(cur === c), on: { click: () => o.onSave(c) } }))) : null,
      h('div', { class: 'cf-r' }, h('span', { class: 'cf-p' }, pick), box, o.onReset && cur ? h('button', { type: 'button', class: 'lk', text: o.resetLabel || 'Reset', on: { click: () => o.onReset() } }) : null), note);
  };

  /* ---------- a list the person puts in order: drag the handle, or use the arrows ---------- */
  D.reorderList = function (o) {
    let from = -1; const ids = o.items.map((x) => x.id), put = (next) => o.onOrder(next);
    const move = (i, d) => { const j = i + d; if (j < 0 || j >= ids.length) return; const n = ids.slice(); n.splice(j, 0, n.splice(i, 1)[0]); put(n); };
    const list = h('div', { class: 'ro', role: 'list', 'aria-label': o.aria }, o.items.map((x, i) => {
      const row = h('div', { class: 'ro-i' + (x.dim ? ' dim' : ''), role: 'listitem', draggable: 'true', 'data-id': x.id },
        h('span', { class: 'ro-g', 'aria-hidden': 'true', title: 'Drag to move' }, ic('drag', 'sm')), x.lead || null, h('div', { class: 'ro-t' }, x.body || h('b', { text: x.label }), x.note ? h('span', { class: 'd', text: x.note }) : null), x.right || null,
        h('span', { class: 'ord' }, h('button', { type: 'button', class: 'act', title: 'Move up', id: o.id ? o.id + '-u-' + i : null, 'aria-label': 'Move ' + x.label + ' up', disabled: i === 0 ? '' : null, on: { click: () => move(i, -1) } }, ic('up', 'sm')), h('button', { type: 'button', class: 'act', title: 'Move down', id: o.id ? o.id + '-d-' + i : null, 'aria-label': 'Move ' + x.label + ' down', disabled: i === ids.length - 1 ? '' : null, on: { click: () => move(i, 1) } }, ic('down', 'sm'))));
      row.addEventListener('dragstart', (ev) => { if (ev.target !== row) return; from = i; ev.dataTransfer.effectAllowed = 'move'; ev.dataTransfer.setData('text/plain', x.id); row.classList.add('drag'); });
      row.addEventListener('dragend', () => { row.classList.remove('drag'); D.$$('.ro-i', list).forEach((e) => e.classList.remove('over')); });
      row.addEventListener('dragover', (ev) => { if (from < 0) return; ev.preventDefault(); row.classList.add('over'); });
      row.addEventListener('dragleave', () => row.classList.remove('over'));
      row.addEventListener('drop', (ev) => { if (from < 0) return; ev.preventDefault(); const n = ids.slice(), a = from; from = -1; if (a === i) return; n.splice(i, 0, n.splice(a, 1)[0]); put(n); });
      return row;
    }));
    return list;
  };

  /* ---------- one slicer row: a label and its values as buttons ---------- */
  D.slicerGroup = (label, vals, onPick, key) => h('div', { class: 'slc-g', 'data-f': key || null }, label ? h('span', { class: 'slc-l', text: label }) : null, h('div', { class: 'slc-v' }, vals.map((x) => D.tile(x, () => onPick(x)))));

  /* ---------- which space am I in? One chip, beside the name of every screen ---------- */
  D.spaceName = (s) => (s === 'All' ? 'Everything' : s);
  D.spaceMenu = function (anchor, o) {
    const sc = D.spaceCounts();
    D.pop(anchor, (p) => { p.append(h('h5', { text: 'Show' }), D.mi('Everything', () => D.setSpace('All'), { checked: ui.space === 'All', right: sc.All || 0, dot: 'var(--ink-4)' }), S.spaces.map((s) => D.mi(s.id, () => D.setSpace(s.id), { checked: ui.space === s.id, dot: D.spaceColor(s.id), right: sc[s.id] || 0 })), h('p', { class: 'pop-n', text: 'The numbers are tasks open and yours to do.' })); }, Object.assign({ noFocus: true }, o));
  };
  D.spaceChip = function () {
    if (S.spaces.length < 2) return null;
    const on = ui.space !== 'All', c = on ? D.spaceColor(ui.space) : '';
    return h('button', { type: 'button', class: 'schip' + (on ? ' on' : ''), id: 'schip', style: on ? '--c:' + c : null, title: on ? 'You are looking at ' + ui.space + ' only. Click to change.' : 'You are looking at every space. Click to change.', 'aria-label': 'Space: ' + D.spaceName(ui.space) + '. Change', 'aria-haspopup': 'true', on: { click: (ev) => D.spaceMenu(ev.currentTarget) } }, h('i', { class: 'dot' + (on ? '' : ' ring'), style: on ? '--c:' + c : null }), h('span', { text: D.spaceName(ui.space) }), ic('down', 'sm'));
  };
  /* an empty list inside one space says so, and says where the work is */
  D.elsewhere = function (count) {
    if (ui.space === 'All') return null;
    const n = {}; let all = 0; for (const s of S.spaces) { n[s.id] = count(s.id) || 0; all += n[s.id]; } if (!all) return null;
    const rest = S.spaces.filter((s) => s.id !== ui.space && n[s.id]).map((s) => n[s.id] + ' in ' + s.id);
    return rest.length ? { text: rest.length > 1 ? rest.slice(0, -1).join(', ') + ' and ' + rest[rest.length - 1] : rest[0], btn: D.btn('Show everything', () => D.setSpace('All'), { cls: 'sm' }) } : null;
  };

  /* ---------- bar list: names, bars and numbers; each row is a button ---------- */
  D.barList = function (rows, o) {
    o = o || {}; const max = Math.max(1, ...rows.map((r) => r.total));
    return h('div', { class: 'brl', role: 'group', 'aria-label': o.aria }, rows.map((r) => {
      const pct = (n) => (n / max) * 100, tip = r.tip || r.label + ': ' + r.total + (r.late ? ', ' + r.late + ' past due' : '');
      return h('button', { type: 'button', class: 'brl-i' + (r.on ? ' on' : '') + (o.dim && !r.on && !r.n ? ' off' : ''), 'aria-pressed': String(!!r.on), 'data-tip': tip, 'aria-label': tip, on: { click: (ev) => o.onPick && o.onPick(r, ev) } },
        h('span', { class: 'brl-l' }, r.dot ? h('i', { class: 'dot', style: '--c:' + r.dot }) : null, h('span', { text: r.label })),
        h('span', { class: 'brl-t' }, h('i', { class: 'brl-g', style: 'width:' + pct(r.total) + '%' }), r.lateN ? h('i', { class: 'brl-x', style: 'width:' + pct(r.lateN) + '%' }) : null, r.n - (r.lateN || 0) > 0 ? h('i', { class: 'brl-s', style: 'left:' + pct(r.lateN || 0) + '%;width:' + pct(r.n - (r.lateN || 0)) + '%' }) : null),
        h('span', { class: 'brl-n num' }, o.dim && r.n !== r.total ? [h('b', { text: r.n }), h('small', { text: ' of ' + r.total })] : h('b', { text: r.total })));
    }));
  };

  /* ---------- a small month; info(day) gives { cls, tip }, a click picks the day ---------- */
  D.miniMonth = function (ym, info, pick) {
    const y1 = ym + '-01', lead = (D.dow(y1) - D.weekStartsOn + 7) % 7, n = Number(D.monthEnd(y1).slice(8));
    return h('div', { class: 'mm' }, h('b', { text: D.MONL[Number(ym.slice(5)) - 1] + (ym.slice(0, 4) !== D.TODAY.slice(0, 4) ? ' ' + ym.slice(0, 4) : '') }), h('div', { class: 'mm-g' }, Array.from({ length: 7 }, (_, i) => h('i', { class: 'h', text: D.DOW[(D.weekStartsOn + i) % 7][0] })), Array.from({ length: lead }, () => h('i')),
      Array.from({ length: n }, (_, i) => { const y = ym + '-' + D.pad2(i + 1), x = info(y) || {}, hol = S.holMap[y], cls = 'd' + (x.cls ? ' ' + x.cls : '') + (y === D.TODAY ? ' td' : '') + (!D.workday(y) ? ' off' : ''), tip = [x.tip, hol].filter(Boolean).join(', '); return pick && x.cls ? h('button', { type: 'button', class: cls, 'data-tip': tip || null, 'aria-label': D.longD(y) + (tip ? ', ' + tip : ''), on: { click: () => pick(y) } }, String(i + 1)) : h('i', { class: cls, 'data-tip': tip || null, text: i + 1 }); })));
  };

  /* ---------- hover notes: any element with data-tip ---------- */
  let tipEl = null;
  const hideTip = () => { if (tipEl) tipEl.hidden = true; };
  const showTip = (el) => { if (!tipEl) { tipEl = h('div', { class: 'tip', role: 'tooltip' }); document.body.append(tipEl); } tipEl.textContent = el.getAttribute('data-tip'); tipEl.hidden = false; const r = el.getBoundingClientRect(); tipEl.style.left = Math.max(8, Math.min(window.innerWidth - tipEl.offsetWidth - 8, r.left + r.width / 2 - tipEl.offsetWidth / 2)) + 'px'; tipEl.style.top = (r.top - tipEl.offsetHeight - 8 < 8 ? r.bottom + 8 : r.top - tipEl.offsetHeight - 8) + 'px'; };
  document.addEventListener('pointerover', (ev) => { const el = ev.target.closest && ev.target.closest('[data-tip]'); if (el) showTip(el); else hideTip(); });
  document.addEventListener('focusin', (ev) => { const el = ev.target.closest && ev.target.closest('[data-tip]'); if (el && el.matches(':focus-visible')) showTip(el); else hideTip(); });
  document.addEventListener('pointerdown', hideTip); D.hideTip = hideTip;

  /* ---------- briefly outline what a setting just changed ---------- */
  D.flash = function (sel) { if (!sel || P.motion === false) return; for (const el of D.$$(sel).slice(0, 24)) { el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); setTimeout(() => el.classList.remove('flash'), 700); } };
  void arr;
})();
