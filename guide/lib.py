"""Layout helpers for the DueDesk guide. Everything is drawn on a ReportLab canvas, top-down, in points."""
import os, re, json
from reportlab.lib.pagesizes import A4
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfbase.pdfmetrics import registerFontFamily, stringWidth
from reportlab.platypus import Paragraph
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.colors import HexColor, Color, white
from reportlab.lib.utils import ImageReader
from PIL import Image

W, H = A4
M = 46
CW = W - 2 * M
HERE = os.path.dirname(os.path.abspath(__file__)) + '/'
ROOT = os.path.dirname(HERE.rstrip('/')) + '/'
FONTS = HERE + 'fonts/'
SH = HERE + 'shots/'
TMP = HERE + 'tmp/'
VER = '3.9.1'
APK = os.environ.get('APK', ROOT + 'android/build/DueDesk-' + VER + '.apk')
os.makedirs(TMP, exist_ok=True)

for name, f in {
    'Sans': 'figtree-400', 'SansM': 'figtree-500', 'SansB': 'figtree-600', 'SansI': 'figtree-400', 'Cond': 'figtree-600', 'CondB': 'figtree-700',
    'Mono': 'ibm-plex-mono-latin-400-normal', 'MonoM': 'ibm-plex-mono-latin-500-normal', 'Serif': 'figtree-700', 'SerifB': 'figtree-800'}.items():
    pdfmetrics.registerFont(TTFont(name, FONTS + f + '.ttf'))
registerFontFamily('Sans', normal='Sans', bold='SansB', italic='SansI', boldItalic='SansB')

SLAB, ACC, INK, INK2, INK3, INK4 = HexColor('#183DAA'), HexColor('#1D4ED8'), HexColor('#0F1E45'), HexColor('#33405F'), HexColor('#566285'), HexColor('#8791AD')
RULE, PAPER, WASH, WASH2, SURF = HexColor('#D5DCEE'), HexColor('#F6F8FD'), HexColor('#EEF2FB'), HexColor('#E1E8F7'), HexColor('#FFFFFF')
STONE_AMBER = HexColor('#F2B23E')
MK = json.load(open(SH + 'marks.json')) if os.path.exists(SH + 'marks.json') else {}
# the sentences people send, the same as in README.md and in the app (tests/t24-guide-buttons.mjs compares them)
REPO = 'https://github.com/tugumeandrew/duedesk'
ASK = ': read the README at ' + REPO + ' and do what it says under "For Claude".'
SAY = 'Set up DueDesk for me and make its scheduled task' + ASK
SAY_ZIP = 'Set up DueDesk for me from this zip, and make its scheduled task.'
UPDATE = 'Update my DueDesk' + ASK
UPDATE_ZIP = 'Update my DueDesk from this zip.'
# the addresses that always give the newest file (tools/pack.py gives the files these names)
ZIP, APP, ADDON, GUIDE = (REPO + '/releases/latest/download/' + n for n in ('DueDesk.zip', 'DueDesk.apk', 'DueDesk-Mail.mcpb', 'DueDesk-guide.pdf'))
# the two marks: whether somebody has used a way to install on a phone, a computer or a Claude account of their own
TRIED, NOT_YET = 'Tried on a real device', 'Not yet tried on a real device'
PG = {k: i + 2 for i, k in enumerate(('contents', 'start', 'claude', 'mail', 'pcmail', 'pchelp', 'collect', 'fix', 'windows', 'android', 'link', 'other', 'first', 'accounts', 'today', 'score', 'tasks', 'open', 'layouts', 'screens', 'routines', 'phone', 'yours', 'looks', 'workspace', 'settings', 'keys', 'backup', 'help'))}
TEAL, PLUM, RUST, FOREST, AMBER, RED = HexColor('#0F766E'), HexColor('#7A2E8E'), HexColor('#B4441B'), HexColor('#1F7A3D'), HexColor('#B45309'), HexColor('#C2261F')
TINT = {SLAB: HexColor('#EAEFFB'), ACC: HexColor('#EAEFFB'), TEAL: HexColor('#E3F3F1'), PLUM: HexColor('#F3E8F6'), RUST: HexColor('#FBEBE3'), FOREST: HexColor('#E6F3EA'), AMBER: HexColor('#FCF1DF'), INK: WASH}

