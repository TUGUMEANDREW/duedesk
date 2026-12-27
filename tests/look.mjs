// look.mjs <demo|real|empty> <WxH> <outdir> <steps.json>   steps: [{js?, click?, key?, wait?, shot?, full?, clip?}]
import { chromium } from '/opt/node22/lib/node_modules/playwright/index.mjs';
import fs from 'node:fs';
const [mode, size, outdir, stepsFile] = process.argv.slice(2);
const [W, H] = size.split('x').map(Number);
const steps = JSON.parse(fs.readFileSync(stepsFile, 'utf8'));
const b = await chromium.launch({ channel: 'chrome', args: ['--no-sandbox'] });
const ctx = await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1, hasTouch: W < 700, isMobile: W < 700 });
const p = await ctx.newPage(); const errs = [];
p.on('pageerror', (e) => errs.push('PAGEERROR ' + String(e.stack || e).slice(0, 600)));
p.on('response', (r) => { if (r.status() >= 400) errs.push('HTTP ' + r.status() + ' ' + r.url()); });
p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errs.push('CONSOLE ' + m.text().slice(0, 300)); });
if (mode === 'real') await p.addInitScript({ path: new globalThis.URL('./mock-real.js', import.meta.url).pathname });
await p.goto('http://127.0.0.1:8765/index.html'); await p.waitForTimeout(900);
if (mode === 'demo') {
  for (let i = 0; i < 5; i++) await p.getByRole('button', { name: 'Continue' }).click();
  await p.getByRole('button', { name: /Explore with sample data/ }).click();
  await p.getByRole('button', { name: 'Open DueDesk' }).click(); await p.waitForTimeout(1100);
  await p.evaluate(() => { D.endTour(); D.savePrefs({ guideHide: false }); });
}
for (const s of steps) {
  try {
    if (s.js) { const r = await p.evaluate(s.js); if (s.log) console.log(s.log, JSON.stringify(r)); }
    if (s.click) await p.click(s.click, { timeout: 4000 });
    if (s.key) await p.keyboard.press(s.key);
    await p.waitForTimeout(s.wait || 350);
    if (s.shot) await p.screenshot({ path: `${outdir}/${s.shot}.png`, fullPage: false, clip: s.clip });
  } catch (e) { errs.push('STEP ' + JSON.stringify(s).slice(0, 120) + ' :: ' + String(e).slice(0, 300)); }
}
console.log(errs.length ? errs.join('\n') : 'no errors');
await ctx.close(); await b.close();
