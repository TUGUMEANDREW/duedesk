// Every button, tab, field or screen name that the guide tells the reader to look for must exist in the app.
// Names come from <b>...</b> in the PDF guide (guide/pages1.py, pages_claude.py, pages2.py) and from button labels in the in-app guide (js/70-guide.js).
// Names that belong to Windows, Android or the package are checked against those instead.
// GUIDE=<the finished PDF> also reads the pages as they came out (needs pdftotext). release.sh gives it.
import { chromium } from '/opt/node22/lib/node_modules/playwright/index.mjs';
import fs from 'fs'; import path from 'path'; import { execFileSync } from 'child_process'; import { fileURLToPath } from 'url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const rd = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const strip = (s) => s.replace(/\\'/g, "'").replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const names = new Set();
const VER = /^VER = '([\d.]+)'/m.exec(rd('guide/lib.py'))[1];
for (const f of ['guide/pages1.py', 'guide/pages_claude.py', 'guide/pages2.py']) { for (const m of rd(f).matchAll(/<b>(.*?)<\/b>/g)) names.add(strip(m[1]).replace('%s', VER)); for (const m of rd(f).matchAll(/(?:Press|Click|Tap|Choose|press|click|tap|choose) "([^"]{2,40})"/g)) names.add(strip(m[1])); }
for (const m of rd('app/js/70-guide.js').matchAll(/<b>(.*?)<\/b>/g)) names.add(strip(m[1]));
// Words the operating system shows, checked by hand against Windows 10/11 and Android 7-15 screens (see the guide pages).
const OS = ['Extract All...', 'Extract', 'Claude', 'More info', 'Run anyway', 'Windows protected your PC', 'Windows Command Script', 'Allow from this source', 'Install', 'More details', 'Install anyway', 'Share', 'Add to Home Screen', 'Add to Home screen', 'Yes'];
// Files and folders in the zip, and what the installer prints.
const PKG = { 'DueDesk is installed': 1, 'DueDesk.zip': 1, ['DueDesk-' + VER]: 1, 'DueDesk for Android.apk': 1, 'DueDesk Mail': 1, 'Set up with Claude': 1, 'files': 1, 'app': 1, 'files/app': 1, 'index.html': 1, 'example-update.json': 1, 'Uninstall DueDesk from Windows': 1, 'Uninstall DueDesk': 1 };
// Emphasis in running text and table headings: not names of anything on screen.
const PROSE = ['Where your password stays.', 'A.', 'B.', 'A second Gmail, or a school address at Google.', 'The label on the right.', '1.', '2.', '3.', 'Android app', 'By hand.', 'Always the same.', 'Yes, always', 'When you choose', 'when Claude should collect your tasks', 'At another time.', 'In DueDesk.', 'In the chat.', 'Right now.', "A task that is in nobody's mail?", 'Colours.', 'Dates.', 'Dates:', 'Category:', 'Priority:', 'Space:', 'Spaces.', 'Search.', 'Settings.', 'Back button.', 'It plays fair.', 'The stones.', 'Your goal, your rules.', 'Online copy', 'From the folder', 'Windows app', 'Inside Claude', 'Version', 'Privacy', 'Works on', 'Storage', 'bold', 'Another day or time:', 'Right now, or at another time.', 'On Windows or Android,', 'Do you have an older tracker that Claude fills?', 'Two DueDesks', 'Android app, linked', 'Good to know.', 'Tasks already on the phone?', 'How they meet.', 'iPhone and iPad.', 'company\'s own mail', 'normal', 'app password', 'More on', 'Not sure? Take way 1.', 'You are done when', '"Page not found" in step 1?', 'Tasks in a DueDesk on another device?', 'That is all.', 'Does Claude say that it cannot fetch DueDesk?', 'For now by invitation only.'];
// What claude.ai shows, read in its help pages on 2 January 2027 (code.claude.com/docs: projects, desktop-scheduled-tasks; claude.com/docs/connectors; support.claude.com 10949351, 11176164, 15183774).
// Two are not in a help page: 'Enabled', the switch of an add-on, was seen when DueDesk Mail was installed; 'Quit' is in the menu of the icon near the clock.
/* on the pages of Yahoo, Apple and Google where an app password is made; the names are from their own help pages (28 Dec 2026) */
const APP_PASS = ['Create app password', 'Generate password', 'Sign-In and Security', 'App-Specific Passwords', 'Create'];
const CLAUDE_AI = ['Gmail', 'Microsoft 365', 'Titan Email', 'Add another account', 'mail.google.com', 'outlook.com', 'outlook.office.com', 'new chat', 'Scheduled', 'Run now', 'Save', 'Enabled', 'Quit', 'Desktop app', 'Manage', 'Advanced settings', 'Install Extension', 'New project', 'Context', 'Create project', 'Connect', 'a.', 'b.', 'c.', 'd.', 'e.', 'New', '+', 'Name', 'Connect Gmail', 'Work or school account', 'Settings', 'Extensions', 'Disconnect', 'Discover', 'Connect to Claude', 'Personal account'];
// Buttons that only show when DueDesk runs inside Claude: checked in the source, next to the Claude-mode test.
const CLAUDE_ONLY = { 'Collect now': 'js/30-ui.js', 'Start collecting': 'js/60-dialogs.js', 'When Claude collects': 'js/60-dialogs.js', 'Link it': 'js/60-dialogs.js', 'Only when I ask': 'js/58-collect.js', 'Open it in the Claude app': 'js/57-accounts.js', 'Try again': 'js/57-accounts.js', 'DueDesk work mail': 'js/57-accounts.js', 'Send to Claude': 'js/57-accounts.js', 'Tell Claude': 'js/40-views.js', 'Copy the link': 'js/59-link.js', 'Copy the message': 'js/55-settings.js' };
let pass = 0, fail = 0; const ok = (n, c, d) => { if (c) pass++; else { fail++; console.log('FAIL', n, d === undefined ? '' : JSON.stringify(d)); } };
// package names
const zipList = process.env.ZIP_LIST ? fs.readFileSync(process.env.ZIP_LIST, 'utf8') : '';
const ps = rd('windows/install.ps1');
for (const n of names) if (PKG[n] && n !== 'DueDesk is installed') ok('package: ' + n, n === 'DueDesk.zip' || !zipList || zipList.includes(n.replace(/^files\/app$/, 'files/app/')) , n);
ok('installer prints "DueDesk is installed"', ps.includes('DueDesk is installed'));
ok('uninstall script exists', fs.existsSync(path.join(ROOT, 'windows/Uninstall DueDesk from Windows.cmd')) && fs.readFileSync(path.join(ROOT, 'windows/install.ps1'), 'utf8').includes('Uninstall DueDesk.lnk'));
// what the add-on's form and tools are called
const form = JSON.parse(rd('mail-tool/manifest.json')); ok('the add-on is called DueDesk Mail', form.display_name === 'DueDesk Mail'); ok('the add-on: address first, then its password, the server last', Object.keys(form.user_config).slice(0, 2).join() === 'address1,password1' && Object.keys(form.user_config).pop() === 'servers');
ok('the add-on cannot send, delete or move', !form.tools.some((x) => /send|delete|move|mark|forward/.test(x.name)));
// the app
const b = await chromium.launch({ channel: 'chrome', args: ['--no-sandbox'] });
let hay = ''; const APP = {}, INS = [];
async function grab(p) { hay += '\n' + await p.evaluate(() => { const o = [document.body.innerText, document.body.textContent]; document.querySelectorAll('[aria-label],[title],[placeholder]').forEach((e) => o.push(e.getAttribute('aria-label') || '', e.getAttribute('title') || '', e.getAttribute('placeholder') || '')); document.querySelectorAll('option').forEach((e) => o.push(e.textContent)); return o.join('\n'); }); }
const wait = (p, t) => p.waitForTimeout(t || 350);
await Promise.all([{ width: 1400, height: 900 }, { width: 390, height: 844 }].map(async (vp) => {
  const ctx = await b.newContext({ viewport: vp, hasTouch: vp.width < 700, isMobile: vp.width < 700 }); const p = await ctx.newPage();
  await p.goto('http://127.0.0.1:8765/index.html'); await wait(p, 900);
  for (let i = 0; i < 5; i++) { await grab(p); await p.getByRole('button', { name: 'Continue' }).click(); await wait(p, 150); }
  await grab(p);
  await p.getByRole('button', { name: /Explore with sample data/ }).click(); await p.locator('.ob .ckl input').uncheck();
  await p.getByRole('button', { name: 'Open DueDesk' }).click(); await wait(p, 700); await grab(p);
  const tabs = await p.evaluate(() => (D.TABS || ['today', 'tasks', 'events', 'mail', 'alerts', 'routines', 'insights', 'setup']).map((t) => t.id || t));
  for (const t of ['today', 'tasks', 'events', 'mail', 'alerts', 'routines', 'insights', 'people', 'help', 'setup'].concat(tabs)) { await p.evaluate((t) => { try { D.go(t); } catch (e) {} }, t); await wait(p); await grab(p); }
  for (const sub of ['routines', 'paused', 'suggested', 'rules']) { await p.evaluate((s) => { D.prefs.sub.routines = s; D.go('routines'); D.render(); }, sub); await wait(p); await grab(p); }
  for (const sub of ['open', 'waiting', 'upcoming', 'done']) { await p.evaluate((s) => { D.prefs.sub.tasks = s; D.go('tasks'); D.render(); }, sub); await wait(p); await grab(p); }
  await p.evaluate(() => { D.prefs.sub.setup = 'index'; D.go('setup'); }); await wait(p, 400);
  const secs = await p.evaluate(() => [...document.querySelectorAll('.sidx-i[data-sec]')].map((e) => e.dataset.sec));
  for (const s of secs) { await p.evaluate((s) => { D.closePanel && D.closePanel({ stay: 1 }); D.openSetting(s); }, s); await wait(p, 450); await grab(p); if (s === 'install') INS.push(await p.evaluate(() => { const e = document.querySelector('#ins-guide'), a = e && e.querySelector('a'); return a ? [a.href, a.textContent, e.scrollWidth <= e.clientWidth + 1] : []; })); }
  await p.evaluate(() => { D.closePanel && D.closePanel({ stay: 1 }); D.go('tasks'); }); await wait(p);
  // task panel and its menu
  await p.locator('#pane .row[data-type="task"]').first().click(); await wait(p, 500); await grab(p);
  await p.evaluate(() => { const t = D.store.tasks.find((x) => x.status === 'open'); D.taskMenu(document.querySelector('#pane'), t); }); await wait(p); await grab(p);
  await p.evaluate(() => { D.closePop(); D.ui.sel = null; D.render(); }); await wait(p);
  // a slicer on, so Clear all and Save view show
  await p.locator('#pane .slc-g button, #pane .slc button').first().click().catch(() => {}); await p.locator('#pane').getByText('Clear all').first().waitFor({ timeout: 4000 }).catch(() => {}); await grab(p);
  // list menu (export / print)
  if (await p.locator('#btn-more').isVisible()) { await p.locator('#btn-more').click(); await wait(p); await grab(p); await p.keyboard.press('Escape'); }
  // import a file: the preview, then a backup: add or replace
  await p.evaluate(() => D.openSetting('data')); await wait(p, 400);
  const fc = p.waitForEvent('filechooser'); await p.getByRole('button', { name: 'Choose a file' }).first().click();
  await (await fc).setFiles(path.join(ROOT, 'claude-setup/example-update.json')); await wait(p, 600); await grab(p); await p.evaluate(() => D.closeDlg()); await wait(p);
  await p.evaluate(async () => { const b = await D.exportAll(); b.data.tasks['t24-new'] = { title: 'New in the backup', status: 'open' }; D.importText('duedesk-backup.json', JSON.stringify(b)); }); await wait(p, 500); await grab(p); await p.locator('#imp-add').click(); await wait(p, 500); await grab(p);
  Object.assign(APP, await p.evaluate(() => ({ SAY: D.SETUP_LINE, UPDATE: D.UPDATE_LINE, ZIP: D.fileUrl('DueDesk.zip'), APP: D.fileUrl('DueDesk.apk'), ADDON: D.fileUrl('DueDesk-Mail.mcpb'), GUIDE: D.fileUrl('DueDesk-guide.pdf') })));
  // backlog, save view, accounts, tour
  await p.evaluate(() => D.backlog()); await wait(p, 500); await grab(p); await p.evaluate(() => D.closeDlg()); await wait(p);
  await p.evaluate(() => D.saveViewDialog()); await wait(p); await grab(p); await p.evaluate(() => D.closeDlg()); await wait(p);
  await p.evaluate(() => D.openSetting('sources')); await wait(p, 450);
  await p.locator('#acc-add').click(); await wait(p); await grab(p);
  await p.locator('#acc-k-personal').click(); await wait(p); await grab(p);
  await p.locator('#acc-addr').fill('someone2@gmail.com'); await p.locator('#acc-save').click(); await wait(p, 600); await grab(p);
  if (!(await p.locator('.dlg .acc-steps').count())) console.log('how-to dialog did not open after Add account');
  await p.evaluate(() => D.closeDlg()); await wait(p);
  await p.evaluate(() => D.tour()); await wait(p, 500); await grab(p);
  for (let i = 0; i < 6; i++) { const nx = p.locator('.tour button', { hasText: /^(Next|Done|Got it)$/ }); if (!(await nx.count())) break; await nx.first().click(); await wait(p, 300); await grab(p); }
  await p.evaluate(() => D.endTour && D.endTour()); await wait(p);
  await p.evaluate(() => D.customise()); await wait(p, 450); await grab(p);
  await p.locator('#spanel button', { hasText: /^On top$/ }).first().click().catch((e) => console.log('no look change', e.message.slice(0, 80))); await wait(p, 400); await grab(p);
  await ctx.close();
}));
// the Android app, played by a pretend phone: the first screen, the link window, the screen of a linked phone, and an update
{
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }), p = await ctx.newPage(), rel = { tag_name: 'v99.0.0', html_url: 'https://github.com/tugumeandrew/duedesk/releases/tag/v99.0.0', published_at: '2027-01-04T08:00:00Z', assets: [{ name: 'DueDesk-99.0.0.apk', size: 1100000, browser_download_url: 'https://github.com/tugumeandrew/duedesk/releases/download/v99.0.0/DueDesk-99.0.0.apk' }] };
  await p.addInitScript((r) => { window.CairnHost = { save: () => {}, platform: () => 'android', openTab: () => true, takeLink: () => '', clip: () => '', fresh: () => true, appInfo: () => '{"code":1,"sdk":34,"allowed":true,"ready":0}', bars: () => {}, exit: () => {}, updCheck: () => setTimeout(() => D.hostUpd('rel', 200, 0), 10), takeRel: () => JSON.stringify(r) }; }, rel);
  await p.goto('http://127.0.0.1:8765/index.html'); await wait(p, 900); await grab(p); ok('the first screen of the phone app offers the link', await p.locator('#ob-link').isVisible());
  await p.locator('#ob-link').click(); await wait(p); await grab(p); await p.fill('#link-url', 'https://claude.ai/artifact/AbCdEf123456'); await p.locator('#link-go').click(); await wait(p, 500); await grab(p);
  await p.evaluate(async () => { await D.act.addTask({ title: 'Typed on the phone', due: D.TODAY }); D.linkHome(); }).catch((e) => console.log('no own task', e.message.slice(0, 90))); await wait(p); await grab(p);
  await p.locator('#link-upd-go').click(); await wait(p); await grab(p);
  await p.evaluate(() => { D.closeDlg(); D.updAnswer({ tag_name: 'v' + D.VERSION, html_url: 'https://github.com/tugumeandrew/duedesk/releases', assets: [] }); D.linkHome(); }); await wait(p); await grab(p);
  await ctx.close();
}
// the same app when it can follow Claude: the first screen, the code for Google, the last step, and the settings after that
{
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }), p = await ctx.newPage();
  await p.addInitScript(() => { const A = {}; let polls = 0; window.CairnHost = { save: () => {}, platform: () => 'android', openTab: () => true, takeLink: () => '', clip: () => '', fresh: () => true, appInfo: () => '{"code":1,"sdk":34,"allowed":true,"ready":0}', bars: () => {}, exit: () => {}, updCheck: () => {}, takeRel: () => '', gState: () => '{"keys":true}', gTake: (id) => A[id], g: (id, op) => { A[id] = '200\n' + JSON.stringify(op === 'start' ? { user_code: 'ABCD-EFGH', interval: 0.3, expires_in: 1800 } : op === 'poll' ? { state: ++polls > 3 ? 'ok' : 'wait' } : op === 'make' ? { id: 'sheet0000000000000000000001' } : op === 'get' ? { valueRanges: [{ values: [['~duedesk-sync 1'], ['~link p'], ['~page'], ['~phone']] }] } : {}); setTimeout(() => D.hostG(id), 10); } }; });
  await p.goto('http://127.0.0.1:8765/index.html'); await wait(p, 900); await grab(p); ok('the first screen offers the tasks from Claude', await p.locator('#ob-sync').isVisible());
  await p.locator('#ob-sync').click(); await wait(p); await grab(p); await p.locator('#sync-sign').click(); await p.waitForSelector('#sync-code'); await grab(p); await p.waitForSelector('#sync-wait', { timeout: 8000 }); await grab(p); await p.locator('#sync-done').click(); await wait(p);
  await p.evaluate(() => { localStorage.setItem('cairn.own', JSON.stringify([{ at: D.TODAY, n: 1, data: { tasks: { a: { title: 'Mine', status: 'open' } } } }])); D.openSetting('sources'); }); await wait(p, 300); await grab(p);
  await ctx.close();
}
await b.close();
// What the guide says the bar at the top shows (page "Collect now, other times"): the same words as in the app.
const code = ['js/30-ui.js', 'js/57-accounts.js', 'js/58-collect.js', 'js/60-dialogs.js'].map((f) => rd('app/' + f)).join('\n'); const page9 = rd('guide/pages_claude.py');
for (const [inGuide, inApp] of [['Claude has started it. Waiting for the first sign.', 'Claude has started it. Waiting for the first sign.'], ['Starts at 11:09 on your computer.', "'Starts at ' + hm(r.at) + ' on your computer.'"], ['This never started.', 'This never started.'], ['No news since 10:40.', 'No news since '], ['Work mail: not started. Did not start at 11:09.', "'Did not start at ' + hm(r.t0) + '."], ['Collect now cannot start it', ": Collect now cannot start ' + (many ? 'them' : 'it')"], ['not connected yet', 'not connected yet'], ['Connect Gmail', "'Connect ' + con"], ['Has not started yet. Your computer must be on', 'Has not started yet. Your computer must be on']]) ok('the guide quotes the app: ' + inGuide, page9.includes(inGuide) && (!inApp || code.includes(inApp)));
ok('the sentence that updates DueDesk is in the setup text too', /[Uu]pdate my DueDesk from this zip/.test(rd('claude-setup/CLAUDE.md') + rd('claude-setup/START HERE.md')));
const PG = Object.fromEntries([.../^PG = .*?enumerate\(\((.*?)\)\)/ms.exec(rd('guide/lib.py'))[1].matchAll(/'(\w+)'/g)].map((m, i) => [m[1], i + 2]));
// What people send and what they download: one wording and one address in the guide, in the README, in the app and in tools/pack.py, which gives the files their names.
const G = JSON.parse(execFileSync('python3', ['-B', '-c', 'import json, lib, pages1; print(json.dumps(dict({k: getattr(lib, k) for k in ("SAY", "SAY_ZIP", "UPDATE", "UPDATE_ZIP", "ZIP", "APP", "ADDON", "GUIDE", "TRIED", "NOT_YET")}, ways=[list(w) for g in pages1.WAYS for w in g[3]])))'], { cwd: path.join(ROOT, 'guide'), encoding: 'utf8' }));
const readme = rd('README.md'), prose = readme.replace(/\s+/g, ' ');
for (const k of ['SAY', 'UPDATE', 'ZIP', 'APP', 'ADDON', 'GUIDE']) ok('the guide and the app say the same: ' + k, G[k] === APP[k], [G[k], APP[k]]);
for (const k of ['SAY', 'UPDATE']) ok('the README has the sentence, alone on its line: ' + k, readme.split('\n').some((l) => l.trim() === G[k]), G[k]);
for (const k of ['SAY_ZIP', 'UPDATE_ZIP']) ok('the README has the sentence for the zip: ' + k, prose.includes(G[k]), G[k]);
ok('the app has the sentence for an update from the zip', rd('app/js/55-settings.js').includes(G.UPDATE_ZIP)); const attach = /def attach[\s\S]*?\n\n/.exec(rd('tools/pack.py'))[0];
for (const k of ['ZIP', 'APP', 'ADDON', 'GUIDE']) { ok('the README has the address: ' + k, readme.includes('(' + G[k] + ')'), G[k]); ok('a release gets that file: ' + k, attach.includes("'" + G[k].split('/').pop() + "'"), G[k]); }
// Every way to install, with its mark. A mark changes here only when somebody has used that way on a phone, a computer or a Claude account of their own.
const MARK = { link: false, zip: false, mail: true, pcmail: true, linked: true, iphone: false, android: true, windows: false, folder: true, online: false };
ok('the page Choose your way has every way, and no other', G.ways.map((w) => w[0]).sort().join() === Object.keys(MARK).sort().join(), G.ways.map((w) => w[0]));
for (const [k, name, , tried, need, can, limit, seen] of G.ways) { ok(name + ': the mark is right', tried === MARK[k], tried); ok(name + ': what you need, what it can do and its limits are there', [need, can, limit].every((t) => t && t.length > 15)); if (tried) ok(name + ': it says what was tried and what not yet', /tried/.test(seen) && /not yet/i.test(seen), seen); }
ok('the README explains the two marks', prose.includes('"' + G.TRIED + '"') && prose.includes('"' + G.NOT_YET + '"'));
if (process.env.GUIDE) { let pages = null; try { pages = execFileSync('pdftotext', ['-layout', process.env.GUIDE, '-'], { encoding: 'utf8' }).split('\f'); } catch (e) { console.log('pdftotext is not here, so the finished guide was not read'); }
  if (pages) { const P = (n) => pages[n - 1].replace(/\s+/g, ' '), count = (t, x) => t.split(x).length - 1, no = G.ways.filter((w) => !w[3]).length;
    const pn = (k) => PG[k]; ok('the finished guide: its page of choices names every way', G.ways.every((w) => P(pn('start')).includes(w[1])), P(pn('start')).slice(0, 300));
    ok('the finished guide: one mark for each way, and the two explained', count(P(pn('start')), G.NOT_YET) === no + 1 && count(P(pn('start')), G.TRIED) === G.ways.length - no + 1, [count(P(pn('start')), G.NOT_YET), count(P(pn('start')), G.TRIED)]);
    ok('the finished guide: a copy of the sentence to set up is whole', P(pn('claude')).includes(G.SAY), P(pn('claude')).slice(0, 900)); ok('the finished guide: and of the sentence to update', P(pn('fix')).includes(G.UPDATE));
    for (const [k, page] of [['ZIP', 'windows'], ['APP', 'android'], ['ADDON', 'pcmail'], ['ZIP', 'other'], ['APP', 'other'], ['ADDON', 'other'], ['GUIDE', 'other']]) ok('the finished guide: the address is whole on the page ' + page, P(pn(page)).includes(G[k].split('//')[1]), G[k]); } }