def style(font='Sans', size=10, lead=14.6, color=INK2, **kw):
    return ParagraphStyle('s', fontName=font, fontSize=size, leading=lead, textColor=color, **kw)

ST = {
    'body': style(), 'lede': style(size=11.6, lead=17.4), 'small': style(size=8.7, lead=12.2, color=INK3),
    'h1': style('SerifB', 26, 30, INK), 'h2': style('SansB', 12.6, 16.5, INK), 'steph': style('SansB', 10.8, 14.6, INK),
    'cap': style(size=8.9, lead=12.4, color=INK3), 'capb': style('SansB', 9.4, 12.8, INK), 'mono': style('Mono', 8.8, 12.6, INK),
    'cell': style(size=9.2, lead=12.8), 'cellb': style('SansB', 9.2, 12.8, INK), 'white': style(size=10.4, lead=15, color=white),
}

SPILL = []   # text that ran into the page foot: build.py stops on it
TITLES = {}  # page number: (chapter, title, colour), noted while the pages are drawn. build.py draws them twice, so the contents page is always right
NOW = {}

def linked(text):
    """Every "page 12" in running text is a link to that page."""
    return re.sub(r'\b([Pp]age) (\d+)\b', r'<a href="#p\2" color="#1D4ED8">\1 \2</a>', text)

def P(c, text, x, y, w, st='body'):
    """Draw a paragraph whose top edge is at y. Returns the y of its bottom edge."""
    p = Paragraph(linked(text), ST[st] if isinstance(st, str) else st)
    _, ph = p.wrap(w, 10000)
    if y - ph < 38: SPILL.append((c.getPageNumber(), round(y - ph), text[:60]))
    p.drawOn(c, x, y - ph)
    return y - ph

def ph(text, w, st='body'):
    p = Paragraph(text, ST[st] if isinstance(st, str) else st)
    return p.wrap(w, 10000)[1]

def caps(c, text, x, y, size=7.4, color=INK3, font='CondB', track=0.9, right=False):
    text = text.upper()
    if right:
        x -= stringWidth(text, font, size) + track * (len(text) - 1)
    c.saveState()   # letter spacing is part of the graphics state: keep it from leaking into later text
    t = c.beginText(x, y)
    t.setFont(font, size); t.setCharSpace(track); t.setFillColor(color); t.textOut(text)
    c.drawText(t)
    c.restoreState()

def txt(c, text, x, y, font='Sans', size=10, color=INK2, align='l'):
    c.setFont(font, size); c.setFillColor(color)
    (c.drawString if align == 'l' else c.drawCentredString if align == 'c' else c.drawRightString)(x, y, text)

def box(c, x, ytop, w, h, fill=SURF, stroke=RULE, r=6, lw=0.7):
    c.setLineWidth(lw)
    if fill is not None: c.setFillColor(fill)
    if stroke is not None: c.setStrokeColor(stroke)
    c.roundRect(x, ytop - h, w, h, r, stroke=1 if stroke is not None else 0, fill=1 if fill is not None else 0)

def rule(c, x, y, w, color=RULE, lw=0.7):
    c.setStrokeColor(color); c.setLineWidth(lw); c.line(x, y, x + w, y)

def prep(name, crop=None, maxw=1500, q=90):
    im = Image.open(SH + name + '.png').convert('RGB')
    if crop:
        x0, y0, x1, y1 = crop
        im = im.crop((int(x0 * im.width), int(y0 * im.height), int(x1 * im.width), int(y1 * im.height)))
    if im.width > maxw:
        im = im.resize((maxw, round(im.height * maxw / im.width)), Image.LANCZOS)
    out = TMP + name + ('-' + '_'.join(str(v) for v in crop) if crop else '') + '.jpg'
    im.save(out, quality=q, subsampling=0)
    return out, im.width, im.height

