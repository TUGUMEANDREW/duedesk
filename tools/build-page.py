"""One HTML file that holds all of DueDesk: styles, scripts, fonts and icon. Claude publishes it from disk as a page, so it never
has to copy code by hand and no file can be missing. Writes dist/claude/duedesk-page.html, or the path given.  python3 tools/build-page.py [title] [path]"""
import base64, os, re, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); APP = os.path.join(ROOT, 'app')
title = sys.argv[1] if len(sys.argv) > 1 else 'DueDesk'
out = sys.argv[2] if len(sys.argv) > 2 else os.path.join(ROOT, 'dist', 'claude', 'duedesk-page.html')
text = lambda f: open(os.path.join(APP, f), encoding='utf-8').read()
data = lambda f, kind: 'data:' + kind + ';base64,' + base64.b64encode(open(os.path.join(APP, f), 'rb').read()).decode()
html = text('index.html')
# lines that only make sense for a page served from a folder
html = '\n'.join(l for l in html.split('\n') if 'rel="manifest"' not in l and 'apple-touch-icon' not in l and 'apple-mobile-web-app' not in l)
html = re.sub(r'<title>.*?</title>', lambda m: '<title>' + title + '</title>', html)
icon = '<link rel="icon" type="image/png" href="icons/icon-192.png">'; assert icon in html
html = html.replace(icon, '<link rel="icon" id="dd-icon" type="image/png" href="' + data('icons/icon-192.png', 'image/png') + '">')
css = re.sub(r"url\('\.\./(fonts/[^']+)'\)", lambda m: "url('" + data(m.group(1), 'font/woff2') + "')", text('css/app.css')); assert '../' not in css
link = '<link rel="stylesheet" href="css/app.css">'; assert link in html
html = html.replace(link, '<style>\n' + css + '\n</style>')
def script(m):
    js = text(m.group(1)); js = re.sub(r"'icons/icon-(192|512)\.png'", "(document.getElementById('dd-icon') || {}).href", js)
    assert '</script' not in js.lower() and "'icons/" not in js, m.group(1)
    return '<script>\n' + js + '\n</script>'
html, n = re.subn(r'<script src="([^"]+)"></script>', script, html)
assert n == len([f for f in os.listdir(os.path.join(APP, 'js')) if f.endswith('.js')]), 'a script is not in index.html'
os.makedirs(os.path.dirname(out), exist_ok=True); open(out, 'w', encoding='utf-8').write(html)
print('built one page, %d scripts, %.1f MB' % (n, os.path.getsize(out) / 1e6))
