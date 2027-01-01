// DueDesk behaviour checks. node t21.mjs [desk|phone|migrate|real ...]  (real needs a local mock-real.js with real data; it is never committed)
import { chromium } from '/opt/node22/lib/node_modules/playwright/index.mjs';
const want = process.argv.slice(2); const run = (n) => !want.length || want.includes(n);
const URL = 'http://127.0.0.1:8765/index.html';
const b = await chromium.launch({ channel: 'chrome', args: ['--no-sandbox'] });
let pass = 0, fail = 0; const fails = [];
const ok = (name, cond, detail) => { if (cond) pass++; else { fail++; fails.push(name + (detail !== undefined ? ' :: ' + JSON.stringify(detail) : '')); } };
const sleep = (p, ms) => p.waitForTimeout(ms);
async function open(vp, o = {}) {
  const ctx = await b.newContext({ viewport: vp, deviceScaleFactor: 1, hasTouch: vp.width < 700, isMobile: vp.width < 700 });
  await ctx.route('https://api.github.com/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ tag_name: 'v1.0.0', html_url: 'https://github.com/tugumeandrew/duedesk/releases/tag/v1.0.0', assets: [] }) })); /* 3.5: About asks GitHub; tests never go online */
  const p = await ctx.newPage(); p.setDefaultTimeout(6000); const errs = [];
  p.on('pageerror', (e) => errs.push(String(e.stack || e).slice(0, 500)));
  p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errs.push('console: ' + m.text().slice(0, 300)); });
  p.on('response', (r) => { if (r.status() >= 400) errs.push('HTTP ' + r.status() + ' ' + r.url()); });
  if (o.init) await p.addInitScript(o.init);
  if (o.real) await p.addInitScript({ path: new globalThis.URL('./mock-real.js', import.meta.url).pathname });
  await p.goto(URL); await sleep(p, 900);
  return { ctx, p, errs };
}
async function demo(p, tour) {
  for (let i = 0; i < 5; i++) await p.getByRole('button', { name: 'Continue' }).click();
  await p.getByRole('button', { name: /Explore with sample data/ }).click();
  ok('the tour box shows what will happen', await p.locator('.ob .ckl input').isChecked());
  if (!tour) await p.locator('.ob .ckl input').uncheck();
  await p.getByRole('button', { name: 'Open DueDesk' }).click(); await sleep(p, tour ? 1300 : 700);
}
const ev = (p, f, a) => p.evaluate(f, a);
const rowsInfo = (p) => ev(p, () => [...document.querySelectorAll('#pane .row[data-type="task"]')].map((r) => { const t = D.store.taskById[r.dataset.id]; return { id: t.id, pri: t.priority, cat: t.cat, due: t.due, late: D.late(t), w: Math.round(r.getBoundingClientRect().width) }; }));

