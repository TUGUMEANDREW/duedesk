// Runs the app exactly as a recipient would: from the unzipped package, in a folder whose name has a space. Ends with an error when a value is wrong or the page reports one.
import { chromium } from '/opt/node22/lib/node_modules/playwright/index.mjs';
import fs from 'node:fs';
const V = /^V=(\S+)$/m.exec(fs.readFileSync(new URL('../release.sh', import.meta.url), 'utf8'))[1], base = process.env.PKG_DIR || '/tmp/unz test/DueDesk-' + V + '/files';
const b = await chromium.launch({ channel: 'chrome', args: ['--no-sandbox'] });
const ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, acceptDownloads: true });
const p = await ctx.newPage();
const errs = [];
let bad = 0;
// prints what it found; "right" says whether that is as it should be
const out = (k, v, right) => { const ok = right(v); if (!ok) bad++; console.log((ok ? '' : 'FAIL ') + k, typeof v === 'string' ? v : JSON.stringify(v)); };
p.on('console', m => m.type() === 'error' && errs.push(m.text().slice(0, 200)));
p.on('pageerror', e => errs.push('uncaught: ' + String(e).slice(0, 300)));
await p.goto('file://' + encodeURI(base + '/app/index.html'));
await p.waitForTimeout(1200);
out('first open', await p.evaluate(async () => { await document.fonts.ready; return { app: D.APP, mode: D.store.mode, fontsLoaded: [...document.fonts].filter(f => f.status === 'loaded').length, wizard: !!document.querySelector('.ob'), tasks: D.store.tasks.length, title: document.title }; }), (v) => v.app === 'DueDesk' && v.mode === 'local' && v.fontsLoaded > 0 && v.wizard && !v.tasks && v.title === 'DueDesk');
// wizard: name, spaces, categories, look, clean page, with the tour left on
await p.locator('.ob input').first().fill('Home desk');
await p.locator('.ob input').nth(1).fill('Alex');
for (let i = 0; i < 5; i++) { await p.getByRole('button', { name: 'Continue' }).click(); await p.waitForTimeout(250); }
await p.getByRole('button', { name: /Start with a clean page/ }).click(); await p.waitForTimeout(250);
await p.getByRole('button', { name: 'Open DueDesk' }).click();
await p.waitForTimeout(1800);
out('after wizard', await p.evaluate(() => ({ wizard: !!document.querySelector('.ob'), tour: !!document.querySelector('.tour-card'), tasks: D.store.tasks.length, mail: D.store.mailRows.length, alerts: D.store.alerts.length, events: D.store.events.length, name: D.store.ws.name })), (v) => !v.wizard && v.tour && !v.tasks && !v.mail && !v.alerts && !v.events && v.name === 'Home desk');
// walk the tour to its end
let steps = 0;
while (await p.locator('.tour-card .pr').count() && steps < 12) { await p.locator('.tour-card .pr').click(); await p.waitForTimeout(450); steps++; }
out('tour', { steps, closed: !(await p.locator('.tour-card').count()), startCard: await p.evaluate(() => !!document.querySelector('.startc')) }, (v) => v.steps > 2 && v.closed);
// quick add from the Tasks screen
await p.keyboard.press('g'); await p.keyboard.press('k'); await p.waitForTimeout(400);
const qa = p.locator('input[placeholder^="Add a task"]').first();
await qa.fill('Call the landlord tomorrow !high @personal'); await qa.press('Enter'); await p.waitForTimeout(500);
out('quick add', await p.evaluate(() => D.store.tasks.map(t => ({ title: t.title, due: t.due, pr: t.priority, area: t.area }))), (v) => v.length === 1 && v[0].title === 'Call the landlord' && /^\d{4}-\d\d-\d\d$/.test(v[0].due) && v[0].pr === 'High' && v[0].area === 'Personal');
out('slicers', await p.evaluate(() => ({ bar: !!document.querySelector('#slicers'), tiles: document.querySelectorAll('#slicers .st').length, facts: (document.querySelector('#pane .row') || {}).innerText })), (v) => v.bar && v.tiles > 3 && /Call the landlord/.test(v.facts) && /Tomorrow/.test(v.facts));
// open the task: a window over the page, list width unchanged
const w0 = await p.evaluate(() => document.querySelector('#pane .row').getBoundingClientRect().width);
await p.locator('#pane .row .row-t').first().click(); await p.waitForTimeout(500);
out('open item', await p.evaluate((w0) => ({ mode: D.prefs.open, listWidthBefore: Math.round(w0), listWidthNow: Math.round(document.querySelector('#pane .row').getBoundingClientRect().width), title: (document.querySelector('.dtl h2, .dtl .ttl, [role=dialog] h2') || {}).innerText }), w0), (v) => v.listWidthBefore > 300 && v.listWidthNow === v.listWidthBefore);
await p.keyboard.press('Escape'); await p.waitForTimeout(300);
// import the example update file through the real picker
await p.evaluate(() => { D.prefs.sub.setup = 'data'; D.go('setup'); }); await p.waitForTimeout(500);
const [chooser] = await Promise.all([p.waitForEvent('filechooser'), p.getByRole('button', { name: 'Choose a file' }).click()]);
await chooser.setFiles(base + '/../Set up with Claude/example-update.json'); await p.waitForTimeout(600);
await p.locator('#imp-go').click(); await p.waitForTimeout(800);
out('after import', await p.evaluate(() => ({ tasks: D.store.tasks.length, mail: D.store.mailRows.length, review: !!D.store.review, who: D.store.tasks.map(t => t.who).filter(Boolean) })), (v) => v.tasks === 3 && v.mail === 1 && v.review && v.who.length === 2);
// backup download
const [dl] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: 'Save a backup' }).click()]);
const j = JSON.parse(fs.readFileSync(await dl.path(), 'utf8'));
out('backup', dl.suggestedFilename() + ' keys ' + Object.keys(j).slice(0, 12).join(','), (v) => /^duedesk-backup-\d{4}-\d\d-\d\d\.json /.test(v) && j.app === 'duedesk' && j.kind === 'backup' && JSON.stringify(j.data).includes('Call the landlord'));
// guide and settings open
await p.keyboard.press('g'); await p.keyboard.press('h'); await p.waitForTimeout(400);
out('guide', await p.evaluate(() => ({ tab: D.ui.tab, chapters: document.querySelectorAll('#pane [role=tab]').length, h1: (document.querySelector('#pane h1') || {}).innerText })), (v) => v.tab === 'guide' && v.chapters > 3 && v.h1 === 'Guide');
await p.evaluate(() => D.openSetting('index')); await p.waitForTimeout(400);
out('settings', await p.evaluate(() => ({ sections: document.querySelectorAll('.sidx-i[data-sec]').length })), (v) => v.sections > 9);
await p.keyboard.press('g'); await p.keyboard.press('t'); await p.waitForTimeout(300); await p.keyboard.press(','); await p.waitForTimeout(400);
out('settings beside the app', await p.evaluate(() => ({ panel: !!document.querySelector('#spanel'), section: document.querySelector('#sp-pick').value, version: D.VERSION, greeting: (document.querySelector('#hello') || {}).textContent, attachments: D.store.mailRows.reduce((n, m) => n + (m.att || []).length, 0), events: D.store.events.length })), (v) => v.panel && !!v.section && v.version === V && /Alex/.test(v.greeting) && v.attachments === 1 && v.events === 1);
await p.keyboard.press('Escape'); await p.waitForTimeout(200);
// reload: data and look must still be there
await p.reload(); await p.waitForTimeout(900);
out('after reload', await p.evaluate(() => ({ wizard: !!document.querySelector('.ob'), tasks: D.store.tasks.length, name: D.store.ws.name, font: D.prefs.font })), (v) => !v.wizard && v.tasks === 3 && v.name === 'Home desk' && !!v.font);
await p.screenshot({ path: (process.env.SHOTS || '/tmp') + '/pkg-run.png' });
await b.close();
out('errors', errs, (v) => !v.length);
console.log(bad ? bad + ' wrong' : 'the package works'); process.exit(bad ? 1 : 0);
