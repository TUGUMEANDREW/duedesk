"""What must hold before a release goes out. Each check stops release.sh with a sentence that says why.
python3 tools/check-release.py versions 3.9.1          one number in every place: phones refuse an update whose code is not higher, and a hosted copy keeps its old files while sw.js names the old one
python3 tools/check-release.py private <zip>           no key, no password and no Google client in the zip
python3 tools/check-release.py for-claude 3.9.1 <zip> [folder]   somebody who sends Claude the link of this repo gets the same as somebody with the zip: for-claude/ is this release, byte for byte"""
import hashlib, json, os, re, sys, zipfile
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
read = lambda f: open(os.path.join(ROOT, f), encoding='utf-8').read()
bad = []

def versions(v):
    a, b, c = (int(x) for x in v.split('.')); short = '%d.%d' % (a, b); news = v if c else short  # a small release has a chapter of its own in the README
    for f, t in (('app/js/00-util.js', "D.VERSION = '%s'" % v), ('app/js/05-merge.js', "M.VERSION = '%s'" % v), ('app/sw.js', "'duedesk-%s'" % v), ('android/proj/apktool.yml', "versionCode: '%d'" % (a * 10000 + b * 100 + c)), ('android/proj/apktool.yml', 'versionName: ' + v),
                 ('android/build.sh', 'V:-' + v), ('guide/lib.py', "VER = '%s'" % v), ('claude-setup/refresh-procedure.md', '# DueDesk collection procedure ' + short), ('README.md', '## What is new in ' + news), ('README.md', '[What is new in %s]' % news)):
        if t not in read(f): bad.append('%s does not say %s' % (f, t))
    for f in ('README.md', 'guide/lib.py', 'tests/pkg-test.mjs', 'LICENSES.txt', 'docs/index.html', 'docs/privacy.html', 'docs/terms.html'):
        bad.extend('%s still says %s' % (f, x) for x in sorted(set(re.findall(r'DueDesk-?\s?\d+\.\d+(?:\.\d+)?(?:\.zip|\.apk)?', read(f)))) if re.search(r'\d+\.\d+(\.\d+)?', x).group(0) not in (v, short))
    if 'DueDesk-%s.zip' % v not in read('README.md'): bad.append('README.md does not say DueDesk-%s.zip' % v)
    # the add-on has a number of its own
    m = json.loads(read('mail-tool/manifest.json'))['version']; lock = json.loads(read('mail-tool/package-lock.json'))
    for f, x in (('mail-tool/package.json', json.loads(read('mail-tool/package.json'))['version']), ('mail-tool/package-lock.json', lock['version']), ('mail-tool/package-lock.json', lock['packages']['']['version']), ('mail-tool/src/index.js', (re.search(r"title: 'DueDesk Mail', version: '([\d.]+)'", read('mail-tool/src/index.js')) or [0, 'nothing'])[1])):
        if x != m: bad.append('%s says %s for DueDesk Mail, and its manifest.json says %s' % (f, x, m))

KEY = re.compile(r'(\.(p12|pfx|jks|keystore|pem|p8|key)|(^|/)(google-client|client_secret)[^/]*\.json|(^|/)key-password[^/]*|(^|/)\.env[^/]*|(^|/)local\.properties|(^|/)mock-real[^/]*|(^|/)[^/]*real[^/]*\.json)$|(^|/)signing/', re.I)
def private(path):
    z = zipfile.ZipFile(path)
    for i in z.infolist():
        if KEY.search(i.filename): bad.append(i.filename + ' is in the zip, and it is private')
        elif not i.is_dir() and re.search(rb'PRIVATE KEY-----|GOCSPX-[\w-]{10}|"client_secret"\s*:\s*"[^"]', z.read(i)): bad.append(i.filename + ' is in the zip and holds a key')

def for_claude(v, path, folder=os.path.join(ROOT, 'for-claude')):
    z = zipfile.ZipFile(path); top = 'DueDesk-%s/Set up with Claude/' % v; want = {i.filename[len(top):]: z.read(i) for i in z.infolist() if i.filename.startswith(top) and not i.is_dir()}
    have = {os.path.relpath(os.path.join(d, f), folder).replace(os.sep, '/'): open(os.path.join(d, f), 'rb').read() for d, _, fs in os.walk(folder) for f in fs}
    if not want: bad.append('%s has no folder %s' % (path, top)); return
    if 'files.txt' not in have: bad.append('for-claude/ has no files.txt. Make it with: python3 tools/pack.py for-claude <the folder "Set up with Claude">'); return
    lines = have.pop('files.txt').decode('utf-8').splitlines()
    if not lines or lines[0] != '# DueDesk ' + v: bad.append('for-claude/files.txt is not of version %s. It begins with: %s' % (v, lines[0] if lines else 'nothing'))
    for f in sorted(set(want) | set(have)):
        if f not in have: bad.append('for-claude/ has no ' + f)
        elif f not in want: bad.append('for-claude/%s is not in the zip' % f)
        elif have[f] != want[f]: bad.append('for-claude/%s is not the same as in the zip' % f)
    if sorted(x for x in lines if not x.startswith('#')) != sorted(hashlib.sha256(d).hexdigest() + '  ' + f for f, d in want.items()): bad.append('the checksums in for-claude/files.txt are not those of the files in the zip')

{'versions': versions, 'private': private, 'for-claude': for_claude}[sys.argv[1]](*sys.argv[2:])
for x in bad: print('STOP: ' + x)
sys.exit(1 if bad else 0)
