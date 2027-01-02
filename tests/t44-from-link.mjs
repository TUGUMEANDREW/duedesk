/* Setup from the link of this repository. Somebody sends Claude one sentence with the link; Claude reads "For Claude" in README.md and runs the commands there.
   This test takes those very commands out of README.md, puts the address of a small server of its own in place of GitHub's, and runs them with bash.
   Build first (node tools/build-helper.mjs, python3 tools/build-page.py), then: node tests/t44-from-link.mjs
   ZIP=<DueDesk-….zip>      compare with that zip, as release.sh does. Without it the test puts the setup folder together itself and zips it
   FOLDER=<for-claude>      serve this folder. Without it the test makes one from the setup folder
   LINK=<https://…/for-claude>   fetch from there instead, such as the real address of a pushed branch. What comes is compared with ZIP, or else with for-claude/ here */
import fs from 'fs'; import os from 'os'; import path from 'path'; import http from 'http'; import { createHash } from 'crypto'; import { execFile, execFileSync } from 'child_process'; import { fileURLToPath } from 'url';
const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url))), rd = (...f) => fs.readFileSync(path.join(...f), 'utf8'), { ZIP, FOLDER, LINK } = process.env; let pass = 0, fail = 0;
const ok = (n, c, d) => { if (c) pass++; else { fail++; console.log('FAIL', n, d === undefined ? '' : String(typeof d === 'string' ? d : JSON.stringify(d)).slice(0, 1500)); } };
const S = fs.mkdtempSync(path.join(os.tmpdir(), 'duedesk link ')), py = (...a) => execFileSync('python3', a, { encoding: 'utf8' }); process.on('exit', () => fs.rmSync(S, { recursive: true, force: true }));
const list = (d) => fs.readdirSync(d, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => path.relative(d, path.join(e.parentPath || e.path, e.name))).sort(), sum = (b) => createHash('sha256').update(b).digest('hex');
/* what is different between two folders, as a list of names */
const diff = (a, b) => [...new Set(list(a).concat(list(b)))].filter((f) => !fs.existsSync(path.join(a, f)) || !fs.existsSync(path.join(b, f)) || !fs.readFileSync(path.join(a, f)).equals(fs.readFileSync(path.join(b, f))));

/* ---------- a built zip, and the folder for the link ---------- */
const V = /D\.VERSION = '([\d.]+)'/.exec(rd(ROOT, 'app/js/00-util.js'))[1], SETUP = 'DueDesk-' + V + '/Set up with Claude'; let zip = ZIP && path.resolve(ZIP);
if (!zip) { py(path.join(ROOT, 'tools/pack.py'), 'setup', path.join(S, 'made', SETUP)); zip = path.join(S, 'made', 'DueDesk-' + V + '.zip'); execFileSync('zip', ['-r', '-X', '-q', zip, 'DueDesk-' + V], { cwd: path.join(S, 'made') }); }
fs.mkdirSync(path.join(S, 'unzipped')); execFileSync('unzip', ['-q', zip, 'DueDesk-' + V + '/Set up with Claude/*', '-d', path.join(S, 'unzipped')]); const fromZip = path.join(S, 'unzipped', SETUP);
const served = FOLDER ? path.resolve(FOLDER) : path.join(S, 'for-claude'); if (!FOLDER) py(path.join(ROOT, 'tools/pack.py'), 'for-claude', fromZip, served);

