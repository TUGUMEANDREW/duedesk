import { chromium } from '/opt/node22/lib/node_modules/playwright/index.mjs';
const b = await chromium.launch({ channel: 'chrome', args: ['--no-sandbox'] });
const ctx = await b.newContext({ viewport: { width: 412, height: 892 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const p = await ctx.newPage();
const errs = [];
p.on('console', m => m.type() === 'error' && errs.push(m.text().slice(0, 200)));
p.on('pageerror', e => errs.push('uncaught: ' + String(e).slice(0, 300)));
await p.addInitScript(() => {
  window.__host = { saved: null, picks: 0, exits: 0, pending: '', opened: [], asked: 0 };
  window.CairnHost = {
    save: (n, t) => { window.__host.saved = { n, len: t.length, head: t.slice(0, 60) }; setTimeout(() => window.D && D.hostSaved && D.hostSaved(true), 50); },
    pick: () => { window.__host.picks++; setTimeout(() => window.D && D.hostImport && D.hostImport(), 50); },
    takeImport: () => { const t = window.__host.pending; window.__host.pending = ''; return t; },
    pickImage: () => { setTimeout(() => window.D && D.hostImage(), 50); }, takeImage: () => { const c = document.createElement('canvas'); c.width = 300; c.height = 200; const x = c.getContext('2d'); x.fillStyle = '#0F766E'; x.fillRect(0, 0, 300, 200); return c.toDataURL('image/png'); },
    exit: () => { window.__host.exits++; }, platform: () => 'android', bars: () => {},
    openTab: (u) => { window.__host.opened.push(u); return true; }, fresh: () => true, takeLink: () => '', clip: () => '', appInfo: () => '{"code":30600,"sdk":34,"allowed":true,"ready":0}', updCheck: () => { window.__host.asked++; setTimeout(() => D.hostUpd('rel', 0, 1), 30); }, takeRel: () => '', updGet: () => {}, updStop: () => {}, updAllow: () => {}, updInstall: () => {}
  };
});
import path from 'node:path'; import { fileURLToPath } from 'node:url';
await p.goto('file://' + path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../android/proj/assets/app/index.html'));
await p.waitForTimeout(900);
console.log('first screen offers the link', await p.locator('#ob-link').isVisible(), '| looked for an update', await p.evaluate(() => window.__host.asked));
// wizard: name, spaces, categories, look, start with sample
for (let i = 0; i < 5; i++) { await p.getByRole('button', { name: 'Continue' }).click(); await p.waitForTimeout(200); }
await p.locator('.ob .pick button').nth(1).click().catch(async () => { await p.locator('.ob .pick button').first().click(); });
await p.waitForTimeout(300);
await p.locator('.ob .ckl input').uncheck(); await p.getByRole('button', { name: 'Open DueDesk' }).click(); await p.waitForTimeout(1200);
const s1 = await p.evaluate(() => ({ tasks: D.store.tasks.length, tab: D.ui.tab, demo: D.store.ws.demo, fonts: [...document.fonts].filter(f => f.status === 'loaded').length }));
console.log('after wizard', JSON.stringify(s1));
await p.screenshot({ path: (process.env.SHOTS || '/tmp') + '/apk-today.png' });
// backup through the host
await p.evaluate(() => D.backup()); await p.waitForTimeout(400);
console.log('saved', JSON.stringify(await p.evaluate(() => window.__host.saved)));
// import through the host: one new task merged
await p.evaluate(() => { window.__host.pending = JSON.stringify({ app: 'docket', data: { tasks: { 'x-imported': { title: 'Imported through the phone app', status: 'open', due: D.TODAY, area: 'Work', priority: 'High' } } } }); D.pickImport(); });
await p.waitForTimeout(500);
await p.screenshot({ path: (process.env.SHOTS || '/tmp') + '/apk-import.png' });
await p.locator('#imp-go, #imp-add').first().click(); await p.waitForTimeout(500);
console.log('imported', await p.evaluate(() => !!D.store.tasks.find(t => t.id === 'x-imported')));
// back button: open a task, then back closes it, back again goes to Today, back again exits
await p.evaluate(() => D.go('tasks')); await p.waitForTimeout(300);
await p.locator('.row').first().click(); await p.waitForTimeout(400);
const seq = [];
for (let i = 0; i < 4; i++) { await p.evaluate(() => D.hostBack()); await p.waitForTimeout(250); seq.push(await p.evaluate(() => ({ sel: !!D.ui.sel, tab: D.ui.tab, exits: window.__host.exits }))); }
console.log('back', JSON.stringify(seq));
await p.evaluate(() => D.openSetting('workspace')); await p.waitForTimeout(300);
await p.getByText('Upload', { exact: true }).click(); await p.waitForTimeout(900);
console.log('own logo through the phone', JSON.stringify(await p.evaluate(() => ({ kind: (D.store.logo || {}).kind, bytes: JSON.stringify(D.store.logo || {}).length }))));
await p.evaluate(() => { D.go('today'); D.openPanel('look'); }); await p.waitForTimeout(300);
const bk = []; for (let i = 0; i < 2; i++) { await p.evaluate(() => D.hostBack()); await p.waitForTimeout(200); bk.push(await p.evaluate(() => [!!document.querySelector('#spanel'), window.__host.exits])); } console.log('back closes settings first', JSON.stringify(bk));
await p.screenshot({ path: (process.env.SHOTS || '/tmp') + '/apk-setup.png', fullPage: false });
// linked to a DueDesk in Claude: it opens, and the phone's own tasks are still there when the link is stopped
const before = await p.evaluate(() => D.store.tasks.length); await p.evaluate(() => { D.closePanel && D.closePanel({ stay: 1 }); D.linkDialog({ url: 'https://claude.ai/artifact/AbCdEf123456' }); }); await p.waitForTimeout(200); await p.locator('#link-go').click(); await p.waitForTimeout(400);
await p.screenshot({ path: (process.env.SHOTS || '/tmp') + '/apk-linked.png' }); console.log('linked', JSON.stringify(await p.evaluate(() => ({ opened: window.__host.opened, home: !!document.querySelector('#linkhome') }))));
await p.locator('#link-stop').click(); await p.waitForTimeout(200); await p.locator('.dlg-f .btn').last().click(); await p.waitForTimeout(400); console.log('stopped', JSON.stringify(await p.evaluate((n) => ({ home: !!document.querySelector('#linkhome'), same: D.store.tasks.length === n }), before)));
await b.close();
console.log('errors', JSON.stringify(errs));
