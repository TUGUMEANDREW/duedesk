// Runs the app exactly as a recipient would: from the unzipped package, in a folder whose name has a space.
import { chromium } from '/opt/node22/lib/node_modules/playwright/index.mjs';
import fs from 'node:fs';
const base = process.env.PKG_DIR || '/tmp/unz test/DueDesk-3.0/files';
const b = await chromium.launch({ channel: 'chrome', args: ['--no-sandbox'] });
const ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, acceptDownloads: true });
const p = await ctx.newPage();
const errs = [];
const out = (k, v) => console.log(k, typeof v === 'string' ? v : JSON.stringify(v));
p.on('console', m => m.type() === 'error' && errs.push(m.text().slice(0, 200)));
p.on('pageerror', e => errs.push('uncaught: ' + String(e).slice(0, 300)));
await p.goto('file://' + encodeURI(base + '/app/index.html'));
await p.waitForTimeout(1200);
out('first open', await p.evaluate(async () => { await document.fonts.ready; return { app: D.APP, mode: D.store.mode, fontsLoaded: [...document.fonts].filter(f => f.status === 'loaded').length, wizard: !!document.querySelector('.ob'), tasks: D.store.tasks.length, title: document.title }; }));
// wizard: name, spaces, categories, look, clean page, with the tour left on
await p.locator('.ob input').first().fill('Home desk');
await p.locator('.ob input').nth(1).fill('Alex');
for (let i = 0; i < 5; i++) { await p.getByRole('button', { name: 'Continue' }).click(); await p.waitForTimeout(250); }
await p.getByRole('button', { name: /Start with a clean page/ }).click(); await p.waitForTimeout(250);
await p.getByRole('button', { name: 'Open DueDesk' }).click();
await p.waitForTimeout(1800);
out('after wizard', await p.evaluate(() => ({ wizard: !!document.querySelector('.ob'), tour: !!document.querySelector('.tour-card'), tasks: D.store.tasks.length, mail: D.store.mailRows.length, alerts: D.store.alerts.length, events: D.store.events.length, name: D.store.ws.name })));
// walk the tour to its end
let steps = 0;
while (await p.locator('.tour-card .pr').count() && steps < 12) { await p.locator('.tour-card .pr').click(); await p.waitForTimeout(450); steps++; }
out('tour', { steps, closed: !(await p.locator('.tour-card').count()), startCard: await p.evaluate(() => !!document.querySelector('.startc')) });
// quick add from the Tasks screen
await p.keyboard.press('g'); await p.keyboard.press('k'); await p.waitForTimeout(400);
const qa = p.locator('input[placeholder^="Add a task"]').first();
await qa.fill('Call the landlord tomorrow !high @personal'); await qa.press('Enter'); await p.waitForTimeout(500);
out('quick add', await p.evaluate(() => D.store.tasks.map(t => ({ title: t.title, due: t.due, pr: t.priority, area: t.area }))));
out('slicers', await p.evaluate(() => ({ bar: !!document.querySelector('#slicers'), tiles: document.querySelectorAll('#slicers .st').length, facts: (document.querySelector('#pane .row') || {}).innerText })));
// open the task: a window over the page, list width unchanged
const w0 = await p.evaluate(() => document.querySelector('#pane .row').getBoundingClientRect().width);
await p.locator('#pane .row .row-t').first().click(); await p.waitForTimeout(500);
out('open item', await p.evaluate((w0) => ({ mode: D.prefs.open, listWidthBefore: Math.round(w0), listWidthNow: Math.round(document.querySelector('#pane .row').getBoundingClientRect().width), title: (document.querySelector('.dtl h2, .dtl .ttl, [role=dialog] h2') || {}).innerText }), w0));
await p.keyboard.press('Escape'); await p.waitForTimeout(300);
// import the example update file through the real picker, Merge
await p.evaluate(() => { D.prefs.sub.setup = 'data'; D.go('setup'); }); await p.waitForTimeout(500);
const [chooser] = await Promise.all([p.waitForEvent('filechooser'), p.getByRole('button', { name: 'Choose a file' }).click()]);
await chooser.setFiles(base + '/../Claude setup (optional)/example-update.json'); await p.waitForTimeout(600);
await p.locator('button', { hasText: 'Merge' }).first().click(); await p.waitForTimeout(800);
out('after import', await p.evaluate(() => ({ tasks: D.store.tasks.length, mail: D.store.mailRows.length, review: !!D.store.review, who: D.store.tasks.map(t => t.who).filter(Boolean) })));
// backup download
const [dl] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: 'Save a backup' }).click()]);
const j = JSON.parse(fs.readFileSync(await dl.path(), 'utf8'));
out('backup', dl.suggestedFilename() + ' keys ' + Object.keys(j).slice(0, 12).join(','));
// guide and settings open
await p.keyboard.press('g'); await p.keyboard.press('h'); await p.waitForTimeout(400);
out('guide', await p.evaluate(() => ({ tab: D.ui.tab, chapters: document.querySelectorAll('#pane [role=tab]').length, h1: (document.querySelector('#pane h1') || {}).innerText })));
await p.evaluate(() => D.openSetting('index')); await p.waitForTimeout(400);
out('settings', await p.evaluate(() => ({ sections: document.querySelectorAll('.sidx-i[data-sec]').length })));
await p.keyboard.press('g'); await p.keyboard.press('t'); await p.waitForTimeout(300); await p.keyboard.press(','); await p.waitForTimeout(400);
out('settings beside the app', await p.evaluate(() => ({ panel: !!document.querySelector('#spanel'), section: document.querySelector('#sp-pick').value, version: D.VERSION, greeting: (document.querySelector('#hello') || {}).textContent, attachments: D.store.mailRows.reduce((n, m) => n + (m.att || []).length, 0), events: D.store.events.length })));
await p.keyboard.press('Escape'); await p.waitForTimeout(200);
// reload: data and look must still be there
await p.reload(); await p.waitForTimeout(900);
out('after reload', await p.evaluate(() => ({ wizard: !!document.querySelector('.ob'), tasks: D.store.tasks.length, name: D.store.ws.name, font: D.prefs.font })));
await p.screenshot({ path: (process.env.SHOTS || '/tmp') + '/pkg-run.png' });
await b.close();
out('errors', errs);