/* the check that stops a release */
{ const check = (v, d) => { try { return [0, py(path.join(ROOT, 'tools/check-release.py'), 'for-claude', v, zip, d)]; } catch (e) { return [e.status, e.stdout]; } }, copy = () => { const d = path.join(S, 'bad'); fs.rmSync(d, { recursive: true, force: true }); fs.cpSync(served, d, { recursive: true }); return d; }; let r = check(V, served), d;
  ok('the release check takes a folder that is the same as in the zip', r[0] === 0 && !r[1], r);
  d = copy(); fs.writeFileSync(path.join(d, 'files.txt'), rd(d, 'files.txt').replace('# DueDesk ' + V, '# DueDesk 1.0.0')); r = check(V, d); ok('it stops a folder of another version', r[0] === 1 && /is not of version/.test(r[1]), r);
  d = copy(); fs.appendFileSync(path.join(d, 'START HERE.md'), ' '); r = check(V, d); ok('it stops a file that was changed by hand', r[0] === 1 && /START HERE\.md is not the same/.test(r[1]), r);
  d = copy(); fs.rmSync(path.join(d, 'database/app.json')); r = check(V, d); ok('it stops a file that is missing', r[0] === 1 && /has no database\/app\.json/.test(r[1]), r);
  d = copy(); fs.writeFileSync(path.join(d, 'old.js'), 'x'); r = check(V, d); ok('it stops a file that is too many', r[0] === 1 && /old\.js is not in the zip/.test(r[1]), r);
  d = copy(); fs.writeFileSync(path.join(d, 'files.txt'), rd(d, 'files.txt').replace(/^[0-9a-f]{8}/m, '00000000')); r = check(V, d); ok('it stops a wrong checksum', r[0] === 1 && /checksums/.test(r[1]), r);
  r = check(V, path.join(S, 'nothing here')); ok('it stops when there is no folder at all', r[0] === 1 && /no files\.txt/.test(r[1]), r); }
{ const again = path.join(S, 'again'); py(path.join(ROOT, 'tools/pack.py'), 'for-claude', fromZip, again); const one = list(again).join(); fs.writeFileSync(path.join(again, 'left over.js'), 'x'); py(path.join(ROOT, 'tools/pack.py'), 'for-claude', fromZip, again); ok('made again, the folder holds the same and nothing left over', list(again).join() === one && !diff(again, served).length, diff(again, served));
  const mine = path.join(S, 'mine'); fs.mkdirSync(mine); fs.writeFileSync(path.join(mine, 'my.txt'), 'x'); let why = ''; try { py(path.join(ROOT, 'tools/pack.py'), 'for-claude', fromZip, mine); } catch (e) { why = e.stdout; } ok('a folder that holds something else is left alone', /left alone/.test(why) && list(mine).join() === 'my.txt', why); }

/* ---------- what README.md says ---------- */
const README = rd(ROOT, 'README.md'), part = (h) => { const i = README.indexOf('\n## ' + h + '\n'); return README.slice(i, README.indexOf('\n## ', i + 5)); }, CL = part('For Claude'), SET = part('Set it up'), START = rd(ROOT, 'claude-setup/START HERE.md');
const REPO = 'https://github.com/tugumeandrew/duedesk', RAW = 'https://raw.githubusercontent.com/tugumeandrew/duedesk/main/for-claude', LATEST = REPO + '/releases/latest/download', cmds = [...CL.matchAll(/```bash\n([\s\S]*?)```/g)].map((m) => m[1]), say = [...SET.matchAll(/```\n\s*(.+)\n\s*```/g)].map((m) => m[1].trim());
ok('two sets of commands: from the folder, and from the zip', cmds.length === 2 && cmds[0].includes('from=' + RAW + '\n') && cmds[1].includes(LATEST + '/DueDesk.zip'), cmds); ok('two sentences to send: to set up, and to update', say.length === 2 && /^Set up DueDesk for me and make its scheduled task: /.test(say[0]) && /^Update my DueDesk: /.test(say[1]), say);
ok('each is one sentence with the link, and nothing sticks to the link', say.every((x) => x.split(REPO + ' ').length === 2 && !/[.!?]\s/.test(x) && /"For Claude"\.$/.test(x)), say); ok('the sentence names a heading that is there', README.includes('\n## For Claude\n') && README.indexOf('\n## For Claude\n') < README.indexOf('\n## What is new'));
{ const q = /> (This chat cannot set up DueDesk\..*)/.exec(CL); ok('the answer of a chat that cannot do it is the one in START HERE', q && START.includes(q[1]), q && q[1]); }
{ const names = ['DueDesk.zip', 'DueDesk.apk', 'DueDesk-Mail.mcpb', 'DueDesk-guide.pdf'], used = [...(README + START + rd(ROOT, 'claude-setup/refresh-procedure.md')).matchAll(/releases\/latest\/download\/([\w.-]*\w)/g)].map((m) => m[1]); ok('a download link names a file that every release has', used.length > 5 && used.every((x) => names.includes(x)) && names.every((x) => used.includes(x)), used); }