def shot(c, name, x, ytop, w, crop=None, r=5, shadow=True, maxw=1500):
    """Place a screenshot (rounded, hairline, soft shadow). Returns its height."""
    path, iw, ih = prep(name, crop, maxw)
    h = w * ih / iw
    if shadow:
        for i in range(1, 5):
            c.setFillColor(Color(0.07, 0.1, 0.17, alpha=0.028))
            c.roundRect(x - i, ytop - h - i - 1.5, w + 2 * i, h + 2 * i, r + i, stroke=0, fill=1)
        c.setFillAlpha(1)
    c.saveState()
    p = c.beginPath(); p.roundRect(x, ytop - h, w, h, r); c.clipPath(p, stroke=0, fill=0)
    c.drawImage(ImageReader(path), x, ytop - h, w, h)
    c.restoreState()
    c.setStrokeColor(HexColor('#C9D0DE')); c.setLineWidth(0.6); c.roundRect(x, ytop - h, w, h, r, stroke=1, fill=0)
    return h

def marker(c, x, y, n, color=RED, r=7.6):
    c.setFillColor(white); c.circle(x, y, r + 1.6, stroke=0, fill=1)
    c.setFillColor(color); c.circle(x, y, r, stroke=0, fill=1)
    txt(c, str(n), x, y - 2.9, 'SansB', 8.2, white, 'c')

def arrow(c, x0, y0, x1, y1, color=INK3, lw=1.2, head=5):
    import math
    c.setStrokeColor(color); c.setFillColor(color); c.setLineWidth(lw); c.setLineCap(1)
    c.line(x0, y0, x1, y1)
    a = math.atan2(y1 - y0, x1 - x0)
    p = c.beginPath(); p.moveTo(x1, y1)
    p.lineTo(x1 - head * math.cos(a - 0.45), y1 - head * math.sin(a - 0.45))
    p.lineTo(x1 - head * math.cos(a + 0.45), y1 - head * math.sin(a + 0.45)); p.close()
    c.drawPath(p, stroke=0, fill=1)

def tick(c, x, y, s=4, color=white, lw=1.4):
    c.setStrokeColor(color); c.setLineWidth(lw); c.setLineCap(1); c.setLineJoin(1)
    p = c.beginPath(); p.moveTo(x - s, y); p.lineTo(x - s * 0.25, y - s * 0.7); p.lineTo(x + s, y + s * 0.75)
    c.drawPath(p, stroke=1, fill=0)

def keycap(c, text, x, y, size=8.6):
    """A key drawn at baseline y. Returns its width."""
    w = stringWidth(text, 'MonoM', size) + 11
    c.setFillColor(SURF); c.setStrokeColor(HexColor('#B9C2D3')); c.setLineWidth(0.7)
    c.roundRect(x, y - 4.6, w, 15.4, 3, stroke=1, fill=1)
    c.setStrokeColor(HexColor('#B9C2D3')); c.setLineWidth(1.3); c.line(x + 2.5, y - 4.6, x + w - 2.5, y - 4.6)
    txt(c, text, x + 5.5, y, 'MonoM', size, INK)
    return w

def pill(c, text, x, y, fill, color, font='SansM', size=8.4, padx=7):
    w = stringWidth(text, font, size) + 2 * padx
    c.setFillColor(fill); c.roundRect(x, y - 4.4, w, 14.6, 7.3, stroke=0, fill=1)
    txt(c, text, x + padx, y, font, size, color)
    return w

def url(address, show='', size=8.6, color='#1D4ED8'):
    """An address in running text that can be clicked."""
    return '<font name="MonoM" size="%s"><a href="%s" color="%s">%s</a></font>' % (size, address, color, show or address.split('//')[1])

