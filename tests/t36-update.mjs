/* 3.5: About says whether a newer DueDesk is out, with an Update button, or that this one is up to date.
   GitHub is not asked for real: the test answers for api.github.com. Serve app/ on 127.0.0.1:8765, build with tools/build-helper.mjs and
   tools/build-page.py, then: node tests/t36-update.mjs */
import { chromium } from '/opt/node22/lib/node_modules/playwright/index.mjs'; import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url'; import { mock } from './claude-mock.mjs';
const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url))), PAGE = fs.readFileSync(path.join(ROOT, 'dist/claude/duedesk-page.html'), 'utf8'); let pass = 0, fail = 0;
const ok = (n, c, d) => { if (c) pass++; else { fail++; console.log('FAIL', n, d === undefined ? '' : String(typeof d === 'string' ? d : JSON.stringify(d)).slice(0, 900)); } };
const b = await chromium.launch({ args: ['--no-sandbox'] }), wait = (p, n) => p.waitForTimeout(n || 200);
const WS = { v: 4, name: 'DueDesk', owner: 'Dana', tz: 'Africa/Kampala', setupDone: true, spaces: [{ id: 'Work', color: '#1D4ED8' }] }, CATS = { items: [{ name: 'Admin', about: '' }] };
const REL = (tag) => ({ tag_name: tag, name: 'DueDesk ' + tag, html_url: 'https://github.com/tugumeandrew/duedesk/releases/tag/' + tag, published_at: '2026-12-31T08:49:19Z', assets: [{ name: 'DueDesk-' + tag.slice(1) + '.zip', browser_download_url: 'https://github.com/tugumeandrew/duedesk/releases/download/' + tag + '/DueDesk.zip' }] });
const hear = (p) => { p.setDefaultTimeout(6000); p.errs = []; p.on('pageerror', (e) => p.errs.push(e.message)); return p; };
/* answer: an object for the release, a number for an HTTP error, or 'down' for no connection */
const local = async (answer, o) => { o = o || {}; const ctx = await b.newContext({ viewport: { width: 1280, height: 860 }, timezoneId: 'Africa/Kampala' }), p = hear(await ctx.newPage()); p.asked = 0;
  await ctx.route('https://api.github.com/**', (r) => { p.asked++; p.lastReq = r.request(); const a = typeof answer === 'function' ? answer() : answer; if (a === 'down') return r.abort(); if (typeof a === 'number') return r.fulfill({ status: a, contentType: 'application/json', body: '{"message":"Not Found"}' }); return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(a) }); });
  await ctx.addInitScript((d) => { if (!localStorage.getItem('t36')) { localStorage.setItem('t36', '1'); localStorage.setItem('cairn.v1.config', JSON.stringify(d)); } }, { workspace: WS, categories: CATS });
  if (o.init) await p.addInitScript(o.init); await p.goto('http://127.0.0.1:8765/index.html'); await wait(p, 600); return p; };
const claude = async (docs) => { const ctx = await b.newContext({ viewport: { width: 1280, height: 860 }, timezoneId: 'Africa/Kampala' }), p = hear(await ctx.newPage()); p.asked = 0; await ctx.route('https://api.github.com/**', (r) => { p.asked++; r.abort(); }); await p.route('**/page.html', (x) => x.fulfill({ contentType: 'text/html', body: PAGE })); await p.addInitScript(mock, docs); await p.goto('http://127.0.0.1:8765/page.html'); await wait(p, 700); return p; };
const about = async (p) => { await p.evaluate(() => D.openSetting('about')); await wait(p, 500); return p.locator('#pane').innerText(); };
const tag = (p) => p.locator('#upd-tag').innerText().catch(() => '');
const done = async (p, n) => { ok(n + ': no page errors', p.errs.length === 0, p.errs); await p.context().close(); };

/* the version compare */
{ const p = await local(REL('v3.5.0')); const r = await p.evaluate(() => [D.verCmp('3.5.0', '3.4.1'), D.verCmp('v3.4', '3.4.0'), D.verCmp('3.4.1', '3.10.0'), D.verCmp('3.4.10', '3.4.9'), D.verCmp('v3.4', '3.4.1')]);
  ok('versions compare as numbers, with or without the v', JSON.stringify(r) === '[1,0,-1,1,-1]', r); await done(p, 'compare'); }

