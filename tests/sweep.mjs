// sweep.mjs <demo|real> <outdir> <light|dark> <WxH,WxH…> [screens,…]  : one contact sheet per width, plus an overflow and long-line check
import { chromium } from '/opt/node22/lib/node_modules/playwright/index.mjs';
import fs from 'node:fs';
const [mode, out, theme, sizes, only] = process.argv.slice(2);
const SC = { today: "D.go('today')", tasks: "D.prefs.layout='list';D.prefs.sub.tasks='open';D.go('tasks')", waiting: "D.prefs.sub.tasks='waiting';D.go('tasks')", table: "D.prefs.sub.tasks='open';D.prefs.layout='table';D.go('tasks')", board: "D.prefs.layout='board';D.go('tasks')", matrix: "D.prefs.layout='matrix';D.go('tasks')", events: "D.prefs.layout='list';D.prefs.cal='agenda';D.go('events')", month: "D.prefs.cal='month';D.go('events')", mail: "D.go('mail')", alerts: "D.go('alerts')", routines: "D.prefs.sub.routines='routines';D.go('routines')", insights: "D.go('insights')", guide: "D.go('guide')", setup: "D.go('setup')", open: "D.go('tasks');D.open('task',D.store.tasks.find(t=>t.status==='open').id)", panel: "D.ui.sel=null;D.go('today');D.openPanel('look')" };
const names = only ? only.split(',') : Object.keys(SC);
const b = await chromium.launch({ channel: 'chrome', args: ['--no-sandbox'] }); let bad = 0;
for (const size of sizes.split(',')) {
  const [W, H] = size.split('x').map(Number), ctx = await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1, hasTouch: W < 800, isMobile: W < 800 }), p = await ctx.newPage(), errs = [];
  p.on('pageerror', (e) => errs.push('PAGEERROR ' + String(e.stack || e).slice(0, 400))); p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load/.test(m.text())) errs.push('CONSOLE ' + m.text().slice(0, 300)); });
  if (mode === 'real') await p.addInitScript({ path: new globalThis.URL('./mock-real.js', import.meta.url).pathname });
  await p.goto('http://127.0.0.1:8765/index.html'); await p.waitForTimeout(900);
  if (mode === 'demo') { for (let i = 0; i < 5; i++) await p.getByRole('button', { name: 'Continue' }).click(); await p.getByRole('button', { name: /Explore with sample data/ }).click(); await p.getByRole('button', { name: 'Open DueDesk' }).click(); await p.waitForTimeout(900); await p.evaluate(() => { D.endTour(); }); }
  await p.evaluate((t) => { D.savePrefs({ theme: t }); D.applyLook && D.applyLook(); D.renderNow(); }, theme);
  for (const n of names) {
    await p.evaluate(SC[n]); await p.waitForTimeout(420); await p.screenshot({ path: `${out}/${theme}-${W}-${n}.jpg`, type: 'jpeg', quality: 78 });
    const r = await p.evaluate(() => {
      const o = [], vw = innerWidth, seen = new Set(), skip = (e) => { for (let x = e; x && x !== document.body; x = x.parentElement) { const s = getComputedStyle(x); if (/(auto|scroll|hidden|clip)/.test(s.overflowX) && x.id !== 'pane') return true; } return false; };
      if (document.scrollingElement.scrollWidth > vw + 1) o.push('page scrolls sideways ' + document.scrollingElement.scrollWidth); const pane = document.querySelector('#pane'); if (pane && pane.scrollWidth > pane.clientWidth + 1) o.push('pane scrolls sideways ' + pane.scrollWidth + '>' + pane.clientWidth);
      for (const e of document.querySelectorAll('#app *, #peek *, #spanel *')) { const r = e.getBoundingClientRect(); if (!r.width || !r.height || e.closest('svg') || (vw < 800 && e.closest('.side, #side'))) continue; const k = (e.className || e.tagName) + ''; if ((r.right > vw + 1 || r.left < -1) && !skip(e) && !seen.has(k)) { seen.add(k); o.push('off screen: ' + k.slice(0, 40) + ' ' + Math.round(r.left) + '..' + Math.round(r.right)); } if (e.children.length === 0 && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflowX === 'visible' && getComputedStyle(e).display !== 'inline' && !seen.has('t' + k)) { seen.add('t' + k); o.push('text spills: ' + k.slice(0, 40) + ' "' + e.textContent.slice(0, 30) + '"'); } }
      if (vw < 800) { const s = []; for (const e of document.querySelectorAll('#app button, #app a[href], #app input, #app select')) { const r = e.getBoundingClientRect(); if (r.width && r.height && r.top < innerHeight && r.height < 32 && !e.closest('p')) s.push((e.className || e.id || e.textContent.slice(0, 20)) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height)); } if (s.length) o.push('small targets: ' + Array.from(new Set(s)).slice(0, 8).join(' | ')); }
      for (const e of document.querySelectorAll('#pane p, #pane .sum, #spanel p')) { const r = e.getBoundingClientRect(); if (!r.width) continue; const fs = parseFloat(getComputedStyle(e).fontSize), ch = r.width / (fs * 0.47); if (ch > 118 && e.textContent.length > 118) { o.push('long line ~' + Math.round(ch) + ': ' + e.textContent.slice(0, 40)); break; } }
      return o.slice(0, 8);
    });
    if (r.length || errs.length) { bad++; console.log(`${theme} ${W} ${n}: ` + r.concat(errs.splice(0)).join(' ;; ')); }
  }
  await ctx.close();
}
console.log(bad ? bad + ' screens with notes' : 'clean'); await b.close();
