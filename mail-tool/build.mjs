/* Makes the one file a person double-clicks: node build.mjs [folder for the result] */
import { build } from 'esbuild';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url)), work = join(here, 'build'), pkg = join(work, 'pkg'), out = process.argv[2] || work;
rmSync(work, { recursive: true, force: true }); mkdirSync(join(pkg, 'server'), { recursive: true }); mkdirSync(out, { recursive: true });
const r = await build({ entryPoints: [join(here, 'src/index.js')], outfile: join(pkg, 'server/index.js'), bundle: true, platform: 'node', target: 'node20', format: 'esm', minify: true, legalComments: 'none', metafile: true, logLevel: 'warning', loader: { '.node': 'empty' }, external: ['@napi-rs/canvas', 'pdfjs-dist'], banner: { js: "import { createRequire as __cr } from 'node:module'; import { fileURLToPath as __fu } from 'node:url'; import { dirname as __dn } from 'node:path'; const require = __cr(import.meta.url), __filename = __fu(import.meta.url), __dirname = __dn(__filename);" } });

writeFileSync(join(pkg, 'package.json'), JSON.stringify({ name: 'duedesk-mail', version: JSON.parse(readFileSync(join(here, 'manifest.json'), 'utf8')).version, private: true, type: 'module', main: 'server/index.js' }, null, 1) + '\n');

/* the licences of everything that went in, with those of the parts inside a part (unpdf holds pdf.js and its decoders). A part that ships without its text has it in licenses/ here */
const used = new Set(); for (const f of Object.keys(r.metafile.inputs)) { const m = /^(?:.*\/)?node_modules\/((?:@[^/]+\/)?[^/]+)\//.exec(f); if (m) used.add(f.slice(0, f.lastIndexOf('node_modules/' + m[1]) + ('node_modules/' + m[1]).length)); }
const L = [...used].map((d) => { const p = JSON.parse(readFileSync(join(process.cwd(), d, 'package.json'), 'utf8')), at = join(process.cwd(), d), own = readdirSync(at).filter((n) => /^(licen[cs]e|copying)/i.test(n) && !/^licen[cs]es$/i.test(n)).slice(0, 1).map((n) => join(at, n)), kept = join(here, 'licenses', p.name.replace('/', '-') + '.txt'), lic = (own.length ? own : existsSync(kept) ? [kept] : []).concat(['licenses', 'dist/licenses'].map((q) => join(at, q)).filter(existsSync).flatMap((q) => readdirSync(q).map((n) => join(q, n)))); return { name: p.name, version: p.version, licence: typeof p.license === 'string' ? p.license : (p.license && p.license.type) || '', text: lic.map((q) => (/[\\/]dist[\\/]/.test(q) ? '-'.repeat(20) + ' ' + q.split(/[\\/]/).pop() + '\n' : '') + readFileSync(q, 'utf8').trim()).join('\n\n') }; }).sort((a, b) => a.name.localeCompare(b.name));
const bare = L.filter((x) => !x.text).map((x) => x.name); if (bare.length) { console.error('STOP: no licence text for ' + bare.join(', ') + '. Put it in mail-tool/licenses/'); process.exit(1); }
writeFileSync(join(pkg, 'LICENSES.txt'), 'DueDesk Mail is under the MIT licence. It holds these open-source parts:\n\n' + L.map((x) => x.name + ' ' + x.version + ' (' + x.licence + ')').join('\n') + '\n\n' + L.map((x) => '='.repeat(70) + '\n' + x.name + ' ' + x.version + ' (' + x.licence + ')\n\n' + x.text).join('\n\n') + '\n');
cpSync(join(here, 'manifest.json'), join(pkg, 'manifest.json')); if (existsSync(join(here, 'icon.png'))) cpSync(join(here, 'icon.png'), join(pkg, 'icon.png'));
const mcpb = join(here, 'node_modules/@anthropic-ai/mcpb/dist/cli/cli.js'), file = join(out, 'DueDesk Mail.mcpb'); execFileSync(process.execPath, [mcpb, 'validate', join(pkg, 'manifest.json')], { stdio: 'inherit' }); rmSync(file, { force: true }); 
/* packed without compression: some versions of the Claude app stop without a word on a compressed part of 16 KB or more
   (github.com/anthropics/claude-code/issues/67865), and "mcpb pack" always compresses */
execFileSync('zip', ['-0', '-X', '-q', '-r', file, '.'], { cwd: pkg, stdio: 'inherit' }); execFileSync(process.execPath, [mcpb, 'info', file], { stdio: ['ignore', 'ignore', 'inherit'] });
console.log(file + ': ' + L.length + ' open-source parts, licences ' + [...new Set(L.map((x) => x.licence))].join(', '));
