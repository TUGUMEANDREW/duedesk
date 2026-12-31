/* Builds what Claude uses, from the sources in this repo, so nothing is kept twice by hand:
   - dist/claude/duedesk-helper.js        the merge rules plus the command line (claude-setup/helper-cli.js)
   - dist/claude/database/*.json          the first documents of a new tracker: settings, procedure, helper
   - app/js/14-procedure.js               the instructions inside "Save a file for Claude" (claude-setup/by-hand.md)
   node tools/build-helper.mjs            writes them;  --check only says whether 14-procedure.js is up to date */
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url'; import { execFileSync } from 'child_process';
const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url))), rd = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8'), out = path.join(ROOT, 'dist/claude');
const js = '/* The text comes from claude-setup/by-hand.md. Change it there, then run: node tools/build-helper.mjs */\nwindow.D.BY_HAND = ' + JSON.stringify(rd('claude-setup/by-hand.md').trim().split('\n'), null, 1) + '.join(\'\\n\');\n', target = path.join(ROOT, 'app/js/14-procedure.js');
if (process.argv.includes('--check')) { const ok = fs.existsSync(target) && fs.readFileSync(target, 'utf8') === js; console.log(ok ? '14-procedure.js is up to date' : '14-procedure.js is old: run node tools/build-helper.mjs'); process.exit(ok ? 0 : 1); }
fs.writeFileSync(target, js);
const V = /D\.VERSION = '([\d.]+)'/.exec(rd('app/js/00-util.js'))[1], short = V.replace(/\.0$/, '');
const helper = '#!/usr/bin/env node\n/* DueDesk helper ' + V + '. Built from app/js/05-merge.js, app/js/06-sync-rules.js and claude-setup/helper-cli.js. */\nconst M = (function () { const module = { exports: {} };\n' + rd('app/js/05-merge.js') + '\nreturn module.exports; })();\nconst Y = (function () { const module = { exports: {} };\n' + rd('app/js/06-sync-rules.js') + '\nreturn module.exports; })()(M);\n' + rd('claude-setup/helper-cli.js');
fs.mkdirSync(path.join(out, 'database'), { recursive: true }); fs.writeFileSync(path.join(out, 'duedesk-helper.js'), helper); execFileSync(process.execPath, ['--check', path.join(out, 'duedesk-helper.js')]);
const doc = (n, d) => { const t = JSON.stringify(d); if (Buffer.byteLength(t) > 250000) throw new Error(n + ' is too large for one document'); fs.writeFileSync(path.join(out, 'database', n + '.json'), t); };
doc('app', { version: short, procedure: 'config/procedure_duedesk', names: 'free', trigger_id: '', cron: '', schedule: '', mailboxes: [], calendars: [] });
doc('procedure_duedesk', { version: V, text: rd('claude-setup/refresh-procedure.md') }); doc('helper_duedesk', { version: V, code: helper });
console.log('built the helper ' + V + ' (' + Math.round(helper.length / 1024) + ' KB), 3 first documents, 14-procedure.js');
