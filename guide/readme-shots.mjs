// Screenshots for the DueDesk guide, from the sample data. node guide/readme-shots.mjs (serve or point APP_URL at app/index.html)
// Also writes shots/marks.json: where named parts sit on each picture (as fractions), so the numbered markers in the PDF land on them.
import { chromium } from '/opt/node22/lib/node_modules/playwright/index.mjs';
import fs from 'node:fs';
import { mock } from '../tests/claude-mock.mjs';
const ROOT = new URL('..', import.meta.url).pathname;
const OUT = ROOT + 'guide/shots/';
const APP = process.env.APP_URL || 'file://' + ROOT + 'app/index.html';
const UPDATE = process.env.UPDATE_FILE || ROOT + 'claude-setup/example-update.json';
fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', args: ['--no-sandbox'] });
const errs = [], marks = {};
async function open(vp, opts = {}) {
  const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 2, colorScheme: opts.dark ? 'dark' : 'light', hasTouch: !!opts.phone, isMobile: !!opts.phone, timezoneId: 'Europe/London', locale: 'en-GB' });
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error') errs.push('console: ' + m.text().slice(0, 200)); });
  page.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
  await page.goto(APP);
  await page.waitForTimeout(900);
  const shot = async (name, o = {}) => {
    if (!opts.phone) await page.mouse.move(3, 420);
    await page.waitForTimeout(o.wait || 400);
    await page.screenshot({ path: OUT + name + '.png' });
    if (o.marks) {
      marks[name] = await page.evaluate((sel) => {
        const out = {};
        for (const k of Object.keys(sel)) {
          const [q, ax, ay, dx, dy] = Array.isArray(sel[k]) ? sel[k] : [sel[k], 0.5, 0.5];
          const el = document.querySelector(q); if (!el) { out[k] = null; continue; }
          let r = el.getBoundingClientRect(), x;
          if (ax === 'end') { const g = document.createRange(); g.selectNodeContents(el); x = g.getBoundingClientRect().right; } else x = r.left + r.width * ax;
          out[k] = [(x + (dx || 0)) / innerWidth, (r.top + r.height * ay + (dy || 0)) / innerHeight];
        }
        return out;
      }, o.marks);
    }
  };
  const go = async (tab) => { await page.evaluate((t) => window.D.go(t), tab); await page.waitForTimeout(350); };
  const js = async (code) => { await page.evaluate(code); await page.waitForTimeout(300); };
  return { ctx, page, shot, go, js };
}
async function wizard({ page, shot }, snap, tour) {
  await page.locator('.ob input').first().fill('DueDesk');
  await page.locator('.ob input').nth(1).fill('Alex');
  const next = () => page.getByRole('button', { name: 'Continue' }).click();
  for (let i = 1; i <= 5; i++) { if (i === 3) { await page.locator('#ob-acc-work').fill('alex@company.example'); await page.locator('#ob-prov-work').selectOption('imap'); await page.locator('#ob-acc-personal').fill('alex.home@gmail.com'); } if (snap) await shot('wizard-' + i); await next(); await page.waitForTimeout(150); }
  await page.getByRole('button', { name: /Explore with sample data/ }).click(); if (snap) await shot('wizard-6');
  if (!tour) await page.locator('.ob .ckl input').uncheck().catch(() => {});
  await page.getByRole('button', { name: 'Open DueDesk' }).click();
  await page.waitForTimeout(tour ? 1800 : 1200);
}
const quiet = (a) => a.js(() => { D.endTour && D.endTour(); const t = document.querySelector('#toasts'); if (t) t.textContent = ''; });