/* nothing is asked before About opens */
{ const p = await local(REL('v9.0.0')); await p.evaluate(() => D.go('today')); await wait(p, 400); ok('GitHub is not asked until About opens', p.asked === 0, p.asked);
  await p.evaluate(() => D.openSetting('workspace')); await wait(p, 300); ok('nor on another settings page', p.asked === 0, p.asked); await done(p, 'quiet'); }

/* a newer version */
{ const p = await local(REL('v9.0.0')); const t = await about(p); const v = await p.evaluate(() => D.VERSION);
  ok('About asks GitHub once', p.asked === 1, p.asked); ok('no cookies or referrer go with it', p.lastReq && !p.lastReq.headers().cookie && !p.lastReq.headers().referer, p.lastReq && p.lastReq.headers());
  ok('a newer version shows Update available', /Update available/.test(t) && /Version 9\.0\.0 is out\. You have /.test(t), t); ok('with the New version tag', await tag(p) === 'NEW VERSION' || /new version/i.test(await tag(p)), await tag(p));
  ok('and an Update button', await p.locator('#upd-btn').isVisible()); ok('About still shows the version in use', t.includes('DueDesk ' + v));
  ok('Privacy says what is asked', /asks github\.com for the number of the newest version, and sends nothing about you/.test(t), t);
  await p.locator('#upd-btn').click(); await wait(p); const d = await p.locator('.dlg').innerText(); const href = await p.locator('#upd-go').getAttribute('href');
  ok('Update opens the steps', /Update to DueDesk 9\.0\.0/.test(d) && /You have /.test(d), d); ok('with the release page', href === 'https://github.com/tugumeandrew/duedesk/releases/tag/v9.0.0', href);
  ok('the link opens in a new tab', await p.locator('#upd-go').getAttribute('target') === '_blank');
  await p.keyboard.press('Escape'); await wait(p); await p.evaluate(() => { D.go('today'); }); await wait(p); await about(p); ok('opening About again within six hours asks nothing more', p.asked === 1, p.asked);
  await p.reload(); await wait(p, 600); const t2 = await about(p); ok('after a reload it still knows, from the last answer', p.asked === 1 && /Update available/.test(t2), [p.asked, t2]); await done(p, 'newer'); }

/* the same version */
{ const p0 = await local(REL('v3.0.0')); const v = await p0.evaluate(() => D.VERSION); await p0.context().close();
  const p = await local(REL('v' + v)); const t = await about(p); ok('the same version shows Up to date', /This is the newest version/.test(t) && /up to date/i.test(await tag(p)), t);
  ok('with no Update button', await p.locator('#upd-btn').count() === 0); ok('and when it was checked', /Checked \w{3} \d+ \w{3} at \d\d:\d\d\./.test(t), t);
  await p.locator('#upd-check').click(); await wait(p, 400); ok('Check again asks once more', p.asked === 2, p.asked); await done(p, 'same'); }

/* an older one on GitHub than this (a test build) counts as up to date */
{ const p = await local(REL('v1.0.0')); const t = await about(p); ok('an older release is not offered', /This is the newest version/.test(t) && await p.locator('#upd-btn').count() === 0, t); await done(p, 'older'); }

/* GitHub cannot be reached, or the repository is private */
{ const p = await local('down'); const t = await about(p); ok('no connection says so, with no false Up to date', /github\.com could not be reached/.test(t) && !/newest version\./.test(t), t);
  ok('and offers to try again and the releases page', await p.locator('#upd-check').isVisible() && await p.locator('#upd-page').isVisible()); await wait(p, 300);
  ok('it does not keep asking by itself', p.asked === 1, p.asked); await done(p, 'down'); }
{ const p = await local(404); const t = await about(p); ok('a private repository (404) says there is no release to read', /GitHub shows no release of DueDesk yet/.test(t), t); await done(p, '404'); }
{ let n = 0; const p = await local(() => (n++ ? REL('v9.1.0') : 'down')); await about(p); await p.locator('#upd-check').click(); await wait(p, 500); const t = await p.locator('#pane').innerText();
  ok('Check for updates after a failure finds the new version', /Version 9\.1\.0 is out/.test(t), t); await done(p, 'retry'); }
{ const bad = REL('v9.0.0'); bad.html_url = 'https://evil.example/x'; bad.assets[0].browser_download_url = 'javascript:alert(1)'; const p = await local(bad); await about(p); await p.locator('#upd-btn').click(); await wait(p);
  ok('only github.com addresses are used for the button', await p.locator('#upd-go').getAttribute('href') === 'https://github.com/tugumeandrew/duedesk/releases/latest'); await done(p, 'safe'); }

