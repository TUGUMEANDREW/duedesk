import { chromium } from '/opt/node22/lib/node_modules/playwright/index.mjs';
const b = await chromium.launch({ channel: 'chrome', args: ['--no-sandbox'] });
let pass=0, fail=0; const ok=(n,c,d)=>{ if(c) pass++; else { fail++; console.log('FAIL',n,d===undefined?'':JSON.stringify(d)); } };
async function open(vp){ const ctx = await b.newContext({ viewport: vp, hasTouch: vp.width<700, isMobile: vp.width<700 });
 const p = await ctx.newPage(); const errs=[]; p.on('pageerror', e=>errs.push(e.message)); p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
 await p.goto('http://127.0.0.1:8765/index.html'); await p.waitForTimeout(900);
 for (let i = 0; i < 5; i++) await p.getByRole('button', { name: 'Continue' }).click();
 await p.getByRole('button', { name: /Explore with sample data/ }).click(); await p.locator('.ob .ckl input').uncheck();
 await p.getByRole('button', { name: 'Open DueDesk' }).click(); await p.waitForTimeout(700); return {p,errs,ctx}; }
const tab = (p)=>p.evaluate(()=>D.ui.tab);
for (const vp of [{width:1400,height:900},{width:390,height:844}]) {
 const tag = vp.width<700?'phone ':'desk '; const {p,errs} = await open(vp);
 // settings: open Appearance from Settings, close with X -> back on Settings
 await p.evaluate(()=>D.go('setup')); await p.waitForTimeout(300);
 await p.locator('.sidx-i[data-sec="look"]').click(); await p.waitForTimeout(400);
 ok(tag+'panel open', await p.locator('#spanel').isVisible());
 ok(tag+'back button visible', await p.locator('#sp-home').isVisible());
 await p.locator('#sp-x').click(); await p.waitForTimeout(400);
 ok(tag+'X returns to settings', (await tab(p))==='setup' && !(await p.locator('#spanel').count()), await tab(p));
 // back button
 await p.locator('.sidx-i[data-sec="type"]').click(); await p.waitForTimeout(400);
 await p.locator('#sp-home').click(); await p.waitForTimeout(400);
 ok(tag+'back returns to settings index', (await tab(p))==='setup' && await p.locator('.sidx').first().isVisible());
 // Esc
 await p.locator('.sidx-i[data-sec="rows"]').click(); await p.waitForTimeout(400);
 await p.locator('#spanel').focus(); await p.keyboard.press('Escape'); await p.waitForTimeout(400);
 ok(tag+'Esc returns to settings', (await tab(p))==='setup', await tab(p));
 // switching sections in panel then back
 await p.locator('.sidx-i[data-sec="look"]').click(); await p.waitForTimeout(300);
 await p.locator('#sp-pick').selectOption('type'); await p.waitForTimeout(300);
 await p.locator('#sp-x').click(); await p.waitForTimeout(300);
 ok(tag+'after switching sections X still returns', (await tab(p))==='setup');
 // full-page section back link
 await p.locator('.sidx-i[data-sec="cats"]').click(); await p.waitForTimeout(300);
 ok(tag+'section back link', await p.locator('#set-home').isVisible());
 await p.locator('#set-home').click(); await p.waitForTimeout(300);
 ok(tag+'section back goes to index', await p.locator('.sidx').first().isVisible());
 // panel opened from Today stays on Today when closed
 await p.evaluate(()=>D.go('today')); await p.waitForTimeout(300);
 await p.evaluate(()=>D.customise()); await p.waitForTimeout(300);
 await p.evaluate(()=>D.closePanel()); await p.waitForTimeout(300);
 ok(tag+'panel from Today closes onto Today', (await tab(p))==='today', await tab(p));
 // alerts: watching tab has Resolve on the row
 await p.evaluate(()=>{ D.prefs.sub.alerts='watching'; D.go('alerts'); }); await p.waitForTimeout(400);
 ok(tag+'watching row has Resolve', await p.locator('#pane .row[data-type="alert"] .ra .btn.pr').first().isVisible());
 const n0 = await p.evaluate(()=>D.store.alerts.filter(a=>a.status==='watching').length);
 await p.locator('#pane .row[data-type="alert"] .ra .btn.pr').first().click(); await p.waitForTimeout(500);
 ok(tag+'Resolve from row works without opening', (await p.evaluate(()=>D.store.alerts.filter(a=>a.status==='watching').length))===n0-1 && !(await p.evaluate(()=>D.ui.sel)));
 await p.evaluate(()=>{ D.prefs.sub.alerts='resolved'; D.render(); }); await p.waitForTimeout(300);
 ok(tag+'resolved row has Reopen', await p.locator('#pane .row[data-type="alert"] .ra .btn', {hasText:'Reopen'}).first().isVisible());
 await p.evaluate(()=>{ D.prefs.sub.alerts='open'; D.render(); }); await p.waitForTimeout(300);
 ok(tag+'open row has Watch and Resolve', await p.locator('#pane .row[data-type="alert"] .ra .btn', {hasText:'Watch'}).first().isVisible() && await p.locator('#pane .row[data-type="alert"] .ra .btn.pr').first().isVisible());
 await p.screenshot({path:(process.env.SHOTS || '/tmp') + '/v-alerts-'+tag.trim()+'.png'});
 // mail rows
 await p.evaluate(()=>D.go('mail')); await p.waitForTimeout(400);
 const mb = p.locator('#pane .row[data-type="mail"] .ra .btn').first();
 ok(tag+'mail row has a Task button', await mb.isVisible());
 await p.screenshot({path:(process.env.SHOTS || '/tmp') + '/v-mail-'+tag.trim()+'.png'});
 // tasks: More on touch only
 await p.evaluate(()=>D.go('tasks')); await p.waitForTimeout(400);
 const tm = await p.locator('#pane .row[data-type="task"] .tmore').first().isVisible();
 ok(tag+'task More button only on touch', vp.width<700 ? tm : !tm);
 if (vp.width<700) { await p.locator('#pane .row[data-type="task"] .tmore').first().click(); await p.waitForTimeout(300); ok(tag+'menu has Snooze', await p.getByRole('menuitem',{name:'Snooze'}).isVisible()); await p.screenshot({path:(process.env.SHOTS || '/tmp') + '/v-tasks-phone.png'}); await p.getByRole('menuitem',{name:'Snooze'}).click(); await p.waitForTimeout(300); ok(tag+'snooze pop opens', await p.getByText('Snooze until').isVisible()); }
 ok(tag+'no errors', errs.length===0, errs);
}
// accounts: first-run step and Settings
{ const ctx = await b.newContext({ viewport: {width:1400,height:900} }); const p = await ctx.newPage(); const errs=[]; p.on('pageerror', e=>errs.push(e.message));
  await p.goto('http://127.0.0.1:8765/index.html'); await p.waitForTimeout(900);
  for (let i = 0; i < 2; i++) await p.getByRole('button', { name: 'Continue' }).click();
  ok('first run asks for accounts', await p.getByText('Which accounts should it follow?').isVisible());
  await p.locator('#ob-acc-personal').fill('me@gmail.com'); await p.locator('#ob-k-slack').click();
  for (let i = 0; i < 3; i++) await p.getByRole('button', { name: 'Continue' }).click();
  await p.locator('.ob .ckl input').uncheck();
  await p.getByRole('button', { name: /Open DueDesk/ }).click(); await p.waitForTimeout(900);
  const acc = await p.evaluate(()=>D.store.ws.accounts);
  ok('first run saved the accounts', acc.length===3 && acc.some(a=>a.id==='personal'&&a.prov==='google'&&a.via==='cloud'&&a.area==='Personal') && acc.some(a=>a.id==='slack'&&a.prov==='slack') && acc.some(a=>a.id==='work'&&a.via==='cloud'&&!a.prov), acc);
  await p.evaluate(()=>D.openSetting('sources')); await p.waitForTimeout(300);
  ok('Accounts section lists them', (await p.locator('.acct').count())===3);
  await p.locator('#acc-add').click(); await p.locator('#acc-k-personal').click(); await p.locator('#acc-addr').fill('second@gmail.com'); await p.locator('#acc-addr').blur(); await p.waitForTimeout(200);
  ok('second Gmail: Claude reads it directly too', await p.locator('.seg[aria-label="How Claude reads it"] button[aria-pressed="true"]').innerText()==='Claude, directly' && await p.locator('#acc-prov').inputValue()==='google');
  await p.locator('#acc-save').click(); await p.waitForTimeout(400);
  ok('how-to-connect opens after adding', await p.getByText('Connect Personal mail 2').isVisible() && (await p.locator('.dlg .acc-steps').innerText()).includes('Add another account'));
  await p.keyboard.press('Escape'); await p.waitForTimeout(200);
  ok('mail rows use the account names', await p.evaluate(()=>D.BOXL.personal2==='Personal mail 2'));
  ok('no password field anywhere', (await p.locator('input[type="password"]').count())===0);
  p.on('dialog', d=>d.accept());
  await p.getByRole('button', { name: 'Remove Personal mail 2' }).click(); await p.waitForTimeout(200);
  const okb = p.locator('.dlg button.dg, .dlg button.pr', { hasText: 'Remove' }); if (await okb.count()) await okb.first().click(); await p.waitForTimeout(400);
  ok('remove works', (await p.locator('.acct').count())===3);
  ok('accounts: no errors', errs.length===0, errs); await ctx.close(); }
console.log(pass+' passed, '+fail+' failed'); await b.close();
