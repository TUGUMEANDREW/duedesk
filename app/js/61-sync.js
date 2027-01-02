/* DueDesk on the phone, in step with the DueDesk inside Claude.
   No app outside Claude can read the data of a page inside Claude, and a page inside Claude cannot call a phone. Both can reach the owner's own Google Drive:
   the page through Claude's Google Sheets connector, the phone through Google's sign-in for devices (Google.java). So they meet in one Google Sheet that the
   phone makes and that belongs to the owner:
     tab "info", column A: 1 the format, 2 a number of this link, 3 "the page wrote", 4 "a phone wrote", 5 "a run wrote", 6 which page it is, and "ready" once everything is in
     tab "docs": one row for each document (06-sync-rules.js: Y.row)
   Each side looks at the few cells of "info"; when one changed it reads the short columns, fetches only the rows that differ from what it has, joins them by the
   rules of 06-sync-rules.js, and writes back only what the sheet does not have yet. It looks once more after it wrote, so nothing written in between is missed.
   Phone: P.sync = the id of the sheet ('' = off). Page: config/app.sync = { id, page, mail }. The rest of what a side remembers can be lost without harm. */
(function () {
  'use strict';
  const D = window.D, S = D.store, P = D.prefs, M = D.merge, Y = M.sync, { h, ic, arr, clean, plural } = D, isObj = M.util.isObj;
  const X = (close) => h('button', { type: 'button', class: 'btn gh ico', 'aria-label': 'Close', on: { click: close } }, ic('x'));
  const row = (t, d, c, cls) => h('div', { class: 'set-row' + (cls ? ' ' + cls : '') }, h('div', null, h('b', { text: t }), h('span', { class: 'd' }, d)), h('div', { class: 'ctl' }, c));
  const note = (small, text, ...btns) => h('div', { class: 'note-c hint' }, h('small', { text: small }), text ? h('p', { text }) : null, btns.length ? h('div', { class: 'set-a' }, btns) : null);
  const KEY = 'cairn.sync', OWN = 'cairn.own', EVERY = 60000, SOON = 2500, QUIET = 120000, PART = 60, page = () => S.mode === 'claude', role = () => (page() ? 'page' : 'phone');
  const err = (why, more) => Object.assign(new Error('sync: ' + why + (more ? ' (' + more + ')' : '')), { why }), cell = Y.cell;

  /* ---------- the phone's side of the line: CairnHost.g() starts a call, D.hostG(id) says that the answer is there ---------- */
  const H = () => { const x = D.host(); return x && typeof x.g === 'function' && typeof x.gTake === 'function' ? x : null; };
  const signed = () => { try { return JSON.parse(H().gState()); } catch (e) { return {}; } };
  D.canSync = () => S.mode === 'local' && !!H() && !!signed().keys;
  const wait = {}; let callN = 0;
  D.hostG = (id) => { const w = wait[id]; if (!w) return; delete wait[id]; clearTimeout(w.t); let s = ''; try { s = String(H().gTake(id) || ''); } catch (e) { s = ''; } const i = s.indexOf('\n'), code = Number(s.slice(0, i)) || 0; let body = null; try { body = JSON.parse(s.slice(i + 1)); } catch (e) { body = null; } w.r({ code, body }); };
  const g = (op, a, b) => new Promise((r) => { const id = ++callN; wait[id] = { r, t: setTimeout(() => { delete wait[id]; r({ code: 0, body: null }); }, 90000) }; try { H().g(id, op, String(a || ''), String(b || '')); } catch (e) { clearTimeout(wait[id].t); delete wait[id]; r({ code: 0, body: null }); } });
  const must = async (p) => { const r = await p; if (r.code === 200) return r.body || {}; throw Object.assign(err(!r.code ? 'offline' : r.code === 401 ? 'signin' : r.code === 404 || r.code === 403 ? 'lost' : 'busy', r.code), { code: r.code }); };
  const phoneLine = () => ({ read: async (ranges) => arr((await must(g('get', P.sync, JSON.stringify(ranges)))).valueRanges).map((x) => arr(x.values)), write: (L) => must(g('put', P.sync, JSON.stringify(L.map(([range, values]) => ({ range, values }))))), add: (rows) => must(g('add', P.sync, JSON.stringify(rows))) });

  /* ---------- the page's side: Claude's own connectors. Claude asks the owner before the first call ---------- */
  const GS = 'Google Sheets', GD = 'Google Drive', load = (r) => { let p = r && r.payload; if (typeof p === 'string') { try { p = JSON.parse(p); } catch (e) { p = null; } } return isObj(p) ? (isObj(p.content) && !p.values && !p.files ? p.content : p) : {}; };
  const WHY = { approval_required: 'denied', denied: 'denied', not_in_manifest: 'update', needs_reauth: 'connector', server_not_connected: 'connector', unavailable: 'connector' };
  const tool = async (server, name, input) => { if (!S.mcp || !S.mcp.callTool) throw err('update'); try { return load(await S.mcp.callTool(server, name, input, { cache: false })); } catch (e) { if (e && e.why) throw e; const c = String((e && e.code) || ''), t = String((e && e.message) || ''); throw err(WHY[c] || (/404|not found/i.test(t) ? 'lost' : /403|permission/i.test(t) ? 'lost' : 'busy'), c + ' ' + t.slice(0, 120)); } };
  const pageLine = (id) => ({
    read: async (ranges) => { const out = []; for (const range of ranges) out.push(arr((await tool(GS, 'get_values', { spreadsheetId: id, range })).values)); return out; },
    write: async (L) => { for (const [range, values] of L) await tool(GS, 'update_values', { spreadsheetId: id, range, values }); },
    add: (rows) => tool(GS, 'append_values', { spreadsheetId: id, range: 'docs!A1', values: rows }),
  });

  /* ---------- what this side remembers ----------
     seen: path -> the check sum both had when they last agreed ("-" in front: settled, and not here; "!": too long for a row); was: the checklist at that moment; stamp: the cells of "info".
     run: the last collection the phone took in; old: rows that were older than it, by their sum; via: mail summaries that came with it and have no row yet */
  const fresh = (id) => ({ id, stamp: '', seen: {}, was: {}, at: '', ready: false, moved: '', run: '', old: {}, via: {} });
  let st = fresh(''), state = { k: '', n: 0, left: 0 }, busy = false, again = false, tm = 0, on = false, fails = 0, filling = '', hush = { k: '', at: 0 }; const wrote = {}, sums = {};
  const loadSt = (id) => { try { const x = JSON.parse(localStorage.getItem(KEY) || 'null'); if (isObj(x) && x.id === id) { st = Object.assign(fresh(id), x); delete st.bin; /* up to 3.8 */ return; } } catch (e) { /* storage off */ } st = fresh(id); };
  const saveSt = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { /* it is worked out again */ } };
  const link = () => (page() ? (S.app && S.app.sync && S.app.sync.id) || '' : P.sync), mailOn = () => !page() || !(S.app && S.app.sync && S.app.sync.mail === false);
  const docs = () => D.db.raw(), split = (p) => { const i = p.indexOf('/'); return [p.slice(0, i), p.slice(i + 1)]; }, docOf = (p) => { const [c, id] = split(p); return (docs()[c] || {})[id] || null; };
  /* a document is replaced when it changes, never edited in place, so its sum has to be worked out only once */
  const sumOf = (p, d) => { const x = sums[p]; if (x && x[0] === d) return x[1]; const s = Y.sumOf(p, { doc: d }); sums[p] = [d, s]; return s; };
  const mine = () => { const L = [], all = docs(); for (const c of Y.COLLS) for (const id of Object.keys(all[c] || {})) { const p = c + '/' + id; if (Y.travels(p, { mail: mailOn() })) L.push(p); } return L; };
  const goneOf = () => { const d = docOf('meta/deleted') || (page() ? S.deleted : null); return (isObj(d) && isObj(d.ids) && d.ids) || {}; };
  const settle = (p, d, s) => { st.seen[p] = s; const L = d && arr(d.subs).filter((x) => isObj(x) && clean(x.t)); if (L && L.length) st.was[p] = L; else delete st.was[p]; };
  const down = (p) => !page() && Y.DOWN.includes(p);
  /* something here the sheet does not have yet */
  const dirty = () => { const G = goneOf(); let n = 0; for (const p of mine()) if (!down(p) && st.seen[p] !== sumOf(p, docOf(p))) n++; for (const p of Object.keys(st.seen)) if (st.seen[p][0] !== '-' && !docOf(p) && (G[p] || page()) && Y.travels(p, { mail: mailOn() })) n++; return n; };
  const often = (p) => (wrote[p] = arr(wrote[p]).filter((t) => t > Date.now() - 600000)).length >= 12;
  /* The page only. What it shows can be behind the database: the computer just woke up, or the line was cut. So before anything is taken away for what is not on screen,
     here or in the sheet, the database itself is asked. Returns path -> is it there, and under "gone" what the owner deleted */
  const intime = (p, ms) => { let t; return Promise.race([p, new Promise((r, no) => { t = setTimeout(() => no(err('busy', 'the database does not answer')), D.syncLimit || ms); })]).finally(() => clearTimeout(t)); }; /* an answer that never comes must not stop the sync for good */
  const askDb = async (ps) => { const out = { gone: {} }; if (!ps.length) return out; await intime((async () => { const d = await D.db.get('meta/deleted'); if (isObj(d) && isObj(d.ids)) out.gone = d.ids; await Promise.all(ps.map(async (p) => { out[p] = !!(await D.db.get(p)); })); })(), 30000 + ps.length * 200); return out; };

  /* ---------- one round ---------- */
  /* what a step asks for here, gathered so that it is written in one go */
  const gather = () => ({ list: [], bury: {}, back: [] }), store = async (E) => { const del = Object.keys(E.bury).map((t) => [E.bury[t], t]); if (E.list.length || del.length || E.back.length) await intime(D.db.take(E.list, del, E.back), 60000 + (E.list.length + del.length + E.back.length) * 2000); };
  const jot = (E, p, out, L, R) => { if (out.drop) E.list.push([p, null]); else if (out.set) E.list.push([p, out.set]); if (out.bury) E.bury[out.bury] = (E.bury[out.bury] || []).concat(Y.names(p, L)); if (out.unbury) E.back.push(...Y.names(p, R && R.doc)); };
  /* The phone only. A collection cannot reach every row of "docs", so it leaves what it found in a tab of its own, named "run", with its time in A5 of "info".
     The phone takes that in as the word of Claude, and brings the rows of "docs" up to date by the usual round. Has the page written since, then its settings are newer */
  const fromRun = async (C, head, ix) => {
    const when = (c) => Date.parse(cell(c).split(' ')[1]) || 0, later = when(head[2]) > when(head[4]), G = goneOf(), E = gather(), now = D.nowISO(), mail = (p) => /^(mail|news)\//.test(p); let V = [];
    try { V = arr((await C.read(['run!A1:' + Y.LAST]))[0]); } catch (e) { if (e.code !== 400) throw e; /* the tab is gone: nothing to take */ }
    if (V[0] && V[0][0] === head[4]) for (const r of V.slice(1)) {
      const p = cell(r[0]), X = p.indexOf('/') > 0 && Y.COLLS.includes(split(p)[0]) && Y.travels(p) ? Y.read(cell(r[1]), arr(r).slice(3)) : null, row = ix.at[p], L = docOf(p); if (!X || !X.doc || (later && (down(p) || !row))) continue;
      const out = Y.step(p, L, X, { role: 'phone', gone: G[p], was: st.was[p], now }); jot(E, p, out, L, X); if (down(p) && row) st.old[p] = row.sum; if (mail(p) && !row) st.via[p] = 1;
    }
    await store(E); st.run = head[4]; return E.list.length;
  };
  const spans = (ns, gap) => { const out = []; for (const n of ns.slice().sort((a, b) => a - b)) { const l = out[out.length - 1]; if (l && n - l[1] <= gap && n - l[0] < PART) l[1] = n; else out.push([n, n]); } return out; };
  const order = (p) => ['config', 'meta', 'tasks', 'events', 'series', 'alerts', 'inbox', 'stats', 'mail', 'news'].indexOf(split(p)[0]);
  const round = async (force) => {
    const id = link(), C = page() ? pageLine(id) : phoneLine(), head = (await C.read(['info!A1:A6']))[0].map((r) => (r && r[0]) || '');
    /* a phone whose clock is wrong: the times it writes are compared with those of Claude, so they follow the clock of Google. A few seconds do not matter */
    if (!page()) { const k = Number(signed().skew) || 0, v = Math.abs(k) > 120000 ? k : 0; if (Math.abs(v - D.skew) > 60000) D.skew = v; }
    if (head[0] !== Y.FORMAT) throw err(/stopped/.test(head[0]) ? 'stopped' : 'format', head[0]); if (page() && !new RegExp('^page ' + S.app.sync.page + '( |$)').test(cell(head[5]))) throw err('other');
    const ready = / ready /.test(cell(head[5]) + ' '), stamp = JSON.stringify(head.slice(2)); if (ready) { st.ready = true; filling = ''; }
    /* The copy of the page where "Connect" was pressed fills the sheet. Any other one waits, or both would add every row. Two minutes without a word mean that the first one
       was closed, and this one goes on. The clock of another computer can be wrong, so the silence is measured here as well */
    if (page() && !ready && filling !== id) { const at = (c, i) => Date.parse(cell(c).split(' ')[i]) || 0, t = Math.max(at(head[2], 1), at(head[5], 2)), k = head[2] + head[5]; if (hush.k !== k) hush = { k, at: Date.now() }; if (!(t && Date.now() - t > QUIET) && Date.now() - hush.at < QUIET) return 0; }
    if (!force && st.stamp === stamp && !dirty()) return 0;
    const who = role() + ' ' + D.nowISO(), ix = Y.index((await C.read(['docs!A1:C']))[0]); let n = 0; if (!page() && ready && head[4] && st.run !== head[4]) { n = await fromRun(C, head, ix); state.n += n; }
    const G = goneOf(), here = mine(), todo = [], off = [];
    const twice = {}; for (const x of ix.twice) (twice[x.path] = twice[x.path] || []).push(x);
    for (const p of new Set(here.concat(Object.keys(ix.at)))) {
      const r = ix.at[p], L = docOf(p), s = L ? sumOf(p, L) : ''; if (!Y.travels(p, { mail: mailOn() })) { if (page() ? r && !r.gone && (Y.travels(p) || Y.sample(p)) : L && Y.sample(p)) off.push(p); continue; } /* mail was switched off for the phone, or sample tasks went there up to 3.8 */
      if (r && st.old[p]) { if (st.old[p] === r.sum) continue; delete st.old[p]; } /* the collection knew better than this row */ if (r) delete st.via[p];
      if (twice[p]) { todo.push(p); continue; } if (r && L && r.sum === s) { settle(p, L, s); continue; } if (r && !L && st.seen[p] === '-' + r.sum) continue; if (r && r.gone && !L && page()) { if (Y.DOWN.includes(p) || /^(mail|news)\//.test(p)) { settle(p, null, '-' + r.sum); continue; } } if (!r && (!L || down(p) || st.seen[p] === '!' + s)) continue; todo.push(p);
    }
    todo.sort((a, b) => order(a) - order(b) || (a < b ? -1 : 1)); state.left = todo.length;
    /* what a page once wrote, or this one has seen, and is not here any more, without a word about it in "deleted": a collection took it away, or it was lost */
    const lost = new Set(!page() ? [] : todo.filter((p) => { const r = ix.at[p]; return r && !r.gone && (r.page || st.seen[p] === r.sum) && !docOf(p) && !G[p] && !Y.DOWN.includes(p) && !/^(mail|news)\//.test(p); }));
    for (let i = 0; i < todo.length || (i === 0 && off.length); i += PART * 2) {
      const part = todo.slice(i, i + PART * 2), need = []; for (const p of part) { if (ix.at[p]) need.push(ix.at[p].n); for (const x of twice[p] || []) need.push(x.n); }
      /* the rows, each with its own sum: it may have been written again since the short columns were read */
      const sp = spans(need, 3), got = {}; if (sp.length) { const V = page() || sp.length < 40 ? await C.read(sp.map(([a, b]) => 'docs!A' + a + ':' + Y.LAST + b)) : (await C.read(sp.slice(0, 40).map(([a, b]) => 'docs!A' + a + ':' + Y.LAST + b))).concat(await C.read(sp.slice(40).map(([a, b]) => 'docs!A' + a + ':' + Y.LAST + b))); sp.forEach(([a], k) => arr(V[k]).forEach((r, j) => { got[a + j] = arr(r); })); }
      const whos = (p) => [ix.at[p]].concat(twice[p] || []).filter(Boolean).map((x) => cell((got[x.n] || [])[2])), byPage = (p) => whos(p).length > 0 && whos(p).every((w) => /^(page|run)/.test(w)), asks = (p, L, R) => page() && !!R && (L ? !!R.gone && byPage(p) : !!R.doc && (byPage(p) || st.seen[p] === ix.at[p].sum || Y.DOWN.includes(p) || /^(mail|news)\//.test(p)));
      const live = await askDb(!page() ? [] : part.filter((p) => { const r = ix.at[p], w = whos(p); return r && asks(p, docOf(p), w.every((x) => / gone$/.test(x)) ? { gone: 1 } : docOf(p) ? null : { doc: 1 }); }));
      /* from here to the end of this block nothing waits: what is on screen now is what is joined */
      const E = gather(), list = E.list, put = [], add = [], now = D.nowISO(), take = (p, x) => { const r = got[x.n] || []; if (cell(r[0]) !== p) return undefined; return Y.read(cell(r[1]), r.slice(3)); };
      const send = (p, x) => { const r = Y.row(p, x, who), many = often(p); if (!r) { if (x.doc) st.seen[p] = '!' + Y.sumOf(p, x); return; } if (many) return; wrote[p].push(Date.now()); if (ix.at[p]) put.push([ix.at[p].n, r]); else add.push(r); };
      for (const p of part) {
        const L = docOf(p), r = ix.at[p]; let R = r ? take(p, r) : null; if (R === undefined) { again = true; continue; } const broken = r && !R;
        for (const x of twice[p] || []) { const R2 = take(p, x); if (R2 === undefined) { again = true; continue; } R = Y.both(p, R, R2, now); put.push([x.n, Y.EMPTY]); }
        if (broken && !R) { if (L && !down(p)) send(p, { doc: L }); else { put.push([r.n, ['~' + p, '~?', '~' + who]]); st.seen[p] = '-?'; } continue; } /* changed by hand: a side that has a good copy writes it again, and one that has none says so in the sum */
        /* written by a page, or belongs to Claude alone: what this page shows and what the database says must be the same, else this page is behind and waits */
        const ask = asks(p, L, R), gone = ask ? live.gone[p] : G[p]; if (ask) { if (live[p] === undefined) { again = true; continue; } if (live[p] !== !!L) continue; if (lost.size > 10 && lost.has(p) && !L && !gone) { st.seen[p] = '-' + r.sum; continue; } /* so many at once were hardly taken away on purpose: they stay on the phone */ }
        /* deleted here after this very content was seen: that is the later word, even when the content came from a clock that is ahead */
        const since = !L && R && R.doc && st.seen[p] === r.sum ? Y.last(R.doc) + 1000 : 0, late = (t) => (t && Date.parse(t) < since ? D.isoOf(since) : t);
        const out = Y.step(p, L, R, { role: role(), gone: late(gone), was: st.was[p], now: late(now), known: byPage(p) || (!L && !!r && st.seen[p] === r.sum), run: !!st.via[p] });
        if (out.behind) { if (often(p)) continue; /* written again, with a time after that row: a phone may have believed it */ const d = Object.assign({}, L, { me_at: D.isoOf(Math.max(Date.parse(now), Date.parse(R.gone)) + 1000), mine: isObj(L.mine) ? L.mine : {} }); list.push([p, d]); E.back.push(...Y.names(p, L)); send(p, { doc: d }); continue; }
        jot(E, p, out, L, R);
        if (out.push) send(p, out.push); else if (twice[p]) send(p, out.set ? { doc: out.set } : R); if (!out.push && !out.set && !out.drop && !L && r) st.seen[p] = '-' + r.sum; if (out.drop && r) st.seen[p] = '-' + r.sum;
      }
      if (i === 0) for (const p of off) if (page()) send(p, { gone: now }); else list.push([p, null]);
      await store(E);
      if (put.length || add.length) {
        put.sort((a, b) => a[0] - b[0]); const W = []; for (const [k, r] of put) { const l = W[W.length - 1]; if (l && l.b === k - 1 && l.v.length < PART) { l.v.push(r); l.b = k; } else W.push({ a: k, b: k, v: [r] }); }
        if (W.length) await C.write(W.map((w) => ['docs!A' + w.a + ':' + Y.LAST + w.b, w.v])); for (let k = 0; k < add.length; k += PART) await C.add(add.slice(k, k + PART));
        await C.write([[page() ? 'info!A3' : 'info!A4', [['~' + who + ' ' + D.uid('')]]]]); n += put.length + add.length;
      }
      n += list.length; state.n += list.length; state.left = Math.max(0, todo.length - i - PART * 2); if (todo.length > PART * 2) say();
    }
    if (n) { st.stamp = ''; again = true; } else if (!again) { st.stamp = stamp; if (page() && !ready) { await C.write([['info!A6', [['~page ' + S.app.sync.page + ' ready ' + D.nowISO()]]]]); st.ready = true; again = true; } }
    return n;
  };

  /* ---------- the rhythm: on opening, on coming back, a moment after a change, and once a minute while it is in view ---------- */
  const say = () => { D.renderData(); const w = document.getElementById('sync-win'); if (w && w.__fill) w.__fill(); };
  const kick = (ms) => { clearTimeout(tm); if (on) tm = setTimeout(go, ms); };
  const STOP = ['signin', 'lost', 'stopped', 'format', 'other', 'denied', 'update', 'connector'];
  let cur = Promise.resolve(), after = null; const go = (force) => { if (busy) { again = true; return cur; } return (cur = goOn(force)); }; /* the round that runs now */
  const goOn = async (force) => {
    if (!on || !link()) return; if (document.hidden && force !== true && page()) return; busy = true; again = false; const was = state.k, rd = st.ready; let bad = '';
    try { await round(force === true); fails = 0; st.at = D.nowISO(); if (!again) state.left = 0; } catch (e) { bad = (e && e.why) || (e && e.code === 'full' ? 'full' : 'busy'); if (!e || !e.why) console.error(e); else console.warn(e.message); state.say = String((e && e.message) || ''); fails++; }
    busy = false; state.k = bad; saveSt(); if (was !== bad || rd !== st.ready || state.left || !state.once) say(); else side(); state.once = true;
    kick(!bad ? (again ? SOON : EVERY) : STOP.includes(bad) && page() ? 3600000 : bad === 'offline' ? 20000 : Math.min(600000, EVERY * fails));
  };
  /* only the small line about the state is drawn again, so a half-typed note stays where it is */
  const side = () => { const s = document.querySelector('.sync'), x = D.syncState(), t = s && s.querySelector('span'); if (t && t.textContent !== x.title + x.sub) { t.textContent = ''; t.append(h('b', { text: x.title }), x.sub); s.querySelector('.pulse').className = 'pulse ' + x.cls; } const w = document.getElementById('sync-win'); if (w && w.__fill) w.__fill(); };
  const canGo = () => (page() ? !!link() && S.own === true && S.canWrite && !!S.mcp && Y.COLLS.concat(['config/app', 'meta/deleted'], Y.DOWN).every((k) => ['config', 'meta', 'stats'].includes(k) || S.loaded[k]) : !!P.sync && !!H());
  D.syncStart = () => { if (!canGo()) { on = false; return false; } if (!on || st.id !== link()) { on = true; loadSt(link()); state = { k: '', n: 0, left: 0 }; fails = 0; kick(50); } return true; };
  D.onData(() => { if (!S.ready) return; if (!on || st.id !== link()) { D.syncStart(); return; } if (!busy && dirty()) kick(SOON); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && on && !busy) kick(300); });
  window.addEventListener('online', () => { if (on && !busy) kick(500); });
  /* removed here to make room: it stays in Claude, and comes back only when it changes there */
  D.syncLet = (paths) => { for (const p of paths) if (st.seen[p] && st.seen[p][0] !== '-') st.seen[p] = '-' + st.seen[p]; saveSt(); };
  /* a check that is asked for while another one runs comes right after it: only then is "Up to date" true. All who ask meanwhile share that one */
  D.syncNow = () => { if (!on) D.syncStart(); if (busy) return after || (after = cur.catch(() => {}).then(() => { after = null; return D.syncNow(); })); clearTimeout(tm); return go(true); };

  /* ---------- in words ---------- */
  const NEED = { signin: ['Sign in to Google again', 'Google ended the sign-in on this phone. Your changes wait here until you sign in.'], lost: ['The sheet is not there', 'The Google Sheet between this phone and Claude was deleted or closed off.'], stopped: ['The link was stopped', 'The phone stopped the link.'], format: ['The sheet was changed', 'The first cells of the Google Sheet are not as they should be.'], other: ['Another DueDesk uses the sheet', 'The Google Sheet was connected to another DueDesk in Claude.'], full: ['This phone is full', 'There is no room to store the tasks.'], denied: ['Claude was not allowed', 'Claude needs your yes to use Google Sheets for this.'], update: ['Not possible in this DueDesk', 'This DueDesk in Claude has to be updated before a phone can be connected.'], connector: ['Google Sheets is not connected', 'Connect Google Sheets and Google Drive in Claude, under Settings, Connectors.'] };
  D.syncSay = function () {
    if (page()) return null; const k = state.k; if (!D.synced()) return null; const rv = S.review && S.review.at, at = st.at ? D.hmOf(st.at) : '';
    if (NEED[k]) return { cls: 'warn', title: NEED[k][0], sub: 'Press to see what to do' }; if (k === 'offline') return { cls: 'warn', title: 'No internet', sub: dirty() ? 'Your changes wait here' : at ? 'As it was at ' + at : 'It goes on by itself' };
    if (!st.ready) return { cls: 'run', title: 'Waiting for Claude', sub: 'One step left' }; if (state.left > 20) return { cls: 'run', title: 'Getting your tasks', sub: plural(state.left, 'item') + ' to go' };
    if (k === 'busy') return { cls: 'warn', title: 'Google does not answer', sub: 'It tries again by itself' }; return { cls: '', title: 'In step with Claude', sub: rv ? 'Mail read ' + (D.dayOf(rv) === D.TODAY ? 'today ' : D.shortD(D.dayOf(rv)) + ' ') + D.hmOf(rv) : at ? 'Checked at ' + at : 'Checking' };
  };
  /* the empty screen of a phone that still waits for its tasks */
  D.syncEmpty = () => (D.synced() && !S.tasks.length ? D.empty('Your tasks are on their way', st.ready ? 'It takes less than a minute the first time.' : 'They come as soon as this phone is connected in your DueDesk in Claude.', st.ready ? null : D.btn('Show me how', () => D.syncDialogGo({ step: 'claude' }), { cls: 'pr', id: 'sync-empty' })) : null);
  D.syncBanner = function () {
    if (!D.synced() || !S.ready) return null; const b = (t, l, f) => h('div', { class: 'banner', id: 'sync-ban' }, h('span', { text: t }), h('button', { type: 'button', text: l, on: { click: f } }));
    if (state.k === 'signin') return b(NEED.signin[1], 'Sign in', () => D.syncDialogGo({ again: true })); if (NEED[state.k]) return b(NEED[state.k][1], 'What to do', () => D.syncWin()); if (!st.ready && !state.left) return b('One step left: connect this phone in your DueDesk in Claude.', 'Show me', () => D.syncDialogGo({ step: 'claude' })); return null;
  };

  /* ---------- the phone: sign in, make the sheet, show the last step ---------- */
  const ownN = () => S.tasks.filter((t) => !D.isDemo('tasks', t) && t.status === 'open').length;
  /* What was typed on this phone before is kept aside, once for each time it was set up. What came from Claude the last time and was not touched since is not the phone's own */
  const LAST = 'cairn.sync.last', readJ = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } };
  const own = () => { const L = arr(readJ(OWN)).filter((x) => isObj(x) && isObj(x.data)); return L.length ? { L, n: L.reduce((a, x) => a + (x.n || 0), 0) } : null; };
  const unsent = () => {
    const seen = (P.sync && st.id === P.sync ? st.seen : readJ(LAST)) || {}, all = docs(), data = {}; let k = 0, n = 0; for (const c of Object.keys(all)) { data[c] = {}; for (const id of Object.keys(all[c] || {})) { const p = c + '/' + id, d = all[c][id]; if (seen[p] && seen[p] === sumOf(p, d)) continue; if (D.isDemo(c, Object.assign({}, d, { id }))) continue; data[c][id] = d; if (['tasks', 'events', 'series'].includes(c)) k++; if (c === 'tasks' && (!d.status || d.status === 'open')) n++; } }
    return { k, n, data };
  };
  const keepOwn = () => { const { k, n, data } = unsent(); if (k) localStorage.setItem(OWN, JSON.stringify((own() || { L: [] }).L.concat([{ at: D.TODAY, n, data }]))); };
  const begin = async (sheet) => { if (P.sync !== sheet) { try { keepOwn(); } catch (e) { throw err('full'); } D.wipeLocal(); D.savePrefs({ sync: sheet }); } on = false; if (D.linkHome) D.linkHome(); D.syncStart(); D.render(); };
  const makeSheet = async () => { /* one that this app made before is used again, unless the phone stopped it */
    const old = arr((await must(g('find'))).files).filter((f) => f && f.id); for (const f of old) { const r = await g('get', f.id, JSON.stringify(['info!A1:A6'])), v = r.code === 200 && arr(r.body && r.body.valueRanges)[0]; if (v && arr(v.values)[0] && v.values[0][0] === Y.FORMAT) return f.id; }
    const x = await must(g('make', Y.TITLE)); if (!x.id) throw err('busy'); await must(g('put', x.id, JSON.stringify([{ range: 'info!A1:A4', values: [[Y.FORMAT], ['~link ' + D.uid('p')], ['~page'], ['~phone']] }, { range: 'info!B1:B2', values: [['~DueDesk keeps your phone and your DueDesk in Claude in step here. Please do not change anything in this file.'], ['~To stop, use Settings in the DueDesk app on your phone.']] }, { range: 'docs!A1:D1', values: [['~path', '~sum', '~who', '~data']] }]))); return x.id;
  };
  D.syncDialogGo = function (o) {
    o = o || {}; let step = o.code ? 'code' : o.step || 'intro', code = o.code ? Object.assign({ at: Date.now() }, o.code) : null, msg = '', dead = false, timer = 0, redraw = () => {}; const show = (s, m) => { step = s; msg = m || ''; if (!dead) redraw(); };
    const signIn = async () => { show('busy'); const r = await g('start'); if (dead) return; if (r.code !== 200 || !r.body || !r.body.user_code) { show('intro', r.code ? 'Google did not give a code. Try again in a minute.' : 'There is no internet. Connect the phone and try again.'); return; } code = Object.assign({ at: Date.now() }, r.body); show('code'); poll((Number(code.interval) || 5) * 1000); };
    const poll = (ms, first) => { clearTimeout(timer); timer = setTimeout(async () => { if (dead || step !== 'code') return; if (document.hidden) { poll(ms, 1500); return; } const r = await g('poll'), s = r.code === 200 && r.body ? r.body.state : 'wait'; if (dead || step !== 'code') return;
      if (s === 'ok') { ready(); return; } if (s === 'denied') { show('intro', 'You pressed Cancel at Google. Nothing was changed.'); return; } if (s === 'expired' || Date.now() - code.at > (Number(code.expires_in) || 1800) * 1000) { show('intro', 'That code is too old. Press the button for a new one.'); return; } poll(s === 'slow' ? ms + 5000 : ms); }, first || ms); };
    const ready = async () => { show('busy2'); try { if (o.again && P.sync) { on = false; D.syncStart(); close(); D.toast('Signed in. Your changes are on their way.'); return; } await begin(await makeSheet()); show('claude'); D.render(); } catch (e) { console.error(e); if (dead) return; if (e && e.why === 'signin') { show('intro', 'Google did not accept the sign-in. Try again.'); return; } show('retry', e && e.why === 'full' ? 'This phone has no room to put your own tasks aside.' : e && e.why === 'offline' ? 'There is no internet. Connect the phone and try again.' : 'Google did not make the file. Try again in a minute.'); } };
    let close = () => {}; const p = (t) => h('p', { text: t }), warn = () => (msg ? h('p', { class: 'link-msg', 'data-tone': 'warn', role: 'status', id: 'sync-msg', text: msg }) : null);
    D.dialog((box, cl) => {
      close = cl; const seen = signed().signed; if (step === 'intro' && seen && !o.again) step = 'retry';
      redraw = () => {
        const T = { intro: o.again ? 'Sign in to Google again' : o.anew ? 'Set it up again' : 'Your Claude tasks on this phone', busy: 'One moment', code: 'Sign in with Google', busy2: 'One moment', retry: o.anew ? 'Set it up again' : 'Your Claude tasks on this phone', claude: 'Last step: in Claude' }, n = o.anew ? unsent().n : P.sync ? 0 : ownN(); box.textContent = '';
        const B = step === 'intro' || step === 'retry' ? [warn(), o.again ? p('Google asks for this now and then. Your tasks and your changes stay on this phone meanwhile.') : o.anew ? p('The app makes a new file in your Google Drive. Then you connect it once in your DueDesk in Claude, and your tasks come back from there. Until you go on, everything on this phone stays as it is.') : p('This app then shows the same tasks as your DueDesk in Claude, in its own screens, also without internet. What you tick here is ticked there too.'), o.again ? null : h('div', { class: 'link-q' }, h('b', { text: 'How it works' }), p('The two meet in a Google Sheet in your own Google Drive. The app makes that one file, and Google lets it open nothing else of yours.')), o.again || !n ? null : h('div', { class: 'link-q' }, h('b', { text: plural(n, 'open task') + (o.anew ? (n === 1 ? ' has' : ' have') + ' something that Claude does not know yet' : (n === 1 ? ' is' : ' are') + ' only on this phone') }), p('They are put aside first, not deleted. You can add them to your Claude tasks after this.'))]
          : step === 'busy' || step === 'busy2' ? [p(step === 'busy' ? 'Asking Google for a code.' : 'Making the file in your Google Drive.')]
          : step === 'code' ? [h('ol', { class: 'acc-steps' }, h('li', { text: 'Copy this code.' }), h('li', { text: 'Open Google\u2019s page and put it in.' }), h('li', { text: 'Choose the Google account that Claude uses for Google Drive, and press Allow.' }), h('li', { text: 'Come back here. It goes on by itself.' })), h('div', { class: 'sync-code', id: 'sync-code', text: code.user_code }), h('div', { class: 'set-a' }, D.btn('Copy the code', () => { try { H().gCopy(code.user_code); D.toast('Copied.'); } catch (e) { D.toast('Type it by hand.', null, true); } }, { icon: 'copy', id: 'sync-copy' }), D.btn('Open Google\u2019s page', () => { try { H().gCopy(code.user_code); } catch (e) { /* by hand */ } if (!H().gOpen()) D.toast('Open google.com/device in your browser.'); }, { cls: 'pr', icon: 'out', id: 'sync-open' })), h('p', { class: 'set-p3', text: 'The code is only for this phone and works for ' + plural(Math.max(1, Math.round((Number(code.expires_in) || 1800) / 60)), 'minute') + '. Never give it to anybody.' }), h('p', { class: 'set-p3', id: 'sync-blocked', text: 'Does Google say that access is blocked? Then that Google account is not on the list of people who may use this yet. Ask the person who gave you this app, and press Cancel here. Everything else in the app works without it.' })]
          : [p('This phone is ready. Now tell your DueDesk in Claude about it. You do this once:'), h('ol', { class: 'acc-steps' }, h('li', { text: 'Open your DueDesk in Claude, on your computer or in the Claude app.' }), h('li', { text: 'There, open Settings, then Install, and press "Connect my phone".' }), h('li', { text: 'Claude asks if it may use Google Sheets and Google Drive. Allow it.' })), h('p', { class: 'link-msg', 'data-tone': st.ready ? 'ok' : '', role: 'status', id: 'sync-wait', text: st.ready ? 'Connected. Your tasks are here: ' + plural(S.tasks.filter((t) => t.status === 'open').length, 'open task') + '.' : 'Waiting for your DueDesk in Claude. You can close this window.' })];
        const F = step === 'intro' ? [D.btn('Cancel', close), D.btn('Sign in with Google', signIn, { cls: 'pr', icon: 'link', id: 'sync-sign' })] : step === 'retry' ? [D.btn('Cancel', close), D.btn(o.anew ? 'Set it up again' : P.sync ? 'Go on' : 'Use my Claude tasks', ready, { cls: 'pr', id: 'sync-go' })] : step === 'claude' ? [D.btn(st.ready ? 'Done' : 'Close', close, { cls: st.ready ? 'pr' : '', id: 'sync-done' })] : [D.btn('Cancel', close)];
        box.append(h('div', { class: 'dlg-h' }, h('h2', { text: T[step] }), X(close)), h('div', { class: 'dlg-b', id: 'sync-win' }, B), h('div', { class: 'dlg-f' }, F)); const w = document.getElementById('sync-win'); if (w) { const r0 = st.ready; w.__fill = () => { if (step === 'claude' && st.ready !== r0) redraw(); }; }
      };
      redraw();
    });
    const end = D.ui.dlgEnd; D.ui.dlgEnd = () => { dead = true; clearTimeout(timer); if (step === 'code' || step === 'busy') g('drop'); /* closed: the code is no longer needed */ if (end) end(); if (o.first && !P.sync) setTimeout(D.onboard, 0); };
    if (o.code) poll(5000, 300);
  };
  /* Android can end the app while the person is on Google's page. The code still works then: go on with it */
  D.syncResume = () => { const s = signed(), left = Number(s.left) || 0; if (page() || !D.canSync() || s.signed || !s.code || left < 5) return false; D.syncDialogGo({ again: !!P.sync, first: !P.sync && !S.ws.setupDone && !S.tasks.length, code: { user_code: String(s.code), expires_in: left } }); return true; };

  /* ---------- the phone: what is on it, and stopping ---------- */
  const putOwn = async () => { let r = null; for (const x of (own() || { L: [] }).L) { const data = JSON.parse(JSON.stringify(x.data)); for (const c of ['config', 'meta', 'stats', 'mail', 'news', 'inbox']) delete data[c]; const q = await D.importAll({ app: 'duedesk', kind: 'backup', exported: x.at, data }, 'own'); r = r ? Object.assign(q, { n: r.n + q.n, added: r.added + q.added, updated: r.updated + q.updated, gone: r.gone + q.gone, kept: r.kept + q.kept }) : q; } localStorage.removeItem(OWN); return r; };
  const addOwn = async () => { try { const r = await putOwn(); if (r) D.toast(D.importSays(r)); say(); D.redrawDlg(); } catch (e) { console.error(e); D.toast('They could not be added. They are still kept on this phone.', null, true); } };
  const saveOwnFile = async () => { const x = own(); if (!x) return; const data = {}; for (const y of x.L) for (const c of Object.keys(y.data)) data[c] = Object.assign({}, data[c], y.data[c]); await D.saveFile('duedesk-phone-' + x.L[0].at + '.json', JSON.stringify({ app: 'duedesk', kind: 'backup', version: 3, exported: x.L[0].at, data })); };
  /* what was kept aside goes back in, so the phone ends with everything it ever had */
  const stop = () => D.ask('Stop following Claude?', 'The tasks that are on this phone now stay on it, as a copy of its own. No task in Claude is changed or deleted. The Google Sheet between them goes to the bin of your Google Drive. Do you have another phone or tablet that follows Claude? It uses the same sheet, so it stops too, and you have to set it up again there and in Claude.', 'Stop', async () => {
    const id = P.sync, x = own(); on = false; clearTimeout(tm); D.savePrefs({ sync: '' }); try { localStorage.setItem(LAST, JSON.stringify(st.seen)); localStorage.removeItem(KEY); } catch (e) { /* storage full or off */ } st = fresh('');
    try { if (x && !docOf('config/workspace')) { const c = x.L[0].data.config || {}; await D.db.take(Object.keys(c).map((k) => ['config/' + k, c[k]])); } if (x) await putOwn(); } catch (e) { console.error(e); }
    D.toast('Stopped. This phone keeps its own copy.'); D.runRoutines(); D.renderNow(); if (!S.ws.setupDone && !S.tasks.length) setTimeout(D.onboard, 0);
    await g('put', id, JSON.stringify([{ range: 'info!A1', values: [['~duedesk-sync stopped']] }])); await g('bin', id); await g('out'); /* without internet it can be deleted by hand */ });
  const words = () => { const s = D.syncSay(), n = NEED[state.k]; return n ? n[1] : state.k === 'offline' ? 'There is no internet. ' + (dirty() ? 'Your changes wait on this phone and go when it is back.' : 'You can go on working.') : !st.ready ? 'Connect this phone in your DueDesk in Claude, then your tasks come by themselves.' : s && s.title === 'Getting your tasks' ? s.title + ': ' + s.sub + '.' : 'Changes go both ways while the app is open. Last checked at ' + (st.at ? D.hmOf(st.at) : '...') + '.'; };
  const fix = () => (state.k === 'signin' ? D.btn('Sign in', () => D.syncDialogGo({ again: true }), { cls: 'pr', id: 'sync-again' }) : ['lost', 'stopped', 'format', 'other'].includes(state.k) ? D.btn('Set it up again', () => D.syncDialogGo({ anew: true }), { cls: 'pr', id: 'sync-anew' }) /* nothing is let go before the new file is there */ : !st.ready ? D.btn('Show me how', () => D.syncDialogGo({ step: 'claude' }), { cls: 'pr', id: 'sync-how' }) : D.btn('Check now', () => { D.toast('Checking.'); D.syncNow(); }, { icon: 'reset', id: 'sync-check' }));
  /* the rows about it, in the settings and in the small window */
  D.syncRows = function () {
    if (page() || !D.canSync()) return []; if (!D.synced()) return [row('Use your Claude tasks in this app', 'The same tasks as your DueDesk in Claude, in the app\u2019s own screens, also without internet. Ticks go both ways, through a Google Sheet in your own Google Drive.', D.btn('Use my Claude tasks', () => D.syncDialogGo(), { cls: 'pr', icon: 'link', id: 'sync-setup' }))];
    const x = own(), url = D.linkFind ? D.linkFind(P.link).url : '';
    return [row('In step with your DueDesk in Claude', words(), fix(), ''), x && x.n ? row('This phone had ' + plural(x.n, 'open task') + ' of its own', 'They are kept aside. Add them to your Claude tasks: what is there already is not doubled. Or save them to a file.', [D.btn('Add them', addOwn, { id: 'sync-own' }), D.btn('Save to a file', saveOwnFile, { cls: 'gh' })]) : null,
      url ? row('Your DueDesk in Claude', 'Opens in your browser. Settings, routines and Collect now are there.', D.btn('Open it', () => { try { H().openTab(url); } catch (e) { /* no browser */ } }, { icon: 'out' })) : null, row('Stop', 'This phone then keeps a copy of its own.', D.btn('Stop following Claude', stop, { cls: 'gh', id: 'sync-stop' }))].filter(Boolean);
  };
  D.syncWin = () => D.dialog((box, close) => { box.append(h('div', { class: 'dlg-h' }, h('h2', { text: 'This phone and Claude' }), X(close)), h('div', { class: 'dlg-b set-sec', id: 'sync-win' })); const w = box.querySelector('#sync-win'); w.__fill = () => { w.textContent = ''; D.put(w, D.syncRows()); }; w.__fill(); });
  D.syncBox = () => (D.canSync() ? h('div', { class: 'note-c hint', id: 'ob-syncbox' }, h('small', { text: 'Already use DueDesk inside Claude?' }), h('p', { text: 'Then there is nothing to set up here. This app can show the same tasks, in its own screens, also without internet.' }), D.btn('Use my Claude tasks', () => D.syncDialogGo({ first: true }), { cls: 'pr', icon: 'link', id: 'ob-sync' })) : null);

  /* ---------- the page inside Claude: "Connect my phone" ---------- */
  const sheetId = (t) => { const m = /\/spreadsheets\/d\/([A-Za-z0-9_-]{20,80})/.exec(String(t || '')) || /^\s*([A-Za-z0-9_-]{30,80})\s*$/.exec(String(t || '')); return m ? m[1] : ''; };
  const putApp = async (sync) => { await D.db.update('config/app', { sync }); S.app = Object.assign({}, S.app, { sync: Object.assign({}, S.app && S.app.sync, sync) }); };
  const keep = (sync) => putApp(sync).catch((e) => { console.warn(e); throw err('save'); });
  const connect = async (typed) => {
    let L = typed ? [typed] : arr((await tool(GD, 'search_files', { query: "title contains 'DueDesk sync' and mimeType = 'application/vnd.google-apps.spreadsheet' and trashed = false", orderBy: 'modifiedTime desc', pageSize: 10, excludeContentSnippets: true })).files).map((f) => f && f.id).filter(Boolean), other = 0; const pid = (S.app && S.app.sync && S.app.sync.page) || D.uid('d');
    for (const id of L) { let v = null; try { v = (await pageLine(id).read(['info!A1:A6']))[0].map((r) => (r && r[0]) || ''); } catch (e) { if (e.why !== 'lost' && e.why !== 'busy') throw e; continue; } if (v[0] !== Y.FORMAT) continue; const has = /^page (\S+)/.exec(cell(v[5])); if (has && has[1] !== pid && !typed) { other++; continue; }
      /* the name of this DueDesk is saved first: a sheet that carries a name nobody kept would count as another DueDesk's for ever */
      if (!(S.app && S.app.sync && S.app.sync.page)) await keep({ page: pid });
      filling = id; await pageLine(id).write([['info!A6', [['~page ' + pid + ' ' + D.nowISO()]]]]); await keep({ id, page: pid, mail: !(S.app && S.app.sync && S.app.sync.mail === false), at: D.nowISO() }); on = false; D.syncStart(); st.ready = false; for (let i = 0; i < 6 && (i === 0 || (!state.k && !st.ready)); i++) await D.syncNow(); return id; }
    throw err(typed ? 'notsheet' : other ? 'taken' : 'none');
  };
  D.phoneDialog = function () {
    let step = 'start', msg = '', redraw = () => {}, dead = false, tick = 0; const SAY = { none: 'Claude did not find the file of your phone yet. On the phone, open the DueDesk app, press "Use my Claude tasks" and sign in with Google. Then press Connect again.', taken: 'The file Claude found belongs to another DueDesk. On the phone, press "Stop following Claude", set it up again, and come back here.', notsheet: 'That is not the file of the DueDesk app. Its name is "' + Y.TITLE + '".', denied: 'Claude was not allowed to do this. Press Connect again and allow it.', save: 'Your DueDesk could not save this. Press Connect again in a minute.', busy: 'Google Sheets did not answer. Try again in a minute.' };
    const busyText = () => (state.left ? 'Sending your tasks: ' + plural(state.left, 'item') + ' to go.' : 'Looking for the file of your phone in your Google Drive. Claude may ask if it may use Google Drive and Google Sheets: allow it.');
    const run = async () => { const f = document.getElementById('phone-url'), typed = f && f.value.trim() ? sheetId(f.value) || 'x' : ''; if (typed === 'x') { msg = SAY.notsheet; redraw(); return; } step = 'busy'; msg = ''; redraw(); tick = setInterval(() => { const e = document.getElementById('phone-busy'), t = busyText(); if (!dead && e && e.textContent !== t) e.textContent = t; }, 1500); /* only the words, so the window stays still */ try { await connect(typed); step = state.k ? 'start' : 'done'; msg = state.k ? SAY[state.k] || (NEED[state.k] || [])[1] || SAY.busy : ''; } catch (e) { console.warn(e); step = 'start'; msg = SAY[e.why] || (NEED[e.why] || [])[1] || SAY.busy; } clearInterval(tick); if (!dead) redraw(); D.render(); };
    D.dialog((box, close) => {
      redraw = () => { const old = (document.getElementById('phone-url') || {}).value || ''; box.textContent = ''; const n = mine().filter((p) => p.indexOf('tasks/') === 0).length, at = D.linkFind ? D.linkFind(S.app && S.app.link).url : '';
        box.append(h('div', { class: 'dlg-h' }, h('h2', { text: step === 'done' ? 'Your phone is connected' : 'Connect my phone' }), X(close)), h('div', { class: 'dlg-b' }, step === 'done' ? [h('p', { text: 'Your tasks are on their way to your phone. From now on a change on one side shows on the other within about a minute, while both are open.' }), h('p', { text: 'A tick on the phone while this page is closed waits in the sheet. It is taken in when you open DueDesk here.' })] : step === 'busy' ? [h('p', { id: 'phone-busy', text: busyText() })] : [msg ? h('p', { class: 'link-msg', 'data-tone': 'warn', role: 'status', id: 'phone-msg', text: msg }) : null, h('p', { text: 'The DueDesk app on your phone then shows these same tasks, in its own screens.' }), h('ol', { class: 'acc-steps' }, h('li', { text: 'On the phone, open the DueDesk app, press "Use my Claude tasks" and sign in with Google. It makes a file named "' + Y.TITLE + '" in your Google Drive.' }), h('li', { text: 'Press Connect here. Claude asks if it may use Google Drive and Google Sheets. Allow it.' })), h('p', { class: 'set-p3', text: plural(n, 'task') + ' and what belongs to them go into that file. It is yours alone. Mail summaries go too, unless you switch them off.' }), h('details', { class: 'link-q' }, h('summary', { text: 'Claude cannot find the file?' }), h('p', { text: 'Open it in Google Drive and paste its address here.' }), h('input', { type: 'text', class: 'in', id: 'phone-url', value: old, placeholder: 'https://docs.google.com/spreadsheets/\u2026', 'aria-label': 'Address of the sheet', autocomplete: 'off' })), h('details', { class: 'link-q', id: 'phone-nobtn' }, h('summary', { text: 'The app has no button "Use my Claude tasks"?' }), h('p', { text: 'Then it was made without the sign-in to Google. Press "Link to my DueDesk in Claude" in it and paste ' + (at ? 'this link: ' + at : 'the address of this page. It starts with https://claude.ai/') + ' The app then opens this DueDesk in the browser of the phone.' }))]),
          h('div', { class: 'dlg-f' }, step === 'done' ? D.btn('Done', close, { cls: 'pr', id: 'phone-done' }) : [D.btn('Cancel', close), step === 'busy' ? null : D.btn('Connect', run, { cls: 'pr', icon: 'link', id: 'phone-go' })])); };
      redraw();
    });
    const end = D.ui.dlgEnd; D.ui.dlgEnd = () => { dead = true; clearInterval(tick); if (end) end(); };
  };
  const mailTo = async (v) => { try { await putApp({ mail: v }); D.toast(v ? 'Mail summaries go to your phone.' : 'Mail summaries are taken off your phone.'); D.syncNow(); } catch (e) { D.toast('That was not saved. Try again.', null, true); } D.render(); };
  D.phoneRows = function () {
    if (!page() || S.own === false) return []; const s = S.app && S.app.sync, has = s && s.id, n = NEED[state.k];
    if (!has) return [row('Android phone', D.withLink('Get the DueDesk app: on your phone, open ' + D.fileUrl('DueDesk.apk') + ' and open the file it downloads. It can show these same tasks in its own screens, also without internet.'), D.btn('Connect my phone', () => D.phoneDialog(), { cls: 'pr', icon: 'link', id: 'phone-connect' }))];
    return [row('Android phone', n ? n[1] : state.k ? 'Google Sheets does not answer now. It tries again by itself.' : state.left ? 'Sending: ' + plural(state.left, 'item') + ' to go.' : 'Connected. ' + (st.at ? 'Last checked at ' + D.hmOf(st.at) + '.' : 'Checking.'), [n ? D.btn('Connect again', () => D.phoneDialog(), { cls: 'pr', id: 'phone-connect' }) : D.btn('Check now', () => D.syncNow().then(() => { D.toast(state.k ? 'Google Sheets did not answer.' : 'Up to date.'); D.render(); }), { icon: 'reset', id: 'phone-check' }), D.btn('Disconnect', () => D.ask('Disconnect the phone?', 'The phone keeps what it has, and gets nothing new. Nothing here is changed.', 'Disconnect', async () => { on = false; clearTimeout(tm); await putApp({ id: '' }); D.render(); }), { cls: 'gh' })]),
      row('Mail summaries on the phone', 'All mail summaries, work mail too. Switched off, only tasks, events, alerts and routines go.', D.toggle(mailOn(), mailTo, 'Mail summaries on the phone'))];
  };
  D.syncTest = { state: () => ({ on, busy, st, state, dirty: dirty(), signed: H() ? signed() : null }), round: () => D.syncNow(), look: () => { clearTimeout(tm); return go(); } };
})();