def address(c, x, ytop, w, label, link, color, size=8.2):
    """A download address in a strip: to click, or to type, so it stays on one line. Returns the y below it."""
    show = link.split('//')[1]; lw = stringWidth(label, 'SansB', 8.8); k = min(size, (w - lw - 30) / stringWidth(show, 'MonoM', 1))
    if k < 6: raise SystemExit('no room for the address ' + show)
    box(c, x, ytop, w, 20, SURF, color, 5, 0.9); txt(c, label, x + 10, ytop - 13.2, 'SansB', 8.8, color); txt(c, show, x + 20 + lw, ytop - 13, 'MonoM', k, ACC)
    c.linkURL(link, (x, ytop - 20, x + w, ytop)); return ytop - 20

def mark(c, tried, x, y, right=False, size=7.2):
    """One of the two marks, at baseline y. Returns its width."""
    text = TRIED if tried else NOT_YET; w = stringWidth(text, 'SansB', size) + 20
    if right: x -= w
    fill, col = (HexColor('#DDF1E3'), FOREST) if tried else (HexColor('#FBEBCF'), HexColor('#8A4B06'))
    c.setFillColor(fill); c.roundRect(x, y - 4, w, 13.4, 6.7, stroke=0, fill=1)
    if tried: tick(c, x + 9, y + 2.6, 2.8, col, 1.3)
    else: c.setStrokeColor(col); c.setLineWidth(1.1); c.circle(x + 9, y + 2.7, 2.7, stroke=1, fill=0)
    txt(c, text, x + 15, y, 'SansB', size, col)
    return w

def head_mark(c, tried, seen=''):
    """The mark of the way a page is about, in the strip at its top, and under it what was tried and what not. A click shows what the mark means."""
    x = W - M - 84; w = mark(c, tried, x, H - 33.4, right=True); c.linkAbsolute('', 'p%d' % PG['start'], (x - w, H - 38, x, H - 23))
    txt(c, seen, W - M, H - 47.5, 'Sans', 7.6, INK3, 'r')

def qr(c, address, x, ytop, s):
    """A square that a phone's camera reads as an address."""
    from reportlab.graphics.barcode.qr import QrCodeWidget
    from reportlab.graphics.shapes import Drawing
    from reportlab.graphics import renderPDF
    c.setFillColor(white); c.roundRect(x - 4, ytop - s - 4, s + 8, s + 8, 4, stroke=0, fill=1)
    q = QrCodeWidget(address, barLevel='M', barBorder=0); b = q.getBounds(); k = s / (b[2] - b[0]); d = Drawing(s, s, transform=[k, 0, 0, k, 0, 0]); d.add(q); renderPDF.draw(d, c, x, ytop - s)

def page(c, n, chapter, color):
    if n != c.getPageNumber(): raise SystemExit('page order: %s is on page %d, not %d' % (chapter, c.getPageNumber(), n))
    c.bookmarkPage('p%d' % n); NOW.update(n=n, chapter=chapter, color=color)
    c.setFillColor(PAPER); c.rect(0, 0, W, H, stroke=0, fill=1)
    c.setFillColor(color); c.rect(0, H - 7, W, 7, stroke=0, fill=1)
    c.setFillColor(color); c.rect(M, H - 33.5, 7, 7, stroke=0, fill=1)
    caps(c, chapter, M + 13, H - 33, color=color)
    caps(c, 'DueDesk ' + VER, W - M, H - 33, color=INK4, right=True)
    rule(c, M, 38, CW)
    txt(c, 'DueDesk ' + VER + ' install and setup guide', M, 24, 'Sans', 8, INK4)
    txt(c, str(n), W - M, 24, 'SansB', 9, INK3, 'r')
    if n != PG['contents']:
        txt(c, 'Contents', W / 2, 24, 'SansM', 8, ACC, 'c'); c.linkAbsolute('', 'p%d' % PG['contents'], (W / 2 - 24, 18, W / 2 + 24, 34))

