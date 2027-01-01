"""Looks at the finished DueDesk Mail.mcpb: whole, holding the right files, nothing private, and packed without compression.
Some versions of the Claude app stop without a word on a compressed part (github.com/anthropics/claude-code/issues/67865)."""
import json, re, sys, zipfile
z = zipfile.ZipFile(sys.argv[1]); assert z.testzip() is None, 'the file is damaged'
names = {i.filename for i in z.infolist() if not i.is_dir()}
assert names == {'manifest.json', 'package.json', 'icon.png', 'LICENSES.txt', 'server/index.js'}, 'unexpected files: %s' % names
packed = [i.filename for i in z.infolist() if i.compress_type != zipfile.ZIP_STORED]; assert not packed, 'compressed parts: %s' % packed
m = json.loads(z.read('manifest.json')); code = z.read('server/index.js').decode()
assert json.loads(z.read('package.json'))['version'] == m['version'], 'two versions'
assert re.search(r'title:"DueDesk Mail",version:"%s"' % re.escape(m['version']), code), 'the server reports another version'
licences = z.read('LICENSES.txt').decode(); assert all(x in licences for x in ('LICENSE_PDFJS', 'Isaac Z. Schlueter')), 'a licence text is missing'
print('DueDesk Mail %s: whole, not compressed, %d tools' % (m['version'], len(m['tools'])))
