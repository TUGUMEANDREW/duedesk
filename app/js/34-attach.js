/* DueDesk attachments: what each file said, and the tasks, events and people that came out of it.
   A mail row may carry att: [{ name, type, read, why, summary, tasks: [ids], events: [ids], people: [{ name, org, role }] }].
   Older rows carry only files, a line of names: those are shown as "reading not recorded", never as read. */
(function () {
  'use strict';
  const D = window.D, S = D.store, ui = D.ui, { h, ic, clean, arr, plural } = D;

  /* names hold commas too, so a line is cut only after something that looks like a file ending. A year is not one: an ending has a letter in it */
  D.splitFiles = (s) => clean(String(s || '')).replace(/(\.(?=\d*[a-z])[a-z0-9]{2,5})\s*[,;]\s*/gi, '$1\u0001').split('\u0001').map(clean).filter(Boolean);
  const list = (v) => arr(v).map((x) => String(x)).filter(Boolean);
  const one = (a) => { const o = typeof a === 'string' ? { name: a } : a && typeof a === 'object' ? a : {}; return { name: clean(o.name) || 'Unnamed file', type: clean(o.type), read: typeof o.read === 'boolean' ? o.read : null, why: clean(o.why), summary: clean(o.summary), tasks: list(o.tasks), events: list(o.events), people: arr(o.people).map((p) => (typeof p === 'string' ? { name: p } : p)).filter((p) => p && clean(p.name)) }; };
  D.attOf = (r) => r._att || (r._att = arr(r.att).length ? arr(r.att).map(one) : D.splitFiles(r.files).map(one));

  /* which file a task or an event came from; rebuilt once per data change */
  let from = null; D.onData(() => { from = null; });
  D.attFrom = (type, id) => { if (!from) { from = {}; for (const r of S.mailRows) for (const a of D.attOf(r)) { for (const t of a.tasks) (from['task' + t] = from['task' + t] || []).push({ a, r }); for (const e of a.events) (from['event' + e] = from['event' + e] || []).push({ a, r }); } } return from[type + id] || []; };

  const STATE = (a) => (a.read === true ? ['ok', 'Read', 'check'] : a.read === false ? ['no', 'Not read', 'alert'] : ['na', 'Reading not recorded', 'clip']);
  const short = (n) => (n.length > 34 ? n.slice(0, 20) + '\u2026' + n.slice(-12) : n);
  /* on a mail row: names while there is room, then a count */
  D.attChips = function (r) {
    const A = D.attOf(r); if (!A.length) return [];
    const chip = (a) => { const s = STATE(a); return h('span', { class: 'it fchip ' + s[0], title: a.name + '. ' + s[1] + (a.read === false && a.why ? ': ' + a.why : '') + (a.summary ? '. ' + a.summary : '') }, ic(a.read === false ? 'alert' : 'clip'), short(a.name)); };
    return A.slice(0, 2).map(chip).concat(A.length > 2 ? [h('span', { class: 'it', text: '+' + plural(A.length - 2, 'more file'), title: A.slice(2).map((a) => a.name).join('\n') })] : []);
  };
  const ref = (type, x, what) => h('button', { type: 'button', class: 'aref', on: { click: () => D.open(type, x.id) } }, ic(type === 'task' ? 'tasks' : 'calendar', 'sm'), h('span', { text: x.title }), h('small', { text: what }));
  const file = (a, r) => {
    const s = STATE(a), ts = a.tasks.map((id) => S.taskById[id]).filter(Boolean), es = a.events.map((id) => S.eventById[id]).filter(Boolean);
    const make = () => D.once('file' + r.id + '|' + a.name, () => D.act.addTask({ title: a.summary ? a.summary.split(/\.\s/)[0].slice(0, 140) : 'Read ' + a.name, source: 'mine', area: S.spaces.some((x) => x.id === D.mailArea(r)) ? D.mailArea(r) : r.area || '', mail: [r.id], priority: 'Normal', who: a.people.length ? clean(a.people[0].name) : '' }, 'Task created from this file', () => (arr(r.att).length ? D.act.unpatchMailRow(r, r, ['att'], '') : null)).then((id) => { if (!id) return ''; if (arr(r.att).length) D.act.patchMailRow(r, { att: D.attOf(r).map((x) => { const o = Object.assign({}, x); if (x === a) o.tasks = x.tasks.concat([id]); if (o.read === null) delete o.read; return o; }) }); show(id, 60); return id; }));
    /* inside Claude the new task is in the data a moment later. The mail stays open until then, and nothing opens when the owner went on to something else */
    const show = (id, n) => { if (!ui.sel || ui.sel.id !== r.id) return; if (S.taskById[id]) D.open('task', id); else if (n) setTimeout(() => show(id, n - 1), 100); };
    const ask = () => D.tellDialog('Please read the attachment "' + a.name + '" from ' + r.from + ' (' + D.shortD(r.date) + ', "' + r.subject + '") and add the tasks, dates and people in it.');
    return h('div', { class: 'afile' },
      h('div', { class: 'afile-h' }, ic('clip', 'sm'), h('b', { text: a.name }), h('span', { class: 'ast ' + s[0], text: s[1] })),
      a.read === false && a.why ? h('p', { class: 'awhy', text: a.why }) : null, a.summary ? h('p', { text: a.summary }) : null,
      ts.length || es.length ? h('div', { class: 'arefs' }, ts.map((t) => ref('task', t, t.status !== 'open' ? 'done' : t.due ? 'due ' + D.pretty(t.due) : 'open')), es.map((e) => ref('event', e, e.status === 'cancelled' ? 'cancelled' : D.pretty(e.date) + (D.evTime(e) ? ' ' + D.evTime(e) : '')))) : null,
      a.people.length ? h('div', { class: 'appl' }, ic('user', 'sm'), h('span', null, a.people.map((p, i) => [i ? ', ' : '', h('span', { text: clean(p.name) }), p.role || p.org ? h('small', { text: ' (' + [clean(p.role), clean(p.org)].filter(Boolean).join(', ') + ')' }) : null]))) : null,
      h('div', { class: 'aact' }, ts.length ? null : D.btn('Make a task from this', make, { cls: 'sm', icon: 'plus' }), a.read === true ? null : D.btn('Ask Claude to read it', ask, { cls: 'sm', icon: 'chat' })));
  };
  D.attSection = (r) => { const A = D.attOf(r); return A.length ? h('div', { class: 'pk-sec' }, h('h4', null, A.length === 1 ? 'Attachment' : 'Attachments', h('span', { class: 'num', text: A.length })), A.map((a) => file(a, r))) : null; };
  /* on a task or an event: the file it came from */
  D.fromFile = (type, id) => { const L = D.attFrom(type, id); return L.length ? h('div', { class: 'pk-sec' }, h('h4', { text: L.length === 1 ? 'From an attachment' : 'From attachments' }), L.map(({ a, r }) => h('button', { type: 'button', class: 'mref', on: { click: () => D.open('mail', r.id) } }, h('div', { class: 'a' }, h('b', { text: a.name }), h('span', { class: 'num', text: r.from + ', ' + D.shortD(r.date) })), a.summary ? h('div', { class: 's', text: a.summary }) : null))) : null; };

  /* the Mail slicer */
  D.ATT = { with: ['With files', (r) => D.attOf(r).length > 0], not: ['Not read', (r) => D.attOf(r).some((a) => a.read === false)] };

  /* one line for the latest review: what it read among the files that came in that day */
  D.attLine = function () {
    const rv = S.review; if (!rv || !rv.at) return ''; const day = D.dayOf(rv.at); let y = 0, n = 0, na = 0;
    for (const r of S.mailRows) { if (r.date !== day || r.kind === 'auto' || r.dir === 'out') continue; for (const a of D.attOf(r)) { if (a.read === true) y++; else if (a.read === false) n++; else na++; } }
    if (y + n) return 'Attachments: ' + y + ' read, ' + n + ' not read' + (na ? ', ' + na + ' not recorded' : '') + '.';
    return na ? 'Attachments: ' + plural(na, 'file') + ' came in that day. The review did not record which it read.' : '';
  };
  void ui;
})();
