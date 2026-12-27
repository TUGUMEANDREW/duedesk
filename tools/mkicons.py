"""DueDesk icons: a white card with a tick cut out of it and an amber "due" dot at its corner, on the sidebar blue.
python3 mkicons.py <web icons folder> [<android res folder>] [<windows .ico path>]
The shapes match D.logo in app/js/00-util.js (a 32 unit box)."""
from PIL import Image, ImageDraw
import sys, os

S = 2048                                   # draw large, then scale down for smooth edges
SLAB = (24, 61, 170, 255)                  # the sidebar blue
CARD = (255, 255, 255, 255)
AMBER = (242, 178, 62, 255)
BOX = (3.5, 2.5, 29.5, 28.5)               # bounding box of the mark


def mark(size, frac):
    """The mark alone on a transparent size x size canvas; the mark is frac of the canvas tall."""
    k = frac * size / (BOX[3] - BOX[1])
    ox = size / 2 - k * (BOX[0] + BOX[2]) / 2
    oy = size / 2 - k * (BOX[1] + BOX[3]) / 2
    P = lambda x, y: (ox + k * x, oy + k * y)
    card = Image.new('L', (size, size), 0)
    d = ImageDraw.Draw(card)
    d.rounded_rectangle([*P(3.5, 7.5), *P(24.5, 28.5)], radius=k * 5.5, fill=255)
    d.ellipse([*P(24.5 - 7.4, 7.5 - 7.4), *P(24.5 + 7.4, 7.5 + 7.4)], fill=0)       # the gap round the dot
    w = k * 3.3
    pts = [P(8.7, 18.3), P(12.6, 22.2), P(19.8, 14.7)]
    d.line(pts, fill=0, width=int(w), joint='curve')                                   # the tick, cut out
    for x, y in (pts[0], pts[2]):
        d.ellipse([x - w / 2, y - w / 2, x + w / 2, y + w / 2], fill=0)
    img = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    img.paste(Image.new('RGBA', (size, size), CARD), (0, 0), card)
    ImageDraw.Draw(img).ellipse([*P(19.5, 2.5), *P(29.5, 12.5)], fill=AMBER)
    return img


def tile(frac, radius):
    img = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    if radius:
        d.rounded_rectangle([0, 0, S - 1, S - 1], radius=int(S * radius), fill=SLAB)
    else:
        d.rectangle([0, 0, S, S], fill=SLAB)
    img.alpha_composite(mark(S, frac))
    return img


out = sys.argv[1]
os.makedirs(out, exist_ok=True)
base = tile(0.58, 0.225)
for n in (512, 192, 96):
    base.resize((n, n), Image.LANCZOS).save(os.path.join(out, 'icon-%d.png' % n))
tile(0.46, 0).resize((512, 512), Image.LANCZOS).save(os.path.join(out, 'icon-maskable-512.png'))

if len(sys.argv) > 2 and sys.argv[2] != '-':   # Android launcher icons
    res = sys.argv[2]
    legacy = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    m = int(S * 0.04)
    legacy.alpha_composite(tile(0.58, 0.225).resize((S - 2 * m, S - 2 * m), Image.LANCZOS), (m, m))
    fg = mark(S, 0.34)                     # adaptive icon: 108dp canvas, only the middle 66dp is always visible
    for name, px in (('mdpi', 48), ('hdpi', 72), ('xhdpi', 96), ('xxhdpi', 144), ('xxxhdpi', 192)):
        os.makedirs(os.path.join(res, 'mipmap-' + name), exist_ok=True)
        legacy.resize((px, px), Image.LANCZOS).save(os.path.join(res, 'mipmap-' + name, 'ic_launcher.png'))
        f = px * 108 // 48
        fg.resize((f, f), Image.LANCZOS).save(os.path.join(res, 'mipmap-' + name, 'ic_launcher_foreground.png'))

if len(sys.argv) > 3:                      # Windows shortcut icon
    tile(0.58, 0.225).resize((256, 256), Image.LANCZOS).save(sys.argv[3], sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])
print('ok')