/* the Android app has no internet: no asking, a link to the releases page */
{ const p = await local(REL('v9.0.0'), { init: () => { window.CairnHost = { save: () => {}, exit: () => {} }; } }); const t = await about(p);
  ok('Android does not ask GitHub', p.asked === 0, p.asked); ok('it says so and links the releases', /does not go online/.test(t) && await p.locator('#upd-page').getAttribute('href') === 'https://github.com/tugumeandrew/duedesk/releases/latest', t);
  ok('and Privacy keeps its old line', /no analytics and loads nothing from other sites/.test(t), t); await done(p, 'android'); }

/* inside Claude the page never goes online: it reads meta/release from Claude's run */
const base = { 'config/workspace': Object.assign({}, WS, { collect: { auto: true, days: [1, 2, 3, 4, 5], at: '08:00' } }), 'config/categories': CATS, 'config/rules': { items: [] }, 'config/holidays': { items: [] }, 'config/app': { version: '3.5', procedure: 'config/procedure_duedesk', trigger_id: 'trg_1' }, 'meta/deleted': {} };
{ const p = await claude(base); const t = await about(p); ok('Claude: no check yet says Claude checks when it collects', /Claude checks for a newer version each time it collects/.test(t), t); ok('Claude: GitHub is never asked from the page', p.asked === 0, p.asked);
  ok('Claude: Privacy keeps its old line', /no analytics and loads nothing from other sites/.test(t), t); await done(p, 'claude-none'); }
{ const p = await claude(Object.assign({}, base, { 'meta/release': { version: '9.0.0', url: 'https://github.com/tugumeandrew/duedesk/releases/tag/v9.0.0', zip: 'https://github.com/tugumeandrew/duedesk/releases/download/v9.0.0/DueDesk-9.0.0.zip', published: '2026-12-31T08:49:19Z', checked_at: '2026-12-31T09:00:00Z' } }));
  const t = await about(p); ok('Claude: a newer release from Claude\'s run shows Update', /Version 9\.0\.0 is out/.test(t) && await p.locator('#upd-btn').isVisible(), t); ok('Claude: still no asking from the page', p.asked === 0);
  await p.locator('#upd-btn').click(); await wait(p); const d = await p.locator('.dlg').innerText();
  ok('Claude: the message with the link comes first, and needs no download', /There is nothing to download/.test(d) && await p.locator('#upd-msg').inputValue() === 'Update my DueDesk: read the README at https://github.com/tugumeandrew/duedesk and do what it says under "For Claude".', d); ok('Claude: the button to copy it is the main one', await p.locator('#upd-copy.pr').count() === 1 && await p.locator('#upd-go.pr').count() === 0);
  ok('Claude: the zip is the second way, with its own sentence', /cannot fetch/.test(d) && d.indexOf('nothing to download') < d.indexOf('Download the zip') && /Context/.test(d) && /Update my DueDesk from this zip\./.test(d), d);
  ok('Claude: the button downloads the zip', await p.locator('#upd-go').getAttribute('href') === 'https://github.com/tugumeandrew/duedesk/releases/download/v9.0.0/DueDesk-9.0.0.zip');
  await p.evaluate(() => { __db.docs['meta/release'].version = D.VERSION; __db.tell('meta/release'); }); await p.keyboard.press('Escape'); await wait(p, 300); const t2 = await p.locator('#pane').innerText();
  ok('Claude: when the run writes the same version, About says Up to date at once', /This is the newest version/.test(t2) && await p.locator('#upd-check').count() === 0, t2); await done(p, 'claude-release'); }

await b.close(); console.log(`${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
