/* DueDesk: how two copies of the same DueDesk become equal again. Pure functions, used by the page inside Claude, by the Android app and by the helper Claude runs.
   05-merge.js joins a file into a tracker. This file is stricter: whichever side does the work, and in whatever order, both sides end with the same text, so
   two copies that meet in one Google Sheet come to rest. The rules, field by field:
   1. A field the owner changed (it has a time in "mine") beats one that only Claude wrote. Of two changes by the owner the later one wins. Undo counts as a change
      too: its time is in "void", and it takes the claim on the field away again. In the same second Undo wins: it always comes after what it undoes.
   2. A field without such a time comes from the copy with the newer claude_at. When times are equal, the page inside Claude is right: Claude is the first home.
   3. Notes, mail links and calendar links of both are kept. Checklists that changed on both sides are joined with the help of the last common list.
   4. A deletion has a time too. It wins, unless the owner changed the item later.
   Settings only travel from Claude to the phone. */
(function (root) {
  'use strict';
  const make = function (M) {
    const Y = (M.sync = {}), { isObj, arr, str, norm, ms, same } = M.util;
    Y.FORMAT = '~duedesk-sync 1'; Y.TITLE = 'DueDesk sync (do not edit)'; Y.PIECE = 30000; Y.PIECES = 9;
    const BOTH = ['tasks', 'events', 'series', 'alerts', 'inbox'], MAIL = ['mail', 'news'];
    Y.DOWN = ['config/workspace', 'config/categories', 'config/rules', 'config/holidays', 'config/logo', 'meta/review', 'meta/weather', 'stats/weeks']; Y.COLLS = BOTH.concat(MAIL, ['config', 'meta', 'stats']);
    const coll = (p) => p.slice(0, p.indexOf('/')), down = (p) => Y.DOWN.includes(p);
    /* sample data never travels, nor do the tasks that its four routines opened (15-sample.js); mail summaries only when the owner wants them there */
    Y.sample = (path) => path.indexOf('/demo-') > 0 || /^tasks\/R-demo-(weekly-report|monthly-statement|timesheet|backup-check)-/.test(path);
    Y.travels = (path, o) => { const c = coll(path); return !Y.sample(path) && (BOTH.includes(c) || down(path) || (MAIL.includes(c) && !(o && o.mail === false))); };

    /* ---------- one text for one content ---------- */
    const order = (x) => (Array.isArray(x) ? x.map(order) : isObj(x) ? Object.keys(x).sort().reduce((o, k) => { if (x[k] !== undefined) o[k] = order(x[k]); return o; }, {}) : x);
    const byText = (L) => L.map((x) => [JSON.stringify(order(x)), x]).sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0)).map((x) => x[1]);
    const marks = (m) => { const o = {}; for (const k of Object.keys(isObj(m) ? m : {})) if (ms(m[k])) o[k] = m[k]; return o; };
    const bare = (d) => { for (const m of ['mine', 'void']) if (d[m] !== undefined) { d[m] = marks(d[m]); if (!Object.keys(d[m]).length) delete d[m]; } };
    const lines = (L) => arr(L).filter(isObj).map((l) => [ms(l.d), M.lineKey(l), l]).sort((a, b) => a[0] - b[0] || (a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0)).map((x) => x[2]);
    const SETS = { tasks: ['mail'], events: ['gids'] };
    const plain = function (path, doc) {
      const c = coll(path), d = Object.assign({}, doc); delete d.id; bare(d);
      if (Array.isArray(d.log)) d.log = lines(d.log); for (const f of SETS[c] || []) if (Array.isArray(d[f])) d[f] = byText(d[f]);
      if (c === 'mail' && Array.isArray(d.rows)) d.rows = byText(d.rows.filter(isObj).map((r) => { const x = Object.assign({}, r); bare(x); return x; })); return d;
    };
    Y.text = (path, doc) => JSON.stringify(order(plain(path, doc)));
    /* a short check sum of a text: 56 bits, the same on every side */
    Y.sum = function (s) { let a = 0xdeadbeef, b = 0x41c6ce57; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); } a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909); return (b >>> 0).toString(16).padStart(8, '0') + (a >>> 8).toString(16).padStart(6, '0'); };

    /* ---------- the owner's last word ---------- */
    const tm = (d, m, f) => (isObj(d[m]) && d[m][f] ? ms(d[m][f]) : 0), mk = (d, f) => tm(d, 'mine', f), word = (d, f) => Math.max(mk(d, f), tm(d, 'void', f));
    Y.last = (d) => Math.max(ms(d.me_at), 0, ...['mine', 'void'].map((m) => Object.keys(isObj(d[m]) ? d[m] : {}).map((k) => ms(d[m][k]))).flat());
    const txt = (v) => (v === undefined ? '' : JSON.stringify(order(v)));
    const newest = (a, b) => (ms(b) > ms(a) ? b : ms(b) === ms(a) && String(b || '') > String(a || '') ? b : a);

    /* ---------- a checklist ---------- */
    const steps = (L) => arr(L).filter((x) => isObj(x) && str(x.t)), at = (L, x) => L.find((y) => norm(y.t) === norm(x.t));
    const joinSteps = (a, b) => { const out = a.map((x) => Object.assign({}, x)); for (const x of b) { const y = at(out, x); if (!y) out.push(Object.assign({}, x)); else if (x.d) y.d = true; } return out; };
    /* n: the list that was changed last, o: the other one, was: the list both had before. What either side added, ticked, unticked or removed since then counts */
    const threeSteps = (was, n, o) => { const out = []; for (const x of n) { const y = at(o, x), w = at(was, x); if (!y && w) continue; out.push(!y || !w || !!x.d !== !!w.d ? x : Object.assign({}, x, { d: !!y.d })); } for (const y of o) if (!at(n, y) && !at(was, y)) out.push(y); return out; };

    /* ---------- one document, two copies ----------
       o.role: 'page' (the DueDesk inside Claude) or 'phone'; o.was: the checklist at the last meeting; o.now: the time now */
    const fields = function (c, L, R, o) {
      const lc = ms(L.claude_at) || ms(L.read_to), rc = ms(R.claude_at) || ms(R.read_to), auth = lc !== rc ? (lc > rc ? L : R) : o.role === 'page' ? L : R, other = auth === L ? R : L, out = {}, mine = {}, off = {}, done = new Set(['id', 'mine', 'void', 'me_at', 'claude_at']), first = o.role === 'page' ? L : R;
      const pick = (fs) => {
        const top = (d, how) => Math.max(...fs.map((f) => how(d, f))), tl = top(L, word), tr = top(R, word), back = (d, t) => t > 0 && top(d, mk) < t, bl = back(L, tl), br = back(R, tr), w = tl > tr ? L : tr > tl ? R : bl !== br ? (bl ? L : R) : top(L, mk) || top(R, mk) ? first : auth, x = w === L ? R : L;
        for (const f of fs) { done.add(f); const v = w[f] !== undefined ? w[f] : fs.length > 1 ? (x[f] === undefined ? undefined : '') : x[f]; if (v !== undefined) out[f] = v; if (mk(w, f)) mine[f] = w.mine[f]; if (tm(w, 'void', f) > mk(w, f)) off[f] = w.void[f]; }
      };
      for (const g of { tasks: [['status', 'closed', 'closed_by']], alerts: [['status', 'resolved_at']], events: [['date', 'start', 'end', 'all_day']] }[c] || []) pick(g);
      /* lines the owner took back (Undo) are named in "cut", so the other copy lets go of them too */
      if (L.log !== undefined || R.log !== undefined) { done.add('log'); done.add('cut'); const cut = Array.from(new Set(arr(L.cut).concat(arr(R.cut)))).sort().slice(-60); if (cut.length) out.cut = cut; const keep = (x) => lines(x).filter((l) => !cut.includes(M.lineKey(l))); out.log = lines(M.joinLog(keep(auth.log), keep(other.log))); const t = newest(isObj(L.mine) ? L.mine.log : '', isObj(R.mine) ? R.mine.log : ''); if (ms(t)) mine.log = t; }
      if (L.subs !== undefined || R.subs !== undefined) {
        const l = steps(L.subs), r = steps(R.subs), tl = word(L, 'subs'), tr = word(R, 'subs'); if (same(l, r) || !o.was || same(l, o.was) || same(r, o.was)) { if (!tl && !tr && !same(l, r)) { done.add('subs'); out.subs = joinSteps(steps(auth.subs), steps(other.subs)); } else pick(['subs']); }
        else { done.add('subs'); out.subs = tl >= tr ? threeSteps(o.was, l, r) : threeSteps(o.was, r, l); mine.subs = o.now; }
      }
      for (const f of SETS[c] || []) if (!word(L, f) && !word(R, f) && (L[f] !== undefined || R[f] !== undefined)) { done.add(f); const seen = new Set(); out[f] = byText(arr(L[f]).concat(arr(R[f])).filter((x) => { const k = txt(x); return !seen.has(k) && seen.add(k); })); }
      for (const f of Array.from(new Set(Object.keys(L).concat(Object.keys(R))))) if (!done.has(f) && !(c === 'mail' && f === 'rows')) pick([f]);
      const star = newest(isObj(L.mine) ? L.mine['*'] : '', isObj(R.mine) ? R.mine['*'] : ''); if (ms(star)) mine['*'] = star; if (Object.keys(mine).length) out.mine = mine; if (Object.keys(off).length) out.void = off;
      for (const f of ['me_at', 'claude_at']) if (L[f] !== undefined || R[f] !== undefined) out[f] = newest(L[f], R[f]) || '';
      return out;
    };
    Y.join = function (path, L, R, o) {
      const c = coll(path), out = fields(c, L, R, o); if (c !== 'mail') return out;
      const rows = new Map(); for (const [d, n] of [[L, 0], [R, 1]]) for (const r of arr(d.rows)) if (isObj(r)) { const k = String(r.id); if (!rows.has(k)) rows.set(k, []); rows.get(k)[n] = r; }
      const lc = ms(L.read_to), rc = ms(R.read_to), role = lc !== rc ? (lc > rc ? 'page' : 'phone') : o.role; /* the row of the copy that was read further is the newer one */
      out.rows = Array.from(rows.values()).map(([l, r]) => (l && r ? fields('row', l, r, { role, now: o.now }) : l || r)).map((r, i) => Object.assign({ id: Array.from(rows.keys())[i] }, r)); return out;
    };

    /* ---------- one path: what is here, what is in the sheet, what has to happen ----------
       L: the document here, or null. R: null (no row), { gone: time } or { doc }. o.gone: when it was deleted here.
       o.known: a page wrote that row. With no document here it also means: this copy had it, and the database itself says that it is gone, so it was taken away in Claude.
       o.run: this mail summary came with a collection.
       Returns { set, drop, bury, unbury, push }: set = the new document here, push = the new content of the row ({ doc } or { gone }), behind = nothing is taken away, see below */
    Y.step = function (path, L, R, o) {
      const c = coll(path), out = {}, page = o.role === 'page', eq = (a, b) => Y.text(path, a) === Y.text(path, b), rd = R && R.doc;
      if (down(path) || MAIL.includes(c)) { /* Claude decides whether these exist; on a mail row the owner's own changes count from both sides */
        if (page) { if (!L) return rd ? { push: { gone: o.now } } : out; if (!rd) return { push: { doc: L } }; const m = c === 'mail' ? Y.join(path, L, rd, o) : L; if (!eq(m, L)) out.set = m; if (!eq(m, rd)) out.push = { doc: m }; return out; }
        if (!R) return L && o.run ? { push: { doc: L } } : out; /* it came with a collection, and the page has not been open since */ if (R.gone) return L ? { drop: true } : out; if (!L) return { set: rd }; const m = c === 'mail' ? Y.join(path, L, rd, o) : rd; if (!eq(m, L)) out.set = m; if (!eq(m, rd)) out.push = { doc: m }; return out;
      }
      if (!R) return L ? { push: { doc: L } } : out;
      if (R.gone) { const t = ms(R.gone); if (!L) return o.gone ? out : { bury: R.gone }; if (Y.last(L) > t) return { push: { doc: L }, unbury: !!o.gone };
        /* a page takes a document away in the database first, and only then here. It is still there, so the row came from a copy of the page that was behind */
        if (page && o.known) return { behind: true }; return { drop: true, bury: R.gone }; }
      if (!L) { if (o.gone && ms(o.gone) >= Y.last(rd)) return { push: { gone: o.gone } }; if (page && o.known && !o.gone) return { push: { gone: o.now }, guess: true }; return { set: rd, unbury: !!o.gone }; }
      const m = Y.join(path, L, rd, o); if (!eq(m, L)) out.set = m; if (!eq(m, rd)) out.push = { doc: m }; if (o.gone) out.unbury = true; return out;
    };

    /* what has to be written so that "was" becomes "doc". The database merges maps, so a claim that ended has to be emptied */
    Y.patch = function (doc, was) { const p = {}; for (const k of Object.keys(doc)) if (!same(doc[k], was[k])) p[k] = doc[k]; for (const m of ['mine', 'void']) if (was[m]) { const n = Object.assign({}, doc[m]); for (const k of Object.keys(was[m])) if (n[k] === undefined) n[k] = ''; if (same(n, was[m])) delete p[m]; else p[m] = n; } return p; };
    /* the names under which a deleted, or a brought back, document is remembered */
    Y.names = function (path, d) { const E = [path]; if (d && path.indexOf('events/') === 0) for (const x of arr(d.gids)) E.push('gid/' + x); if (d && path.indexOf('series/') === 0 && d.key) E.push('series/' + d.key); return E; };

    /* ---------- a row of the sheet: ~path, ~sum, ~who and when, then the text in pieces. Every cell starts with ~, so Google Sheets leaves it alone ---------- */
    Y.LAST = 'L'; /* the last column: 3 + PIECES */
    /* a piece never ends in the middle of a sign that takes two places, such as a smiley: half of it is not text, and Google would change it */
    Y.cut = function (t) { const out = []; for (let i = 0; i < t.length;) { let n = out.length < Y.PIECES - 1 ? i + Y.PIECE : t.length; if (n < t.length && /[\ud800-\udbff]/.test(t.charAt(n - 1))) n--; out.push(t.slice(i, n)); i = n; } return out; };
    Y.row = function (path, x, who) { const t = x.gone ? JSON.stringify({ gone: x.gone }) : Y.text(path, x.doc), out = ['~' + path, '~' + Y.sum(t), '~' + who + (x.gone ? ' gone' : '')]; if (t.length > Y.PIECE * Y.PIECES) return null; const L = Y.cut(t); for (let i = 0; i < Y.PIECES; i++) out.push(L[i] ? '~' + L[i] : ''); return out; };
    const cell = (v) => { const s = v == null ? '' : String(v); return s.charAt(0) === '~' ? s.slice(1) : ''; };
    Y.cell = cell;
    /* the content of a row, or null when its check sum does not fit (changed by hand, or half written) */
    Y.read = function (sum, pieces) { const t = arr(pieces).map(cell).join(''); if (!t || Y.sum(t) !== sum) return null; try { const d = JSON.parse(t); return !isObj(d) ? null : ms(d.gone) && Object.keys(d).length === 1 ? { gone: d.gone } : { doc: d }; } catch (e) { return null; } };
    /* a row that is not needed any more: it stays in its place, because an empty row would end the table for Google */
    Y.EMPTY = ['~-'].concat(Array(Y.PIECES + 2).fill(''));
    /* the short columns A to C: where each path is, and rows that came twice because two sides added them in the same moment */
    Y.index = function (values) { const at = {}, twice = []; arr(values).forEach((r, i) => { const p = cell(r && r[0]); if (p.indexOf('/') < 1 || !Y.COLLS.includes(coll(p))) return; const w = cell(r[2]), x = { path: p, n: i + 1, sum: cell(r[1]), page: /^(page|run)/.test(w), gone: / gone$/.test(w) }; if (at[p]) twice.push(x); else at[p] = x; }); return { at, twice }; };
    /* two rows for one path: one content */
    Y.both = (path, a, b, now) => (!a || !b ? a || b : a.gone && b.gone ? (ms(a.gone) >= ms(b.gone) ? a : b) : a.doc && b.doc ? { doc: Y.join(path, a.doc, b.doc, { role: 'page', now }) } : ms((a.gone ? a : b).gone) >= Y.last((a.doc ? a : b).doc) ? (a.gone ? a : b) : a.doc ? a : b);
    Y.sumOf = (path, x) => Y.sum(x.gone ? JSON.stringify({ gone: x.gone }) : Y.text(path, x.doc));
    return Y;
  };
  if (typeof module === 'object' && module && module.exports) module.exports = make;
  if (root && root.D) make(root.D.merge);
})(typeof window !== 'undefined' ? window : null);