/* ---------- a server that stands in for raw.githubusercontent.com and for the releases ---------- */
let wrong = {}; const asked = [];
const srv = http.createServer((q, a) => { const name = decodeURIComponent(q.url.slice(1)); asked.push(name); const to = (code, body) => { a.writeHead(code, { 'content-type': 'text/plain; charset=utf-8', 'content-length': Buffer.byteLength(body) }); a.end(body); }; if (name === 'DueDesk.zip') return wrong.zip ? to(404, 'Not Found') : to(200, fs.readFileSync(zip));
  const f = path.join(served, name.replace(/^for-claude\//, '')); if (!name.startsWith('for-claude/') || name.includes('..') || !fs.existsSync(f) || wrong.all) return to(404, '404: Not Found'); const b = fs.readFileSync(f), w = wrong[name.slice(11)]; return w === 'gone' ? to(404, '404: Not Found') : to(200, w ? w(b) : b); });
await new Promise((r) => srv.listen(0, '127.0.0.1', r)); const HERE = 'http://127.0.0.1:' + srv.address().port;
const run = (cmd, cwd) => { fs.mkdirSync(cwd, { recursive: true }); return new Promise((r) => execFile('bash', ['-c', cmd], { cwd, encoding: 'utf8', maxBuffer: 1e7 }, (e, out, err) => r({ code: e ? e.code : 0, out, err }))); };
const fetchFrom = (base) => cmds[0].split(RAW).join(base), fetchZip = cmds[1].split(LATEST).join(HERE), goods = (d) => fs.readdirSync(path.join(d, 'duedesk/for-claude'));

/* ---------- the commands, as they stand ---------- */
const work = path.join(S, 'a working folder'), got = path.join(work, 'duedesk/for-claude'), r = await run(fetchFrom(LINK ? LINK.replace(/\/+$/, '') : HERE + '/for-claude'), work), lines = r.out.trim().split('\n');
ok('the commands work' + (LINK ? ' with ' + LINK : ''), r.code === 0 && !r.err, r); ok('every file is checked and OK', lines.length === list(fromZip).length && lines.every((x) => / ?OK$/.test(x)), r.out); ok('also the file with a space in its name', lines.includes('START HERE.md: OK') && fs.existsSync(path.join(got, 'START HERE.md')), r.out);
if (!LINK) ok('the space goes over the wire as %20, and nothing is asked for twice', asked.length === list(fromZip).length + 1 && new Set(asked).size === asked.length, asked);
if (r.code === 0) {
  const with0 = LINK && !ZIP && fs.existsSync(path.join(ROOT, 'for-claude')) ? path.join(ROOT, 'for-claude') : fromZip, d = diff(got, with0).filter((f) => f !== 'files.txt'); ok('what came is byte for byte the folder ' + (with0 === fromZip ? '"Set up with Claude" of the zip' : 'for-claude/ here'), !d.length && list(got).length > 5, d);
  const first = rd(got, 'files.txt').split('\n')[0], helper = execFileSync(process.execPath, ['duedesk-helper.js', 'version'], { cwd: got, encoding: 'utf8' }).trim(); ok('the first line of files.txt names the version', /^# DueDesk \d+\.\d+\.\d+$/.test(first) && (LINK || first === '# DueDesk ' + V), first); ok('and it is the version of the helper in it', helper === 'DueDesk helper ' + first.slice(10), helper);

  /* Part 1, step 7 of START HERE.md as it came: the first documents, with made-up values */
  const line = (/`(node duedesk-helper\.js seed [^`]+)`/.exec(rd(got, 'START HERE.md')) || [])[1] || '', P = { link: 'https://claude.ai/artifact/AbCdEf123456', trig: 'trig_01MadeUpForTheTest', chat: 'https://claude.ai/code/project/made-up' };
  const s = await run(line.replace('"NAMES"', '"Gmail, Google Calendar"').replace('--link LINK', '--link ' + P.link).replace('TASK_ID', P.trig).replace('CHAT', P.chat), got), out = path.join(got, '../first'), made = fs.existsSync(out) ? list(out).filter((f) => /^batch-\d+\.json$/.test(f)) : [];
  ok('the seed command of START HERE.md works in the folder', line && s.code === 0 && /To write, in order: /.test(s.out) && made.length, [line, s]); const w = {}; for (const f of made) for (const x of JSON.parse(rd(out, f))) w[x.path] = JSON.parse(rd(x.file_path)); const app = w['config/app'] || {};
  ok('it makes the three first documents', Object.keys(w).sort().join() === 'config/app,config/helper_duedesk,config/procedure_duedesk', Object.keys(w)); ok('with the link, the task, the chat and the connectors', app.link === P.link && app.trigger_id === P.trig && app.chat_url === P.chat && JSON.stringify(app.connectors) === '["Gmail","Google Calendar"]', app);
  ok('the procedure and the helper in them are the files of the folder', w['config/procedure_duedesk'] && w['config/procedure_duedesk'].text === rd(got, 'refresh-procedure.md') && w['config/helper_duedesk'].code === rd(got, 'duedesk-helper.js')); }

/* ---------- when something is wrong ---------- */
const bad = async (n, w, test) => { wrong = w; const d = path.join(S, 'bad ' + n), x = await run(fetchFrom(HERE + '/for-claude'), d); wrong = {}; ok(n + ': the commands say that it went wrong', x.code !== 0, x); ok(n + ': it names the file', test(x, d), x); return [d, x]; };
await bad('a missing file', { 'duedesk-helper.js': 'gone' }, (x) => /duedesk-helper\.js: FAILED/.test(x.out) && /404/.test(x.err) && /START HERE\.md: OK/.test(x.out)); await bad('a missing file with a space', { 'START HERE.md': 'gone' }, (x) => /START HERE\.md: FAILED/.test(x.out));
const [half] = await bad('a page that was cut off', { 'duedesk-page.html': (b) => b.subarray(0, b.length >> 1) }, (x) => /duedesk-page\.html: FAILED/.test(x.out)); await bad('one letter changed', { 'database/procedure_duedesk.json': (b) => { const c = Buffer.from(b); c[500] ^= 1; return c; } }, (x) => /procedure_duedesk\.json: FAILED/.test(x.out));
await bad('no list', { 'files.txt': 'gone' }, (x, d) => /404/.test(x.err) && !x.out && !goods(d).length); await bad('a web page in place of the list', { 'files.txt': () => Buffer.from('<html><body>Sign in</body></html>\n') }, (x, d) => /no properly formatted/.test(x.err) && goods(d).join() === 'files.txt'); await bad('nothing there at all', { all: 1 }, (x) => /404/.test(x.err));
{ const x = await run(fetchFrom(HERE + '/for-claude'), half); ok('the same commands once more put it right', x.code === 0 && !diff(path.join(half, 'duedesk/for-claude'), served).length, x); wrong = { 'files.txt': 'gone' }; const y = await run(fetchFrom(HERE + '/for-claude'), half); wrong = {}; ok('files of an earlier time do not pass for new ones when GitHub is gone', y.code !== 0 && !/OK/.test(y.out), y); }

/* ---------- the second way: the zip of the latest release ---------- */
{ const d = path.join(S, 'by zip'), x = await run(fetchZip, d), at = path.join(d, 'duedesk', SETUP); ok('the zip comes and opens', x.code === 0 && fs.existsSync(path.join(at, 'START HERE.md')), x); ok('with the same files', fs.existsSync(at) && !diff(at, fromZip).length); const y = await run(fetchZip, d); ok('and it does not stop to ask when it is there already', y.code === 0, y); ok('START HERE is where README.md says', CL.includes('`duedesk/DueDesk-<version>/Set up with Claude/`')); wrong = { zip: 1 }; const z = await run(fetchZip, path.join(S, 'no zip')); wrong = {}; ok('no zip: the commands say so', z.code !== 0 && /404/.test(z.err), z); }
srv.close(); console.log('t44: ' + pass + ' passed, ' + fail + ' failed' + (LINK ? ' (fetched from ' + LINK + ')' : '')); process.exit(fail ? 1 : 0);
