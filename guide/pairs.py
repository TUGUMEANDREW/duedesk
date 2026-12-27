import glob, subprocess, shutil, os, sys
from PIL import Image
shutil.rmtree('prev', ignore_errors=True); os.makedirs('prev')
subprocess.run(['pdftoppm', '-r', '72', '-jpeg', 'README.pdf', 'prev/p'], check=True)
fs = sorted(glob.glob('prev/p-*.jpg'))
for k in range(0, len(fs), 2):
    ims = [Image.open(f) for f in fs[k:k + 2]]
    w = sum(i.width for i in ims) + 8; h = max(i.height for i in ims)
    sh = Image.new('RGB', (w, h), (90, 90, 90)); x = 0
    for i in ims: sh.paste(i, (x, 0)); x += i.width + 8
    sh.save('prev/pair%02d.jpg' % (k // 2 + 1), quality=88)
print(len(fs))
