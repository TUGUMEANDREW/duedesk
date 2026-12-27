import shutil, os, re
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
src, dst = os.path.join(ROOT, 'app'), os.path.join(ROOT, 'dist', 'artifact')
os.makedirs(dst, exist_ok=True)
for d in ('css', 'js', 'fonts', 'icons'):
    shutil.rmtree(os.path.join(dst, d), ignore_errors=True)
    shutil.copytree(os.path.join(src, d), os.path.join(dst, d))
for f in ('icons/icon-96.png', 'icons/icon-maskable-512.png'):
    p = os.path.join(dst, f)
    if os.path.exists(p): os.remove(p)
old = open(os.path.join(dst, 'index.html'), encoding='utf-8').read() if os.path.exists(os.path.join(dst, 'index.html')) else '<title>DueDesk: Email and Task Tracker 3.0</title>'
import sys
title = sys.argv[1] if len(sys.argv) > 1 else re.search(r'<title>(.*?)</title>', old).group(1)
html = open(os.path.join(src, 'index.html'), encoding='utf-8').read()
html = '\n'.join(l for l in html.split('\n') if 'rel="manifest"' not in l and 'apple-touch-icon' not in l and 'apple-mobile-web-app' not in l)
html = re.sub(r'<title>.*?</title>', '<title>' + title + '</title>', html)
open(os.path.join(dst, 'index.html'), 'w', encoding='utf-8').write(html)
print('built', title, sum(len(fs) for _, _, fs in os.walk(dst)), 'files')