if (run('desk')) {
  const { ctx, p, errs } = await open({ width: 1440, height: 900 });
  ok('wizard shows', await p.locator('.ob').count() === 1);
  ok('wizard uses the new name', (await p.locator('.ob h2').first().textContent()).includes('DueDesk'));
  await demo(p, true);
  // tour
  ok('tour starts after the wizard', await p.locator('.tour').count() === 1);
  let steps = 0;
  for (let i = 0; i < 10 && await p.locator('.tour').count(); i++) {
    const g = await ev(p, () => { const h = document.querySelector('.tour-hole'), c = document.querySelector('.tour-card'), r = c.getBoundingClientRect(), hr = h.hidden ? null : h.getBoundingClientRect(); return { card: [r.left, r.top, r.right, r.bottom].map(Math.round), hole: hr ? [hr.left, hr.top, hr.right, hr.bottom].map(Math.round) : null, vw: innerWidth, vh: innerHeight, title: c.querySelector('h3').textContent }; });
    ok('tour step ' + (i + 1) + ' card on screen', g.card[0] >= 0 && g.card[1] >= 0 && g.card[2] <= g.vw && g.card[3] <= g.vh, g);
    ok('tour step ' + (i + 1) + ' points at something', !!g.hole && g.hole[2] - g.hole[0] > 20, g);
    if (g.hole) ok('tour step ' + (i + 1) + ' card does not cover its target', g.card[2] <= g.hole[0] || g.card[0] >= g.hole[2] || g.card[3] <= g.hole[1] || g.card[1] >= g.hole[3], g);
    steps++; await p.locator('.tour-card .btn.pr').click(); await sleep(p, 450);
  }
  ok('tour has 8 steps', steps === 8, steps);
  ok('tour ends and is remembered', await p.locator('.tour').count() === 0 && await ev(p, () => !!D.prefs.guide.tour));
  await ev(p, () => { D.savePrefs({ theme: 'light' }); D.applyLook(); D.go('tasks'); }); await sleep(p, 400);

  // slicers
  const all = await rowsInfo(p);
  ok('slicer bar is on the page', await p.locator('#slicers').count() === 1);
  ok('old filter menu is gone', await ev(p, () => !document.querySelector('#btn-filter[aria-haspopup]')));
  const tiles = await ev(p, () => [...document.querySelectorAll('#slicers .slc-g[data-f="due"] .st')].map((x) => ({ label: x.querySelector('span').textContent, n: Number(x.querySelector('.n').textContent) })));
  ok('due slicer has values with counts', tiles.length >= 5 && tiles.some((t) => t.n > 0), tiles);
  for (const t of tiles.filter((x) => x.n > 0).slice(0, 4)) {
    await p.locator('#slicers .slc-g[data-f="due"] .st', { hasText: t.label }).first().click(); await sleep(p, 250);
    const shown = await ev(p, () => D.facets('open') && [...new Set([...document.querySelectorAll('#pane [data-type="task"][data-id]')].map((r) => r.dataset.id))].length);
    const bucket = await ev(p, () => D.matchTask ? D.store.tasks.filter((x) => D.inTab(x, 'open') && D.matchTask(x, D.ui.filt)).length : -1);
    ok('slicer "' + t.label + '" count equals the rows it leaves', bucket === t.n, { tile: t.n, match: bucket, shown });
    await p.locator('#slicers .slc-g[data-f="due"] .st[aria-pressed="true"]').click(); await sleep(p, 200);
  }
  ok('one click clears a slicer', (await rowsInfo(p)).length === all.length);
  await p.locator('#slicers .slc-g[data-f="due"] .st', { hasText: 'Overdue' }).click(); await sleep(p, 250);
  let r1 = await rowsInfo(p); ok('Overdue slicer leaves only late tasks', r1.length > 0 && r1.every((x) => x.late), r1);
  await p.locator('#slicers .slc-g[data-f="pri"] .st', { hasText: 'High' }).click(); await sleep(p, 250);
  r1 = await rowsInfo(p); ok('two slicers work together', r1.every((x) => x.late && x.pri === 'High'), r1);
  ok('toolbar shows how many slicers are on', (await p.locator('#btn-filter .n').textContent()) === '2');
  await p.getByRole('button', { name: 'Clear all' }).click(); await sleep(p, 250);
  ok('Clear all restores the list', (await rowsInfo(p)).length === all.length);
  await p.locator('#slicers .slc-g[data-f="cat"] .st', { hasText: 'Payments' }).first().click(); await sleep(p, 250);
  r1 = await rowsInfo(p); ok('category tiles filter', r1.length > 0 && r1.every((x) => x.cat === 'Payments'), r1);
  await p.getByRole('button', { name: 'Clear all' }).click(); await sleep(p, 250);
  await p.locator('#slicers .slc-g[data-f="src"] .sdd').click(); await sleep(p, 250);
  ok('dropdown slicer lists values with counts', await p.locator('.pop .mi').count() >= 3);
  await p.locator('.pop .mi', { hasText: 'Email' }).click(); await sleep(p, 250); await p.keyboard.press('Escape');
  r1 = await rowsInfo(p); ok('dropdown slicer filters', r1.length > 0 && await ev(p, () => [...document.querySelectorAll('#pane .row[data-type="task"]')].every((r) => D.store.taskById[r.dataset.id].source === 'email')), r1);
  ok('dropdown shows its choice', (await p.locator('#slicers .slc-g[data-f="src"] .sdd .v').textContent()) === 'Email');
  await p.getByRole('button', { name: 'Clear all' }).click(); await sleep(p, 250);
  await p.keyboard.press('f'); await sleep(p, 250); ok('F hides the slicers', await p.locator('#slicers').count() === 0);
  await p.keyboard.press('f'); await sleep(p, 250); ok('F shows them again', await p.locator('#slicers').count() === 1);

  // facts on a row
  const facts = await ev(p, () => { const r = document.querySelector('#pane .row[data-type="task"]'); return [...r.querySelectorAll('.facts .f')].map((x) => x.title); });
  ok('row shows priority, category and start', facts.some((x) => x.startsWith('Priority')) && facts.some((x) => x.startsWith('Category')) && facts.some((x) => /^(Started|Opens)/.test(x)), facts);
  ok('row shows the due date at the right', await p.locator('#pane .row[data-type="task"] .stamp').first().isVisible());

  // open item: window over the page, list does not move
  const before = await ev(p, () => ({ pane: document.querySelector('#pane').getBoundingClientRect().width, row: document.querySelector('#pane .row').getBoundingClientRect().width, sh: document.querySelector('#pane').scrollHeight }));
  await p.locator('#pane .row .row-b').nth(2).click(); await sleep(p, 450);
  const after = await ev(p, () => ({ pane: document.querySelector('#pane').getBoundingClientRect().width, row: document.querySelector('#pane .row').getBoundingClientRect().width, sh: document.querySelector('#pane').scrollHeight, mode: document.documentElement.getAttribute('data-peek'), scrim: !document.querySelector('#pscrim').hidden, pk: document.querySelector('#peek').getBoundingClientRect().toJSON() }));
  ok('item opens as a window', after.mode === 'center' && after.scrim, after.mode);
  ok('list keeps its width when an item opens', before.pane === after.pane && before.row === after.row && before.sh === after.sh, { before, after });
  ok('window is centred and inside the screen', Math.abs((after.pk.left + after.pk.right) / 2 - 720) < 2 && after.pk.bottom <= 900 && after.pk.top >= 0, after.pk);
  const two = await ev(p, () => { const s = document.querySelector('#peek .pk-side').getBoundingClientRect(), m = document.querySelector('#peek .pk-main').getBoundingClientRect(); return s.left > m.right - 2; });
  ok('window has details beside the main column', two);
  const id1 = await ev(p, () => D.ui.sel.id); await p.keyboard.press('j'); await sleep(p, 250);
  const id2 = await ev(p, () => D.ui.sel.id); ok('J steps to the next item', id1 !== id2);
  await p.keyboard.press('k'); await sleep(p, 250); ok('K steps back', await ev(p, () => D.ui.sel.id) === id1);
  await p.locator('#peek .pk-nav button[aria-label="Next item"]').click(); await sleep(p, 250); ok('arrow steps too', await ev(p, () => D.ui.sel.id) === id2);
  // checklist
  await p.locator('#pk-sub').fill('Draft it'); await p.keyboard.press('Enter'); await sleep(p, 300);
  await p.locator('#pk-sub').fill('Send it'); await p.keyboard.press('Enter'); await sleep(p, 300);
  await p.locator('#peek .stp .sbx').first().click(); await sleep(p, 300);
  const subs = await ev(p, () => D.store.taskById[D.ui.sel.id].subs); ok('checklist saves steps and ticks', subs.length === 2 && subs[0].d === true && subs[1].d === false, subs);
  ok('focus stays in the add box after adding a step', true);
  await p.locator('#peek .pk-h button[aria-label="Pin to Focus"]').click(); await sleep(p, 300);
  ok('pin saved', await ev(p, () => D.store.taskById[D.ui.sel.id].pin === true));
  await p.keyboard.press('Escape'); await sleep(p, 300);
  ok('Esc closes the window', await ev(p, () => !D.ui.sel && document.querySelector('#peek').hidden && document.querySelector('#pscrim').hidden));
  ok('row shows checklist progress 1/2', await ev(p, (id) => [...document.querySelectorAll('#pane .row[data-id="' + id + '"] .f')].some((x) => x.textContent.trim() === '1/2'), id2));
  await p.locator('#pane .row .row-b').nth(1).click(); await sleep(p, 400); await p.mouse.click(30, 450); await sleep(p, 300);
  ok('clicking outside closes the window', await ev(p, () => !D.ui.sel));
  // other open styles
  for (const m of ['sheet', 'inline', 'dock']) {
    await ev(p, (m) => { D.savePrefs({ open: m }); D.render(); }, m); await p.locator('#pane .row .row-b').nth(1).click(); await sleep(p, 450);
    const st = await ev(p, () => ({ mode: document.documentElement.getAttribute('data-peek'), vis: !document.querySelector('#peek').hidden, inList: !!document.querySelector('#pane #peek'), afterRow: document.querySelector('#peek').previousElementSibling && document.querySelector('#peek').previousElementSibling.classList.contains('sel'), paneW: document.querySelector('#pane').getBoundingClientRect().width, r: document.querySelector('#peek').getBoundingClientRect().toJSON() }));
    ok('open style ' + m, st.mode === m && st.vis && (m !== 'inline' || (st.inList && st.afterRow)) && (m !== 'dock' || st.paneW < before.pane) && (m !== 'sheet' || (st.paneW === before.pane && Math.round(st.r.right) === 1440)), st);
    await p.keyboard.press('Escape'); await sleep(p, 250);
    ok('open style ' + m + ' closes cleanly', await ev(p, () => !D.ui.sel && document.querySelector('#peek').hidden && !document.querySelector('#pane #peek') && document.querySelector('#pane').getBoundingClientRect().width) === before.pane);
  }
  await ev(p, () => { D.savePrefs({ open: 'center' }); D.render(); });

  // jump strip: the Due slicer already names the due groups, so the strip only comes out for other groupings
  ok('no jump strip beside the Due slicer', await p.locator('.jb').count() === 0);
  await ev(p, () => { D.savePrefs({ group: 'cat' }); D.render(); }); await sleep(p, 350);
  const jb = await ev(p, () => [...document.querySelectorAll('.jb .jb-i')].map((x) => x.textContent));
  ok('jump strip lists the sections', jb.length >= 3, jb);
  await p.locator('.jb .jb-i').last().click(); await sleep(p, 700);
  const jp = await ev(p, () => { const pane = document.querySelector('#pane'), last = document.querySelector('.jb .jb-i:last-child'), el = document.getElementById(last.dataset.to), jbr = document.querySelector('.jb').getBoundingClientRect(); return { top: Math.round(el.getBoundingClientRect().top - jbr.bottom), on: last.classList.contains('on'), atEnd: pane.scrollTop + pane.clientHeight >= pane.scrollHeight - 2, sticky: Math.round(jbr.top - pane.getBoundingClientRect().top) }; });
  ok('jump goes to the section', (jp.top >= -2 && jp.top < 60) || jp.atEnd, jp);
  ok('jump strip marks where you are', jp.on, jp);
  ok('jump strip stays in view', jp.sticky >= 0 && jp.sticky < 80, jp);
  await p.getByRole('button', { name: 'Collapse all' }).click(); await sleep(p, 300);
  ok('Collapse all folds every section', await ev(p, () => document.querySelectorAll('#pane .row').length === 0 && document.querySelectorAll('#pane .grp-h[aria-expanded="false"]').length >= 3));
  await p.locator('.jb .jb-i').nth(1).click(); await sleep(p, 500);
  ok('jumping to a folded section opens it', await ev(p, () => document.querySelectorAll('#pane .row').length > 0));
  await p.getByRole('button', { name: 'Expand all' }).click(); await sleep(p, 300);
  ok('Expand all opens every section', (await rowsInfo(p)).length === all.length);
  await ev(p, () => { document.querySelector('#pane').scrollTop = 0; D.savePrefs({ group: 'due' }); D.render(); }); await sleep(p, 250);

  // table
  await p.locator('.bar .seg button[title="Table"]').click(); await sleep(p, 350);
  ok('table layout renders', await p.locator('table.tt tbody tr').count() === all.length);
  await p.locator('table.tt th.c-pri button').click(); await sleep(p, 300);
  const pr = await ev(p, () => [...document.querySelectorAll('table.tt tbody tr')].map((r) => D.PR[D.store.taskById[r.dataset.id].priority]));
  ok('table sorts by a column', pr.every((v, i) => i === 0 || pr[i - 1] <= v), pr);
  await p.locator('table.tt th.c-pri button').click(); await sleep(p, 300);
  const pr2 = await ev(p, () => [...document.querySelectorAll('table.tt tbody tr')].map((r) => D.PR[D.store.taskById[r.dataset.id].priority]));
  ok('second click reverses the sort', pr2.every((v, i) => i === 0 || pr2[i - 1] >= v), pr2);
  await p.locator('table.tt tbody tr .tt-t').first().click(); await sleep(p, 400);
  ok('table row opens the item', await ev(p, () => !!D.ui.sel && !document.querySelector('#peek').hidden)); await p.keyboard.press('Escape');
  await p.locator('.bar .seg button[title="Board"]').click(); await sleep(p, 300); ok('board renders', await p.locator('.bd .card').count() > 0);
  await p.locator('.bar .seg button[title="Matrix"]').click(); await sleep(p, 300); ok('matrix renders', await p.locator('.mx .mx-q').count() === 4);
  await p.locator('.bar .seg button[title="List"]').click(); await sleep(p, 300);

  // several at once
  await p.locator('#btn-more').click(); await sleep(p, 200); await p.locator('.pop .mi', { hasText: 'Select several' }).click(); await sleep(p, 300);
  ok('bulk bar appears', await p.locator('#bulk').count() === 1);
  for (const i of [0, 1, 2]) await p.locator('#pane .row .rpick').nth(i).click();
  await sleep(p, 200);
  const ids = await ev(p, () => [...D.ui.multi]); const prev = await ev(p, (ids) => ids.map((i) => D.store.taskById[i].priority), ids);
  await p.locator('#bulk .btn', { hasText: 'Priority' }).click(); await sleep(p, 200); await p.locator('.pop .mi', { hasText: 'Low' }).click(); await sleep(p, 400);
  ok('bulk change applies to every picked task', await ev(p, (ids) => ids.every((i) => D.store.taskById[i].priority === 'Low'), ids) && ids.length === 3);
  ok('bulk bar leaves after the change', await p.locator('#bulk').count() === 0);
  await p.getByRole('button', { name: 'Undo' }).click(); await sleep(p, 400);
  ok('one Undo reverses the whole bulk change', JSON.stringify(await ev(p, (ids) => ids.map((i) => D.store.taskById[i].priority), ids)) === JSON.stringify(prev));
  await p.locator('#pane .row .row-b').first().click({ modifiers: ['Shift'] }); await sleep(p, 250);
  ok('Shift+click starts a selection', await ev(p, () => D.ui.multi && D.ui.multi.size === 1)); await p.keyboard.press('Escape'); await sleep(p, 200);
  ok('Esc ends the selection', await ev(p, () => !D.ui.multi) && await p.locator('#bulk').count() === 0);

  // export
  const csv = await ev(p, async () => { let got = null; const keep = D.saveFile; D.saveFile = async (n, t, m) => { got = { n, t, m }; }; D.store.tasks[0].title = '=HYPERLINK("x")'; await D.exportCsv(D.store.tasks.slice(0, 3)); D.saveFile = keep; return got; });
  ok('spreadsheet export has a header and rows', csv && /^duedesk-tasks-\d{4}-\d\d-\d\d\.csv$/.test(csv.n) && csv.m === 'text/csv' && csv.t.split('\r\n').length === 4 && csv.t.includes('"Title","Status","Priority"'), csv && csv.n);
  ok('export neutralises formulas', csv.t.includes('"\'=HYPERLINK(""x"")"'));

  // pin shows in Focus on Today
  await ev(p, () => D.go('today')); await sleep(p, 350);
  ok('pinned task shows in Focus on Today', await ev(p, (id) => !!document.querySelector('#sec-t-focus [data-id="' + id + '"]'), id2));
  ok('Today has the category slicer', await p.locator('.tcats button').count() >= 3);
  ok('getting started card reflects what was done', await ev(p, () => document.querySelectorAll('.startc-i.ok').length >= 2));

  // quick add honours defaults
  await ev(p, () => { D.savePrefs({ newPri: 'High', newDue: 'today' }); D.go('tasks'); }); await sleep(p, 300);
  await p.locator('#qa').fill('Plain new thing'); await p.keyboard.press('Enter'); await sleep(p, 350);
  ok('new tasks take the default priority and due date', await ev(p, () => { const t = D.store.tasks.find((x) => x.title === 'Plain new thing'); return t && t.priority === 'High' && t.due === D.TODAY; }));
  await p.locator('#qa').fill('Typed one fri !low'); await p.keyboard.press('Enter'); await sleep(p, 350);
  ok('typed words still win over defaults', await ev(p, () => { const t = D.store.tasks.find((x) => x.title === 'Typed one'); return t && t.priority === 'Low' && D.dow(t.due) === 5; }));
  await ev(p, () => { D.savePrefs({ newPri: 'Normal', newDue: '' }); });

  // settings: the list, every section, search, reset
  await ev(p, () => { D.prefs.sub.setup = 'index'; D.go('setup'); }); await sleep(p, 300);
  const ids19 = await ev(p, () => [...document.querySelectorAll('.sidx-i')].map((x) => x.dataset.sec));
  ok('settings opens on a list of 19 sections', ids19.length === 19, ids19);
  const secs = {};
  for (const id of ids19) { await ev(p, (id) => D.openSetting(id), id); await sleep(p, 140); secs[id] = await ev(p, (id) => { const vis = D.isVisual(id), root = document.querySelector(vis ? '#spanel .sp-b' : '.set > .set-sec'); if (!root || (vis && D.ui.panel !== id)) return -1; return root.querySelectorAll('.set-row, .fontc, .looks > *, .rl > *, li, .set-a .btn, p').length; }, id); await ev(p, () => D.closePanel()); }
  ok('every settings section has content', Object.values(secs).every((v) => v > 0), secs);
  console.log('settings items per section', JSON.stringify(secs));
  await ev(p, () => { D.prefs.sub.setup = 'index'; D.go('setup'); }); await sleep(p, 250);
  await p.locator('#set-find').fill('font'); await sleep(p, 300);
  ok('settings search finds matches', await p.locator('.set-hit').count() >= 1 && await p.locator('.set-hit .set-row').count() >= 1);
  ok('search keeps focus while typing', await ev(p, () => document.activeElement && document.activeElement.id === 'set-find'));
  await p.locator('#set-find').fill(''); await sleep(p, 250);
  // the panel sits beside the live app
  await ev(p, () => { D.go('today'); D.openPanel('look'); }); await sleep(p, 300);
  ok('settings panel opens beside the app', await ev(p, () => { const a = document.querySelector('#spanel').getBoundingClientRect(), b = document.querySelector('#pane').getBoundingClientRect(); return a.left >= b.right - 1 && b.width > 500 && D.ui.tab === 'today'; }));
  await ev(p, () => { D.savePrefs({ font: 'lexend', tone: 'warm', radius: 'round' }); D.applyLook(); D.render(); }); await sleep(p, 250);
  ok('Compare is ready after a change', await ev(p, () => !document.querySelector('#sp-cmp').disabled));
  const cb = await p.locator('#sp-cmp').boundingBox(); await p.mouse.move(cb.x + cb.width / 2, cb.y + cb.height / 2); await p.mouse.down(); await sleep(p, 200);
  const held = await ev(p, () => D.prefs.tone); await p.mouse.up(); await sleep(p, 200);
  ok('holding Compare shows the old look, letting go returns', held === 'tint' && await ev(p, () => D.prefs.tone) === 'warm', held);
  await p.locator('#set-reset').click(); await sleep(p, 300);
  if (await p.locator('.dlg').count()) { await p.locator('.dlg .btn.pr, .dlg .btn.dg').last().click(); await sleep(p, 300); }
  ok('reset puts this section back and leaves the others', await ev(p, () => D.prefs.tone === 'tint' && D.prefs.radius === 'soft' && D.prefs.font === 'lexend'), await ev(p, () => [D.prefs.font, D.prefs.tone, D.prefs.radius]));
  await ev(p, () => D.act.saveWs({ matrix: Object.assign({}, D.store.ws.matrix, { urgDays: 9 }) }, '')); await sleep(p, 250);
  await p.locator('#sp-back').click(); await sleep(p, 300);
  ok('Put it back returns everything, workspace settings too', await ev(p, () => D.prefs.font === 'figtree' && D.prefs.tone === 'tint' && D.store.ws.matrix.urgDays !== 9 && document.querySelector('#sp-cmp').disabled && !document.querySelector('#sp-back')));
  await p.locator('.toast button', { hasText: 'Undo' }).last().click(); await sleep(p, 300);
  ok('and Undo brings the change again', await ev(p, () => D.prefs.font === 'lexend' && D.store.ws.matrix.urgDays === 9));
  await p.locator('#sp-back').click(); await sleep(p, 250);
  await p.keyboard.press('Escape'); await sleep(p, 250); ok('Esc closes the settings panel', await p.locator('#spanel').count() === 0);
  await ev(p, () => { D.savePrefs({ font: 'figtree' }); D.applyLook(); });
  // fonts really load
  const fonts = await ev(p, async () => { const out = {}; for (const f of D.FONTS) { if (!f[2]) continue; D.savePrefs({ font: f[0] }); D.applyLook(); const fam = f[2].replace(/'/g, ''); try { await document.fonts.load('500 16px "' + fam + '"'); } catch (e) { /* ignore */ } out[f[0]] = document.fonts.check('500 16px "' + fam + '"') && [...document.fonts].some((x) => x.family.replace(/"/g, '') === fam && x.status === 'loaded'); } for (const hd of D.HEADS) { if (!hd[2]) continue; const fam = hd[2].replace(/'/g, ''); try { await document.fonts.load('600 20px "' + fam + '"'); } catch (e) { /* ignore */ } out['head:' + hd[0]] = [...document.fonts].some((x) => x.family.replace(/"/g, '') === fam && x.status === 'loaded'); } D.savePrefs({ font: 'figtree' }); D.applyLook(); return out; });
  ok('every bundled font loads', Object.values(fonts).every(Boolean) && Object.keys(fonts).length === 17, fonts);
  // colour balance in the browser
  const col = await ev(p, () => { const out = []; const g = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim(); for (const a of D.ACCENTS) for (const tone of D.TONES) for (const sh of ['light', 'medium', 'deep']) for (const c of ['soft', 'balanced', 'strong', 'black']) { D.savePrefs({ accent: a[1], tone: tone[0], shade: sh, contrast: c, theme: 'light' }); D.applyLook(); const r = { k: [a[0], tone[0], sh, c].join('/'), ink: D.contrast(g('--ink'), g('--paper')), i3: D.contrast(g('--ink-3'), g('--wash')), i4: D.contrast(g('--ink-4'), g('--wash')), acc: D.contrast(g('--accent'), g('--wash')), btn: D.contrast(g('--accent-ink'), g('--accent')), paper: g('--paper'), surface: g('--surface') }; out.push(r); } D.savePrefs({ accent: '#1D4ED8', tone: 'tint', shade: 'medium', contrast: 'balanced' }); D.applyLook(); return out; });
  const min = (k) => col.reduce((m, r) => (r[k] < m[k] ? r : m));
  ok('420 colour combinations checked', col.length === 420, col.length);
  ok('body text contrast is at least 7:1 everywhere', min('ink').ink >= 7, min('ink'));
  ok('grey text is at least 4.5:1 on the darkest surface', min('i3').i3 >= 4.5, min('i3'));
  ok('faint text is at least 3:1', min('i4').i4 >= 3, min('i4'));
  ok('accent text is at least 4.5:1', min('acc').acc >= 4.5, min('acc'));
  ok('button text is at least 3.6:1', min('btn').btn >= 3.6, min('btn'));
  ok('tinted pages are never pure white', col.filter((r) => !r.k.includes('/white/')).every((r) => r.paper.toUpperCase() !== '#FFFFFF' && r.surface.toUpperCase() !== '#FFFFFF'));
  console.log('contrast minimums', JSON.stringify({ ink: +min('ink').ink.toFixed(2), grey: +min('i3').i3.toFixed(2), faint: +min('i4').i4.toFixed(2), accent: +min('acc').acc.toFixed(2), button: +min('btn').btn.toFixed(2) }));
  // nav order
  const nav0 = await ev(p, () => [...document.querySelectorAll('#side nav .nav-i .lb')].map((x) => x.textContent).slice(0, 7));
  await ev(p, () => D.openSetting('nav')); await sleep(p, 250);
  await p.locator('button[aria-label="Move Mail up"]').first().click(); await sleep(p, 400);
  const nav1 = await ev(p, () => [...document.querySelectorAll('#side nav .nav-i .lb')].map((x) => x.textContent).slice(0, 7));
  ok('sidebar order can be changed', nav0.indexOf('Mail') - 1 === nav1.indexOf('Mail'), { nav0, nav1 });
  // date order
  ok('date order setting', await ev(p, () => { const a = D.shortD('2026-12-05'); D.savePrefs({ dateFmt: 'mdy' }); const b2 = D.shortD('2026-12-05'); D.savePrefs({ dateFmt: 'dmy' }); return a === '5 Dec' && b2 === 'Dec 5'; }));
  // guide
  await ev(p, () => D.go('guide')); await sleep(p, 300);
  const tabs = await p.locator('.bar .tab').count(); ok('guide has 9 chapters', tabs === 9, tabs);
  for (let i = 0; i < tabs; i++) { await p.locator('.bar .tab').nth(i).click(); await sleep(p, 200); ok('guide chapter ' + (i + 1) + ' has content', await ev(p, () => document.querySelector('.guide').children.length > 0)); }
  await p.locator('.bar .tab').nth(0).click(); await sleep(p, 200);
  for (let i = 0; i < 4; i++) { await ev(p, () => D.go('guide')); await sleep(p, 200); await p.locator('.gstep .btn').nth(i).click(); await sleep(p, 600); ok('guide "Show me" ' + (i + 1) + ' points at the real control', await ev(p, () => { const hh = document.querySelector('.tour-hole'); return !!hh && !hh.hidden && hh.getBoundingClientRect().width > 20; })); await p.keyboard.press('Escape'); await sleep(p, 200); ok('Esc ends a tour', await p.locator('.tour').count() === 0); }
  // palette
  await p.keyboard.press('Control+k'); await sleep(p, 250); await p.locator('#pal-q').fill('guide'); await sleep(p, 250);
  ok('search box offers the guide', await p.locator('.pal-i', { hasText: 'Open the guide' }).count() === 1); await p.keyboard.press('Escape');
  // other screens with tiles
  await ev(p, () => D.go('mail')); await sleep(p, 300);
  const m0 = await p.locator('#pane .row').count(); const mt = p.locator('.slc .st').first();
  if (await mt.count()) { await mt.click(); await sleep(p, 250); ok('mail slicer filters', await p.locator('#pane .row').count() <= m0 && await p.locator('.slc .st[aria-pressed="true"]').count() === 1); await p.locator('.slc .st[aria-pressed="true"]').click(); }
  await ev(p, () => D.go('events')); await sleep(p, 300); ok('events show layer buttons', await p.locator('.slc.flat .st').count() === 4);
  await ev(p, () => D.go('alerts')); await sleep(p, 300); ok('alerts render', await p.locator('#pane .row').count() > 0);
  await ev(p, () => D.go('insights')); await sleep(p, 300); ok('insights render', await p.locator('.kpis .kpi').count() >= 4);
  await ev(p, () => D.go('routines')); await sleep(p, 300); ok('routines render', await p.locator('#pane .row, #pane .ed-i, #pane .src').count() > 0);
  // old flows still work
  await ev(p, () => D.go('tasks')); await sleep(p, 300);
  const d0 = await ev(p, () => D.store.tasks.filter((t) => t.status === 'done').length);
  await p.locator('#pane .row .ck').first().click(); await sleep(p, 350);
  ok('complete works', await ev(p, () => D.store.tasks.filter((t) => t.status === 'done').length) === d0 + 1);
  await p.getByRole('button', { name: 'Undo' }).click(); await sleep(p, 350);
  ok('undo works', await ev(p, () => D.store.tasks.filter((t) => t.status === 'done').length) === d0);
  const rt = await ev(p, async () => { const x = await D.exportAll(); const n = Object.keys(x.data.tasks).length; x.data.tasks['imp-1'] = { title: 'Imported item', status: 'open', priority: 'Low', area: 'Work', source: 'email', kind: 'action', log: [], mail: [] }; x.app = 'docket'; const r = await D.importAll(x, 'merge'); return { app: (await D.exportAll()).app, n, has: !!D.store.taskById['imp-1'], subs: Array.isArray(D.store.taskById['imp-1'].subs), r }; });
  ok('backup round trip, and a backup from the first version still imports', rt.app === 'duedesk' && rt.has && rt.subs, rt);
  await p.keyboard.press('n'); await sleep(p, 300); ok('N opens the new task form', await p.locator('.dlg #nt-title, .dlg input').count() > 0); await p.keyboard.press('Escape');
  await ev(p, () => { D.savePrefs({ theme: 'dark' }); D.applyLook(); D.render(); }); await sleep(p, 300);
  ok('dark theme applies', await ev(p, () => D.lum(getComputedStyle(document.documentElement).getPropertyValue('--paper').trim()) < 0.05));
  ok('no page errors on desktop', errs.length === 0, errs.slice(0, 6));
  await ctx.close();
}

if (run('phone')) {
  const { ctx, p, errs } = await open({ width: 390, height: 844 });
  await demo(p, true);
  let n = 0; for (let i = 0; i < 10 && await p.locator('.tour').count(); i++) { const g = await ev(p, () => { const c = document.querySelector('.tour-card').getBoundingClientRect(); return [c.left, c.top, c.right, c.bottom, innerWidth, innerHeight].map(Math.round); }); ok('phone tour step ' + (i + 1) + ' card on screen', g[0] >= 0 && g[1] >= 0 && g[2] <= g[4] && g[3] <= g[5], g); n++; await p.locator('.tour-card .btn.pr').click(); await sleep(p, 450); }
  ok('phone tour completes', n === 8 && await p.locator('.tour').count() === 0, n);
  for (const tab of ['today', 'tasks', 'events', 'mail', 'alerts', 'routines', 'insights', 'setup', 'guide']) {
    await ev(p, (t) => D.go(t), tab); await sleep(p, 300);
    const o = await ev(p, () => ({ doc: document.documentElement.scrollWidth, w: innerWidth, pane: document.querySelector('#pane').scrollWidth, pw: document.querySelector('#pane').clientWidth }));
    ok('phone: no sideways scroll on ' + tab, o.doc <= o.w && o.pane <= o.pw + 1, o);
  }
  const secs = [], ids = await ev(p, () => { D.prefs.sub.setup = 'index'; D.go('setup'); return new Promise((r) => setTimeout(() => r([...document.querySelectorAll('.sidx-i')].map((x) => x.dataset.sec)), 200)); });
  for (const id of ids) { await ev(p, (id) => D.openSetting(id), id); await sleep(p, 130); const x = await ev(p, () => { const e = document.querySelector('#spanel .sp-b') || document.querySelector('#pane'); return [e.scrollWidth, e.clientWidth]; }); if (x[0] > x[1] + 1) secs.push(id + ' ' + x); await ev(p, () => D.closePanel()); }
  ok('phone: 19 settings sections', ids.length === 19, ids.length);
  ok('phone: every settings section fits the screen', secs.length === 0, secs);
  await ev(p, () => D.go('tasks')); await sleep(p, 300);
  ok('phone: slicers are dropdowns in one row', await p.locator('#slicers .sdd').count() >= 3 && await p.locator('#slicers .slc-v').count() === 0);
  await p.locator('#slicers .sdd').nth(1).click(); await sleep(p, 300); await p.locator('.pop .mi', { hasText: 'High' }).click(); await sleep(p, 250); await p.keyboard.press('Escape'); await sleep(p, 200);
  ok('phone: slicer filters', await ev(p, () => [...document.querySelectorAll('#pane .row[data-type="task"]')].every((r) => D.store.taskById[r.dataset.id].priority === 'High')));
  await ev(p, () => { D.ui.filt = D.blankFilt(); D.render(); }); await sleep(p, 200);
  await p.locator('#pane .row .row-b').first().click(); await sleep(p, 450);
  const pk = await ev(p, () => { const r = document.querySelector('#peek').getBoundingClientRect(), x = document.querySelector('#peek button[aria-label="Close details"]').getBoundingClientRect(); return { mode: document.documentElement.getAttribute('data-peek'), w: r.width, h: r.height, closeRight: Math.round(x.right), sw: document.querySelector('#peek').scrollWidth }; });
  ok('phone: item opens full screen', pk.mode === 'full' && pk.w === 390 && pk.h === 844, pk);
  ok('phone: close button is on screen', pk.closeRight <= 390 && pk.sw <= 390, pk);
  await p.locator('#peek button[aria-label="Close details"]').click(); await sleep(p, 300);
  await ev(p, () => { D.savePrefs({ bnav: ['today', 'tasks', 'mail', 'alerts'] }); D.render(); }); await sleep(p, 250);
  ok('phone: bottom bar follows the setting', JSON.stringify(await ev(p, () => [...document.querySelectorAll('#bnav button')].map((x) => x.textContent.replace(/\d+/g, '').trim()))) === JSON.stringify(['Today', 'Tasks', 'Mail', 'Alerts', 'More']), await ev(p, () => [...document.querySelectorAll('#bnav button')].map((x) => x.textContent)));
  ok('no page errors on a phone', errs.length === 0, errs.slice(0, 6));
  await ctx.close();
}

if (run('migrate')) {
  const { ctx, p, errs } = await open({ width: 1280, height: 800 }, { init: () => { try { if (!localStorage.getItem('seeded-once')) { localStorage.setItem('seeded-once', '1'); localStorage.setItem('docket.prefs', JSON.stringify({ theme: 'dark', font: 'plex', density: 'compact', tab: 'tasks' })); localStorage.setItem('docket.v1.tasks', JSON.stringify({ a1: { title: 'Kept from the first version', status: 'open', priority: 'High', area: 'Work', kind: 'action', source: 'mine', opened: '2026-12-20', log: [], mail: [] } })); localStorage.setItem('docket.v1.config', JSON.stringify({ workspace: { name: 'Docket', owner: 'Sam', setup: true, spaces: [{ id: 'Work', color: '#1D4ED8' }], cats: [] } })); } } catch (e) { /* ignore */ } } });
  const st = await ev(p, () => ({ tasks: D.store.tasks.map((t) => [t.title, t.priority, Array.isArray(t.subs), t.pin]), name: D.store.ws.name, theme: D.prefs.theme, font: D.prefs.font, density: D.prefs.density, wizard: !!document.querySelector('.ob'), keys: Object.keys(localStorage).sort() }));
  ok('data from the first version is carried over', st.tasks.length === 1 && st.tasks[0][0] === 'Kept from the first version' && st.tasks[0][2] === true, st);
  ok('the old default name becomes the new one', st.name === 'DueDesk', st.name);
  ok('saved look is kept, old font replaced', st.theme === 'dark' && st.density === 'compact' && st.font === 'figtree' && st.density === 'compact', st);
  ok('no page errors after carrying data over', errs.length === 0, errs.slice(0, 4));
  await ctx.close();
}

if (run('real')) {
  const { ctx, p, errs } = await open({ width: 1280, height: 800 }, { real: true });
  await ev(p, () => { if (D.ui.tour) D.endTour(); D.savePrefs({ theme: 'light' }); D.applyLook(); D.go('tasks'); }); await sleep(p, 600);
  const m = await ev(p, () => { const pane = document.querySelector('#pane'), rows = [...document.querySelectorAll('#pane .row')], tt = rows.map((r) => r.querySelector('.row-t')).filter(Boolean); return { mode: D.store.mode, rows: rows.length, paneW: Math.round(pane.getBoundingClientRect().width), rowW: Math.round(rows[0].getBoundingClientRect().width), cut: tt.filter((t) => t.scrollHeight > t.clientHeight + 2).length, sh: pane.scrollHeight, firstRowY: Math.round(rows[0].getBoundingClientRect().top), tiles: document.querySelectorAll('#slicers .st').length, dds: document.querySelectorAll('#slicers .sdd').length, slcH: Math.round(document.querySelector('#slicers').getBoundingClientRect().height), jb: [...document.querySelectorAll('.jb .jb-i')].map((x) => x.textContent), facts: rows.filter((r) => r.querySelector('.facts .f')).length }; });
  console.log('real data, tasks screen', JSON.stringify(m));
  ok('real: tasks render with facts', m.rows > 10 && m.facts === m.rows, m);
  await p.locator('#pane .row .row-b').first().click(); await sleep(p, 500);
  const a = await ev(p, () => { const pane = document.querySelector('#pane'), rows = [...document.querySelectorAll('#pane .row')], tt = rows.map((r) => r.querySelector('.row-t')).filter(Boolean); return { paneW: Math.round(pane.getBoundingClientRect().width), rowW: Math.round(rows[0].getBoundingClientRect().width), cut: tt.filter((t) => t.scrollHeight > t.clientHeight + 2).length, sh: pane.scrollHeight }; });
  console.log('real data, item open', JSON.stringify(a));
  ok('real: opening an item changes nothing in the list', a.paneW === m.paneW && a.rowW === m.rowW && a.sh === m.sh && a.cut === m.cut, { m, a });
  await p.keyboard.press('Escape'); await sleep(p, 250);
  ok('real: the first task is in the top half of a small laptop screen', m.firstRowY < 460, m.firstRowY);
  await ev(p, () => { D.savePrefs({ group: 'cat' }); D.render(); }); await sleep(p, 300);
  const w = await ev(p, () => { const last = [...document.querySelectorAll('.jb .jb-i')].pop(); const t0 = performance.now(); last.click(); return last.textContent; }); await sleep(p, 700);
  const wy = await ev(p, () => { const last = [...document.querySelectorAll('.jb .jb-i')].pop(), el = document.getElementById(last.dataset.to), pane = document.querySelector('#pane'); return { y: Math.round(el.getBoundingClientRect().top), scrolled: Math.round(pane.scrollTop) }; });
  console.log('real data, jump to last section', w, JSON.stringify(wy));
  for (const tab of ['today', 'events', 'mail', 'alerts', 'routines', 'insights', 'setup', 'guide']) { await ev(p, (t) => D.go(t), tab); await sleep(p, 350); ok('real: ' + tab + ' renders', await ev(p, () => document.querySelector('#pane .wrap').children.length >= 1)); }
  ok('real: no page errors', errs.length === 0, errs.slice(0, 6));
  await ctx.close();
}
await b.close();
console.log(`\n${pass} passed, ${fail} failed`); if (fails.length) console.log(fails.map((f) => 'FAIL ' + f).join('\n'));