// Every "page N" of the package's own note is the page of that chapter.
const cm = rd('claude-setup/CLAUDE.md');
ok('CLAUDE.md names the right pages', cm.includes('Windows page ' + PG.windows) && cm.includes('Android page ' + PG.android) && cm.includes('other browsers page ' + PG.other) && cm.includes('guide page ' + PG.link) && cm.includes('guide.pdf`, page ' + PG.start) && readme.includes('Its page ' + PG.start + ', **Choose your') && readme.includes('(page ' + PG.start + ', **Choose your way**)'), PG);
// Somebody who set up from the link has no zip, so the guide is given by its address: in the app, and in both notes for Claude. START HERE names its pages too.
const sh = rd('claude-setup/START HERE.md'); ok('the Install window links to the guide, and the address fits, also on a phone', INS.length === 2 && INS.every((x) => x.join() === [G.GUIDE, G.GUIDE.split('//')[1], true].join()), INS); for (const [f, t] of [['START HERE.md', sh], ['CLAUDE.md', cm]]) ok(f + ' gives the address of the guide', t.includes(G.GUIDE));
ok('START HERE.md names the right pages', sh.includes(G.GUIDE + '. Its page ' + PG.start + ' ') && sh.includes('Windows page ' + PG.windows + ', Android page ' + PG.android + ', other browsers page ' + PG.other), PG);
const norm = (s) => s.replace(/\s+/g, ' ');
const H = norm(hay);
const missing = [];
for (const n of [...names].sort()) {
  if (OS.includes(n) || PKG[n] || PROSE.includes(n) || CLAUDE_AI.includes(n) || APP_PASS.includes(n)) continue;
  if (CLAUDE_ONLY[n]) { ok('Claude-mode button: ' + n, rd('app/' + CLAUDE_ONLY[n]).includes("'" + n + "'")); continue; }
  if (/^[A-Z]$/.test(n)) { ok('key ' + n, H.includes(n)); continue; } // a keyboard key, listed under Shortcuts
  const parts = n.includes(', ') ? n.split(', ') : [n];
  for (const part of parts) { const found = H.includes(part); ok('in app: ' + part, found); if (!found) missing.push(part); }
}
console.log('guide names checked:', names.size, '| pass', pass, 'fail', fail, missing.length ? '| missing: ' + JSON.stringify(missing) : '');
process.exit(fail ? 1 : 0);