// ---------- desktop, light ----------
{
  const a = await open({ width: 1280, height: 800 });
  const { page, shot, go, js } = a;
  await wizard(a, true, true);
  await page.waitForTimeout(3800);
  await shot('tour', { wait: 300 });
  await page.locator('.tour-card .pr').click(); await page.waitForTimeout(500); await page.locator('.tour-card .pr').click();
  await shot('tour-3', { wait: 700 });
  await quiet(a);
  await js(() => { D.savePrefs({ guideHide: true }); D.render(); });
  await go('today');
  await shot('today', { marks: { nav: ['#side nav', 0.68, 0.5], hello: ['#pane', 0, 0, 13, 82], space: ['#schip', 1, 0.5, 12, 0], cats: ['.tcats button:last-child', 1, 0.5, 14, 0], review: ['.brief', 0.0, 0.5, -11, 0], list: ['#pane .row', 0, 0.5, -11, 0], score: ['.scr h3', 0.42, 0.5], week: ['[data-blk="week"]', 0.36, 0, 0, 8], gear: ['#btn-custom', 0.5, 0, 0, -8], foot: ['#side .side-f, #side .sync', 0.75, 0.5] } });
  console.log('demo', JSON.stringify(await page.evaluate(() => ({ tasks: D.store.tasks.length, mode: D.store.mode, needs: D.counts().needs, score: D.score('All').value }))));
  await page.setViewportSize({ width: 1720, height: 1000 }); await shot('today-wide', { wait: 700 }); await page.setViewportSize({ width: 1280, height: 800 }); await page.waitForTimeout(400);
  // clear the backlog
  await js(() => D.backlog()); await shot('backlog'); await page.keyboard.press('Escape');
  await go('tasks');
  await shot('tasks', { marks: { tabs: ['.tabs [data-tab="done"]', 1, 0.5, 16, 0], tools: ['.tools', 0.0, 0.5, 2, 0], due: ['#slicers [data-f="due"] .st:last-child', 1, 0.5, 14, 0], cat: ['#slicers [data-f="cat"] .st:last-child', 1, 0.5, 14, 0], dd: ['#slicers .slc-g.dd', 0, 0.5, -9, 0], qa: ['#qa', 0.72, 0.5], facts: ['#pane .row .row-m.facts', 'end', 0.5, 22, 0], clear: ['#sec-g-overdue .bh .lk', 0, 0.5, -14, 0] } });
  await page.locator('#qa').fill('Call the landlord tomorrow !high @personal'); await shot('quickadd');
  await page.locator('#qa').fill('');
  // slicers: two buttons pressed, then a dropdown open
  await page.locator('#slicers .st', { hasText: 'This week' }).first().click();
  await page.locator('#slicers .st', { hasText: 'High' }).first().click();
  await shot('sliced');
  await page.locator('#slicers .sdd button, #slicers .slc-g.dd button').first().click().catch(() => {});
  await shot('slicer-dd');
  await page.keyboard.press('Escape');
  await js(() => { D.ui.filt = D.blankFilt(); D.render(); });
  await js(() => { D.prefs.slc.pos = 'side'; D.savePrefs({ slc: D.prefs.slc }); D.render(); });
  await shot('slicer-side');
  await js(() => { D.prefs.slc.pos = 'auto'; D.savePrefs({ slc: D.prefs.slc }); D.render(); });
  // open an item four ways
  const openIt = async () => { await js(() => { const t = D.store.tasks.find((x) => x.status === 'open' && x.subs && x.subs.length && x.priority === 'High'); D.open('task', t.id); }); };
  await openIt();
  await shot('open-center', { marks: { acts: ['#peek .pk-h .sp', 0.08, 0.5, 0, 18], step: ['#peek .pk-nav', 0, 0.5, -18, 0], title: ['#peek .pk-kind', 0.5, 0.5], next: ['#peek .pk-next h4', 0.3, 0.5], subs: ['#peek .subs', 0.62, 0.4], props: ['#peek .pk-side', 0, 0.1], close: ['#peek button[aria-label="Close details"]', 0.5, 1, 0, 16] } });
  for (const m of ['sheet', 'inline', 'dock']) { await page.evaluate((mm) => { D.savePrefs({ open: mm }); D.render(); }, m); await shot('open-' + m); }
  await page.evaluate(() => { D.savePrefs({ open: 'center' }); D.closePeek(); });
  // layouts
  for (const l of ['table', 'board', 'matrix']) { await page.evaluate((x) => { D.savePrefs({ layout: x }); D.render(); }, l); await shot(l); }
  await page.evaluate(() => { D.savePrefs({ layout: 'list' }); D.render(); });
  // several at once
  await page.evaluate(() => { const o = D.store.tasks.filter((x) => x.status === 'open').slice(0, 3); D.ui.multi = new Set(o.map((x) => x.id)); D.render(); });
  await shot('bulk'); await page.keyboard.press('Escape');
  await page.evaluate(() => { D.ui.multi = null; D.render(); });
  await go('mail'); await shot('mail');
  await js(() => { const m = D.store.mailRows.find((x) => (x.att || []).some((a) => (a.events || []).length && (a.people || []).length)); D.open('mail', m.id); }); await shot('mail-open'); await js(() => D.closePeek());
  await go('events'); await page.getByRole('button', { name: 'Month', exact: true }).click(); await shot('events');
  await page.getByRole('button', { name: 'Agenda', exact: true }).click();
  await go('alerts'); await shot('alerts');
  await go('routines'); await shot('routines');
  await js(() => { D.prefs.sub.routines = 'suggested'; D.go('routines'); }); await shot('routines-sug'); await js(() => { D.prefs.sub.routines = 'routines'; D.go('routines'); });
  await js(() => D.routineDialog()); await page.locator('.dlg input').first().fill('Committee meeting'); { const w = page.locator('.dlg input').nth(1); await w.fill('every second saturday of the month'); await page.waitForTimeout(500); } await shot('routine-new'); await page.keyboard.press('Escape'); await page.keyboard.press('Escape'); await js(() => D.closeDlg());
  await go('insights'); await shot('insights');
  await js(() => { D.ui.ins.cat = ['Payments']; D.render(); }); await shot('insights-cut', { wait: 600 }); await js(() => { D.ui.ins.cat = []; D.render(); });
  await page.keyboard.press('Control+k'); await page.locator('#pal-q').fill('rent'); await shot('palette'); await page.keyboard.press('Escape');
  await js(() => { D.go('today'); D.openPanel('look'); D.savePrefs({ radius: 'round' }); D.renderNow(); }); await shot('panel', { wait: 700, marks: { pick: ['#sp-pick', 0.5, 0.5], screen: ['#spanel .sp-h2 .seg', 0, 0.5, -9, 0], cmp: ['#sp-cmp', 0, 0.5, -9, 0], live: ['#pane', 0, 0, 13, 82] } }); await js(() => { D.savePrefs({ radius: 'soft' }); D.applyLook(); D.renderNow(); });
  for (const [sec, theme] of [['type', 0], ['score', 0], ['matrix', 0], ['today', 0], ['slicers', 0]]) { void theme; await page.evaluate((s) => D.openPanel(s), sec); await shot('set-' + sec, { wait: 500 }); }
  await js(() => D.closePanel());
  for (const sec of ['index', 'workspace', 'cats', 'spaces', 'nav', 'data', 'install']) { await page.evaluate((s) => { D.prefs.sub.setup = s; D.go('setup'); document.querySelector('#pane').scrollTop = 0; }, sec); await shot('set-' + sec); }
  // how tasks get in, then the accounts further down the same screen
  await page.evaluate(() => { D.prefs.sub.setup = 'sources'; D.go('setup'); document.querySelector('#pane').scrollTop = 0; }); await shot('ways');
  await page.evaluate(() => { const p = document.querySelector('#pane'), a = document.querySelector('.acct'); p.scrollTop += a.getBoundingClientRect().top - 190; }); await shot('set-accounts');
  await page.locator('#acc-add').click(); await shot('acc-kinds');
  await page.locator('#acc-k-personal').click(); await page.locator('#acc-addr').fill('alex.second@gmail.com'); await page.locator('#acc-addr').blur(); await page.waitForTimeout(250); await shot('acc-form');
  await page.locator('#acc-save').click(); await page.waitForTimeout(400); await shot('acc-how'); await page.keyboard.press('Escape');
  for (const ch of ['start', 'today', 'cal', 'yours']) { await page.evaluate((s) => { window.D.prefs.sub.guide = s; }, ch); await go('guide'); await shot('guide-' + ch); }
  // import the example update file through the real file picker
  await page.evaluate(() => { window.D.prefs.sub.setup = 'data'; }); await go('setup'); await page.evaluate(() => window.D.render()); await page.waitForTimeout(300);
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Choose a file' }).click()]);
  await chooser.setFiles(UPDATE);
  await shot('import');
  await page.locator('#imp-go').click(); await page.waitForTimeout(500);
  console.log('example import', JSON.stringify(await page.evaluate(() => ({ t1: !!D.store.taskById['example-T1'], t2: (D.store.taskById['example-T2'] || {}).kind, mail: D.store.mailRows.filter((r) => String(r.id).startsWith('example-')).length, by: D.store.review && D.store.review.by }))));
  const backup = await page.evaluate(async () => JSON.stringify(await D.exportAll()));
  await a.ctx.close();
  const n = await open({ width: 1280, height: 800 });
  for (let i = 0; i < 5; i++) await n.page.getByRole('button', { name: 'Continue' }).click();
  await n.page.locator('.ob .ckl input').uncheck(); await n.page.getByRole('button', { name: 'Open DueDesk' }).click(); await n.page.waitForTimeout(500); await quiet(n);
  await n.page.evaluate((t) => D.importText('duedesk-backup-2026-12-30.json', t), backup); await n.shot('import-backup');
  await n.ctx.close();
}
// ---------- inside Claude, with a pretend database ----------
{
  const page0 = fs.readFileSync(ROOT + 'dist/claude/duedesk-page.html', 'utf8'), docs = {};
  for (const f of ['app', 'procedure_duedesk', 'helper_duedesk']) docs['config/' + f] = JSON.parse(fs.readFileSync(ROOT + 'dist/claude/database/' + f + '.json', 'utf8')); Object.assign(docs['config/app'], { trigger_id: 'trig_guide', connectors: ['Gmail'], link: 'https://claude.ai/artifact/your-duedesk' });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2, timezoneId: 'Europe/London', locale: 'en-GB' }), page = await ctx.newPage();
  page.on('pageerror', (e) => errs.push('claude page: ' + e.message));
  await page.route('**/duedesk.html', (r) => r.fulfill({ contentType: 'text/html', body: page0 })); await page.addInitScript(mock, docs); await page.goto('http://127.0.0.1:8765/duedesk.html'); await page.waitForTimeout(900);
  const snap = async (name, wait) => { await page.mouse.move(3, 420); await page.waitForTimeout(wait || 400); await page.screenshot({ path: OUT + name + '.png' }); };
  await page.locator('.ob input').first().fill('DueDesk'); await page.locator('.ob input').nth(1).fill('Alex');
  for (let i = 1; i <= 5; i++) { if (i === 3) { await page.locator('#ob-acc-work').fill('alex@company.example'); await page.locator('#ob-prov-work').selectOption('imap'); await page.locator('#ob-acc-personal').fill('alex.home@gmail.com'); } if (i === 4) await snap('ob-when'); await page.getByRole('button', { name: 'Continue' }).click(); await page.waitForTimeout(150); }
  await snap('ob-start'); await page.locator('#ob-finish').click(); await page.waitForTimeout(1100); await page.keyboard.press('Escape');
  await page.evaluate(async () => { await D.importAll({ data: D.sample() }, 'merge'); Object.assign(__db.docs['config/app'], { schedule: 'Weekdays at 08:00' }); __db.tell('config/app'); D.savePrefs({ guideHide: true }); D.go('today'); }); await page.waitForTimeout(4200);
  await page.evaluate(() => { const t = document.querySelector('#toasts'); if (t) t.textContent = ''; }); await snap('claude-today');
  // the accounts, first with work mail still to connect, then with both collections on
  await page.evaluate(() => { D.openSetting('sources'); }); await page.waitForTimeout(500);
  await page.evaluate(() => D.accountHow(D.accounts().find((a) => a.id === 'work'))); await snap('mail-connect'); await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  await page.evaluate(async () => { const now = D.nowISO(), c = Object.assign({}, D.store.review); c.at = now; c.by = 'Claude'; c.sources = { work: { state: 'ok', read_to: now }, personal: { state: 'ok', read_to: now } }; __db.docs['meta/review'] = c; __db.tell('meta/review'); Object.assign(__db.docs['config/app'], { work_trigger_id: 'trig_guide2', work_cron: 'CRON_TZ=Europe/London 50 7 * * 1,2,3,4,5', work_schedule: 'Weekdays at 08:00' }); __db.tell('config/app'); }); await page.waitForTimeout(600);
  await page.evaluate(() => { __db.docs['meta/refresh'] = { status: 'done', scope: 'cloud', finished_at: D.nowISO() }; __db.tell('meta/refresh'); D.fired = ''; }); await page.waitForTimeout(300); const hush = () => page.evaluate(() => { document.querySelector('#toasts').textContent = ''; }); await hush();
  await page.evaluate(() => { D.openSetting('sources'); document.querySelector('#pane').scrollTop = 0; }); await page.waitForTimeout(300); await hush(); await snap('claude-collect', 500);
  // Collect now: where the button is, then a collection on its way
  const down = () => page.evaluate(() => { const p = document.querySelector('#pane'), b = document.querySelector('#collect-now'); p.scrollTop += b.getBoundingClientRect().bottom - innerHeight + 40; }), spot = (name, sel) => page.evaluate(([n, s]) => { const o = {}; for (const k of Object.keys(s)) { const [q, ax, ay, dx, dy] = s[k], r = document.querySelector(q).getBoundingClientRect(); o[k] = [(r.left + r.width * ax + (dx || 0)) / innerWidth, (r.top + r.height * ay + (dy || 0)) / innerHeight]; } return o; }, [name, sel]).then((o) => { marks[name] = o; });
  await down(); await page.waitForTimeout(200); await spot('collect-idle', { change: ['#times-change', 0, 0.5, -14, 0], now: ['#collect-now', 1, 0.5, 14, 0], settings: ['#side .side-f, #side .sync', 0.75, 0.5] }); await snap('collect-idle', 300);
  await page.evaluate(() => { const t = Date.now(), iso = (m) => new Date(t - m * 6e4).toISOString(); __db.docs['meta/refresh'] = { status: 'running', scope: 'cloud', started_at: iso(6), runs: { cloud: { status: 'running', started_at: iso(6), at: iso(0.2), pct: 42, progress: 'Personal mail read. Reading the calendar' } } }; __db.tell('meta/refresh'); __db.docs['config/app'].work_now = { at: new Date(t + 9e4).toISOString(), back: 'x' }; __db.tell('config/app'); D.go('today'); }); await page.waitForTimeout(500); await hush(); await snap('collect-run', 500);
  await ctx.close();
}
// ---------- other looks ----------
{
  const a = await open({ width: 1280, height: 800 }, { dark: true });
  await wizard(a, false, false); await quiet(a);
  await a.js(() => { D.savePrefs({ guideHide: true, theme: 'dark', dtone: 'custom', darkBg: '#1B1026', accent: '#8B5CF6' }); D.applyLook(); D.go('tasks'); D.openPanel('look'); }); await a.js(() => { const e = document.querySelector('#cf-page'); if (e) { const r = e.closest('.set-row').previousElementSibling || e; r.scrollIntoView({ block: 'start' }); } });
  await a.shot('panel-dark', { wait: 600 }); await a.js(() => D.closePanel());
  await a.js(() => { D.savePrefs({ dtone: 'black', accent: '#0F766E', side: 'paper' }); D.applyLook(); D.go('today'); }); await a.shot('look-black', { wait: 700 });
  await a.ctx.close();
}
{
  const a = await open({ width: 1280, height: 800 });
  await wizard(a, false, false); await quiet(a); await a.js(() => D.savePrefs({ guideHide: true }));
  const use = async (label, name, tab) => { await a.js(() => D.openPanel('look')); await a.page.locator('#spanel').getByText(label, { exact: true }).click(); await a.page.waitForTimeout(250); await a.js(() => D.closePanel()); await a.go(tab); await a.shot(name, { wait: 900 }); };
  const ids = await a.page.evaluate(() => D.LOOKS.map((x) => x[0])); console.log('looks', ids.join(' '));
  await use('Paper', 'look-paper', 'tasks'); await use('Savanna', 'look-savanna', 'today'); await use('Newsprint', 'look-newsprint', 'tasks');
  await a.ctx.close();
}
// ---------- phone ----------
{
  const a = await open({ width: 390, height: 780 }, { phone: true });
  const { page, shot, go } = a;
  await page.screenshot({ path: OUT + 'phone-wizard.png' });
  await wizard(a, false, false);
  await quiet(a); await page.evaluate(() => { D.savePrefs({ guideHide: true }); D.render(); }); await page.waitForTimeout(3600); await quiet(a);
  await shot('phone-today');
  await go('tasks'); await shot('phone-tasks');
  await page.locator('#pane .row .row-b').nth(1).click(); await shot('phone-peek'); await page.evaluate(() => D.closePeek());
  await go('mail'); await shot('phone-mail');
  await page.locator('#fab').click(); await shot('phone-new'); await page.keyboard.press('Escape');
  await page.locator('#mtop button').first().click(); await shot('phone-drawer');
  await a.ctx.close();
}
// ---------- the Android app, played by a pretend phone: the first screen, and the code for Google ----------
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 780 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, timezoneId: 'Europe/London', locale: 'en-GB' }), page = await ctx.newPage();
  page.on('pageerror', (e) => errs.push('phone app: ' + e.message));
  await page.addInitScript(() => { window.CairnHost = { save: () => {}, platform: () => 'android', openTab: () => true, takeLink: () => '', clip: () => '', fresh: () => true, appInfo: () => '{"code":1,"sdk":34,"allowed":true,"ready":0}', bars: () => {}, exit: () => {}, updCheck: () => setTimeout(() => D.hostUpd('rel', 200, 0), 10), takeRel: () => JSON.stringify({ tag_name: 'v' + D.VERSION, html_url: 'https://github.com/' + D.REPO + '/releases', assets: [] }), gState: () => '{"keys":true}', gTake: (id) => window.__a[id], g: (id, op) => { (window.__a = window.__a || {})[id] = op === 'start' ? '200\n{"user_code":"ABCD-EFGH","interval":5,"expires_in":1800}' : '200\n{"state":"wait"}'; setTimeout(() => D.hostG(id), 20); } }; });
  await page.goto(APP); await page.waitForTimeout(900); await page.screenshot({ path: OUT + 'sync-first.png' });
  await page.click('#ob-sync'); await page.waitForTimeout(300); await page.click('#sync-sign'); await page.waitForSelector('#sync-code'); await page.waitForTimeout(400); await page.screenshot({ path: OUT + 'sync-code.png' });
  await ctx.close();
}
fs.writeFileSync(OUT + 'marks.json', JSON.stringify(marks, null, 1));
console.log(JSON.stringify(marks));
console.log(errs.length ? 'ERRORS\n' + errs.join('\n') : 'no errors');
await browser.close();
