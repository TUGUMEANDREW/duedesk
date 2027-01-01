"""What must hold before a release goes out. Each check stops release.sh with a sentence that says why.
python3 tools/check-release.py versions 3.9.0          one number in every place: phones refuse an update whose code is not higher, and a hosted copy keeps its old files while sw.js names the old one
python3 tools/check-release.py private <zip>           no key, no password and no Google client in the zip"""
import json, os, re, sys, zipfile
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
read = lambda f: open(os.path.join(ROOT, f), encoding='utf-8').read()
bad = []

def versions(v):
    a, b, c = (int(x) for x in v.split('.')); short = '%d.%d' % (a, b)
    for f, t in (('app/js/00-util.js', "D.VERSION = '%s'" % v), ('app/js/05-merge.js', "M.VERSION = '%s'" % v), ('app/sw.js', "'duedesk-%s'" % v), ('android/proj/apktool.yml', "versionCode: '%d'" % (a * 10000 + b * 100 + c)), ('android/proj/apktool.yml', 'versionName: ' + v),
                 ('android/build.sh', 'V:-' + v), ('guide/lib.py', "VER = '%s'" % v), ('claude-setup/refresh-procedure.md', '# DueDesk collection procedure ' + short), ('README.md', '## What is new in ' + short), ('README.md', '[What is new in %s]' % short)):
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

{'versions': versions, 'private': private}[sys.argv[1]](sys.argv[2])
for x in bad: print('STOP: ' + x)
sys.exit(1 if bad else 0)