def h1(c, text, y, sub=None, color=INK, w=CW):
    TITLES.setdefault(NOW['n'], (NOW['chapter'], text, NOW['color']))
    y = P(c, text, M, y, w, style('SerifB', 25, 29, color))
    if sub:
        y = P(c, sub, M, y - 8, min(w, 440), 'lede')
    return y

def h2(c, text, x, y, w, color=INK):
    return P(c, text, x, y, w, style('SansB', 12.6, 16.5, color))

def step(c, n, title, body, x, y, w, color, gap=11):
    r = 9.2
    c.setFillColor(color); c.circle(x + r, y - r - 0.5, r, stroke=0, fill=1)
    txt(c, str(n), x + r, y - r - 3.9, 'SansB', 9.8, white, 'c')
    y2 = P(c, title, x + 27, y, w - 27, 'steph')
    if body:
        y2 = P(c, body, x + 27, y2 - 2, w - 27, 'body')
    return y2 - gap

def note(c, title, body, x, y, w, color, pad=11):
    """A tinted note with a coloured edge. Returns bottom y."""
    inner = w - 2 * pad - 4
    hh = (ph(title, inner, 'capb') + 3 if title else 0) + ph(body, inner, 'cell') + 2 * pad
    c.setFillColor(TINT.get(color, WASH)); c.roundRect(x, y - hh, w, hh, 5, stroke=0, fill=1)
    c.setFillColor(color); c.roundRect(x, y - hh, 3.2, hh, 1.6, stroke=0, fill=1)
    yy = y - pad
    if title:
        yy = P(c, title, x + pad + 4, yy, inner, style('SansB', 9.4, 12.8, color)) - 3
    P(c, body, x + pad + 4, yy, inner, 'cell')
    return y - hh

def mark_logo(c, x, y, s, light=True, bg=None):
    """The DueDesk mark: a card with a tick cut out and an amber due dot. (x, y) is the bottom-left corner of a box s wide and s tall."""
    k = s / 32.0
    bg = bg or SLAB
    card = white if light else SLAB
    Y = lambda v: y + s - k * v
    c.setFillColor(card); c.roundRect(x + k * 3.5, Y(28.5), k * 21, k * 21, k * 5.5, stroke=0, fill=1)
    c.setFillColor(bg if light else PAPER); c.circle(x + k * 24.5, Y(7.5), k * 7.4, stroke=0, fill=1)
    c.setStrokeColor(bg if light else PAPER); c.setLineWidth(k * 3.3); c.setLineCap(1); c.setLineJoin(1)
    pth = c.beginPath(); pth.moveTo(x + k * 8.7, Y(18.3)); pth.lineTo(x + k * 12.6, Y(22.2)); pth.lineTo(x + k * 19.8, Y(14.7)); c.drawPath(pth, stroke=1, fill=0)
    c.setLineCap(0); c.setLineJoin(0)
    c.setFillColor(STONE_AMBER); c.circle(x + k * 24.5, Y(7.5), k * 5, stroke=0, fill=1)

def marks_on(c, name, keys, x, ytop, w, h, color, crop=None, start=1, r=6.9):
    """Numbered markers on a placed screenshot, at the spots recorded in shots/marks.json."""
    for i, k in enumerate(keys):
        fx, fy = MK[name][k]
        if crop:
            fx, fy = (fx - crop[0]) / (crop[2] - crop[0]), (fy - crop[1]) / (crop[3] - crop[1])
        marker(c, x + fx * w, ytop - fy * h, start + i, color, r)

