"""Puts together the folders a release is made of. release.sh and the tests use the same code, so what is tested is what goes out.
python3 tools/pack.py setup <folder>                  "Set up with Claude" of the zip: the texts of claude-setup/ and what the build wrote into dist/claude/
python3 tools/pack.py for-claude <that folder> [to]   the same files for somebody who sends Claude the link of this repo: for-claude/, with files.txt, which names the version and holds a checksum of each file
python3 tools/pack.py attach <version> <package folder> <zip> <to>   every file to attach to the release on GitHub, in one folder"""
import hashlib, json, os, shutil, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TEXTS = ('START HERE.md', 'refresh-procedure.md', 'by-hand.md', 'example-update.json'); BUILT = ('duedesk-page.html', 'duedesk-helper.js', 'database/app.json', 'database/procedure_duedesk.json', 'database/helper_duedesk.json')
LIST = 'files.txt'

def stop(why): print('STOP: ' + why); sys.exit(1)
def put(src, to):
    if not os.path.isfile(src): stop(src + ' does not exist')
    os.makedirs(os.path.dirname(to), exist_ok=True); shutil.copyfile(src, to)
def files(folder): return sorted(os.path.relpath(os.path.join(d, f), folder).replace(os.sep, '/') for d, _, fs in os.walk(folder) for f in fs)
def fresh(folder, mark):
    """an empty folder; what an earlier build left in it goes, but only when it is ours"""
    if os.path.isdir(folder) and os.listdir(folder):
        if not any(f == mark for f in os.listdir(folder)): stop(folder + ' holds something else, so it was left alone')
        shutil.rmtree(folder)
    os.makedirs(folder, exist_ok=True)

def setup(to):
    fresh(to, 'START HERE.md')
    for f in TEXTS: put(os.path.join(ROOT, 'claude-setup', f), os.path.join(to, f))
    for f in BUILT: put(os.path.join(ROOT, 'dist', 'claude', f), os.path.join(to, f))
    print('%d files in %s' % (len(files(to)), to))

def for_claude(frm, to=os.path.join(ROOT, 'for-claude')):
    have = files(frm); v = json.load(open(os.path.join(frm, 'database', 'procedure_duedesk.json'), encoding='utf-8'))['version']
    if sorted(TEXTS + BUILT) != have: stop('%s does not hold what Claude needs, and nothing else: %s' % (frm, ', '.join(have)))
    fresh(to, LIST)
    for f in have: put(os.path.join(frm, f), os.path.join(to, f))
    with open(os.path.join(to, LIST), 'w', encoding='utf-8', newline='\n') as o:
        o.write('# DueDesk %s\n# The setup folder of this release, for a Claude that was sent the link of the repository. tools/pack.py makes it: do not edit it by hand.\n' % v)
        for f in have: o.write(hashlib.sha256(open(os.path.join(to, f), 'rb').read()).hexdigest() + '  ' + f + '\n')
    print('DueDesk %s: %d files and %s in %s' % (v, len(have), LIST, to))

def attach(v, pkg, zipped, to):
    """The names with the version are what people and the apps have always found there. The names without it never change,
    so a link to releases/latest/download/<name> is right for every release."""
    fresh(to, 'DueDesk.zip'); apk = os.path.join(pkg, 'DueDesk for Android.apk')
    for src, name in ((zipped, 'DueDesk-%s.zip' % v), (zipped, 'DueDesk.zip'), (apk, 'DueDesk-%s.apk' % v), (apk, 'DueDesk.apk'), (os.path.join(pkg, 'DueDesk Mail.mcpb'), 'DueDesk-Mail.mcpb'),
                      (os.path.join(pkg, 'START HERE - DueDesk guide.pdf'), 'DueDesk-guide.pdf')): put(src, os.path.join(to, name))
    print('%d files to attach in %s' % (len(files(to)), to))

if __name__ == '__main__':
    what = {'setup': (setup, 1, 1), 'for-claude': (for_claude, 1, 2), 'attach': (attach, 4, 4)}.get(sys.argv[1] if len(sys.argv) > 1 else '')
    if not what or not what[1] <= len(sys.argv) - 2 <= what[2]: print(__doc__); sys.exit(2)
    what[0](*sys.argv[2:])