def legend(c, items, y, color, split=None, w=None, gap=24):
    """Two columns of numbered explanations. Returns bottom y."""
    w = w or (CW - gap) / 2
    split = split or (len(items) + 1) // 2
    ys = [y, y]
    for i, (t, b) in enumerate(items):
        col = 0 if i < split else 1
        x = M + col * (w + gap)
        marker(c, x + 8, ys[col] - 8, i + 1, color, 7.2)
        ys[col] = P(c, '<b>%s.</b> %s' % (t, b), x + 22, ys[col], w - 22, 'cell') - 7
    return min(ys)

def table(c, x, y, widths, rows, head=True, color=SLAB, pad=6, zebra=True):
    """rows: list of lists of strings (ReportLab markup allowed). Returns bottom y."""
    for i, row in enumerate(rows):
        sts = ['cellb' if (head and i == 0) else 'cell'] * len(row)
        if head and i == 0:
            sts = [style('CondB', 8.2, 11, color)] * len(row)
        hh = max(ph(t.upper() if (head and i == 0) else t, w - 2 * pad, s) for t, w, s in zip(row, widths, sts)) + 2 * pad
        if head and i == 0:
            rule(c, x, y - hh, sum(widths), color, 1.1)
        else:
            if zebra and i % 2 == 0:
                c.setFillColor(WASH); c.rect(x, y - hh, sum(widths), hh, stroke=0, fill=1)
            rule(c, x, y - hh, sum(widths))
        xx = x
        for t, w, s in zip(row, widths, sts):
            P(c, t.upper() if (head and i == 0) else t, xx + pad, y - pad, w - 2 * pad, s)
            xx += w
        y -= hh
    return y

# ---------- small drawn illustrations ----------
def ill_frame(c, x, ytop, w, h, color):
    c.setFillColor(TINT.get(color, WASH)); c.roundRect(x, ytop - h, w, h, 7, stroke=0, fill=1)

def file_icon(c, x, y, w, h, color=INK3, label=None, fold=True):
    c.setFillColor(SURF); c.setStrokeColor(color); c.setLineWidth(1)
    p = c.beginPath(); f = w * 0.3 if fold else 0
    p.moveTo(x, y); p.lineTo(x, y + h); p.lineTo(x + w - f, y + h); p.lineTo(x + w, y + h - f); p.lineTo(x + w, y); p.close()
    c.drawPath(p, stroke=1, fill=1)
    if fold:
        c.line(x + w - f, y + h, x + w - f, y + h - f); c.line(x + w - f, y + h - f, x + w, y + h - f)
    if label:
        txt(c, label, x + w / 2, y + h * 0.22, 'CondB', min(7.4, w * 0.3), color, 'c')

def folder_icon(c, x, y, w, h, color=AMBER):
    c.setFillColor(HexColor('#F3C66B')); c.setStrokeColor(color); c.setLineWidth(1)
    c.roundRect(x, y + h * 0.72, w * 0.42, h * 0.28, min(2, h * 0.13), stroke=1, fill=1)
    c.setFillColor(HexColor('#FADB94')); c.roundRect(x, y, w, h * 0.82, 2.5, stroke=1, fill=1)

def app_icon(c, x, y, s):
    c.drawImage(ImageReader(ROOT + 'app/icons/icon-192.png'), x, y, s, s, mask='auto')

def phone(c, x, ytop, w, h):
    """A phone outline. Returns the screen rectangle (x, ytop, w, h)."""
    c.setFillColor(HexColor('#1B2233')); c.roundRect(x, ytop - h, w, h, w * 0.14, stroke=0, fill=1)
    b = w * 0.055
    sx, sy, sw, sh = x + b, ytop - b * 1.6, w - 2 * b, h - b * 3.2
    c.setFillColor(SURF); c.roundRect(sx, sy - sh, sw, sh, w * 0.09, stroke=0, fill=1)
    c.setFillColor(HexColor('#1B2233')); c.roundRect(x + w / 2 - w * 0.09, ytop - b * 1.6 - 5, w * 0.18, 3, 1.5, stroke=0, fill=1)
    return sx, sy, sw, sh
