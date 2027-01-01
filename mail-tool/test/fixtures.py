"""Makes the attachments the test sends: python3 fixtures.py <folder>. Needs python-docx, openpyxl, python-pptx, reportlab, Pillow and LibreOffice."""
import datetime, io, os, subprocess, sys, zipfile
import docx, openpyxl, pptx
from PIL import Image, ImageDraw, ImageFont
from reportlab.lib.pagesizes import A4
from reportlab.lib.utils import ImageReader
from reportlab.pdfgen import canvas
from reportlab.lib import pdfencrypt

o = sys.argv[1]; os.makedirs(o, exist_ok=True); p = lambda n: os.path.join(o, n)
c = canvas.Canvas(p('contract.pdf'), pagesize=A4)
for i in range(1, 4): c.setFont('Helvetica', 12); c.drawString(72, 760, f'Service contract, page {i}'); c.drawString(72, 740, 'The supplier replies in writing by 15 January 2027.' if i == 2 else 'General terms apply to this contract.'); c.showPage()
c.save()
c = canvas.Canvas(p('long.pdf'), pagesize=A4)
for i in range(1, 341): c.drawString(72, 760, f'Contract page {i}. The clause on this page matters as much as the others.'); c.showPage()
c.save()
c = canvas.Canvas(p('locked.pdf'), pagesize=A4, encrypt=pdfencrypt.StandardEncryption('secret', canPrint=0)); c.drawString(72, 760, 'hidden'); c.save()

font = ImageFont.truetype(next(f for f in ('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', '/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf') if os.path.exists(f)), 60)
def page(n, mode='L'):
    im = Image.new('RGB', (1654, 2339), 'white'); d = ImageDraw.Draw(im); d.text((150, 200), f'SCANNED LETTER {n}', fill='black', font=font); d.text((150, 330), f'Pay UGX {n},250,000 by {n + 10} Jan 2027', fill='black', font=font)
    for y in range(600, 2100, 90): d.text((150, y), 'Terms and conditions of the notice apply', fill=(60, 60, 60), font=font)
    return im.convert(mode)
c = canvas.Canvas(p('scan.pdf'), pagesize=A4)
for n in range(1, 7): b = io.BytesIO(); page(n).save(b, 'JPEG', quality=80); b.seek(0); c.drawImage(ImageReader(b), 0, 0, *A4); c.showPage()
c.save()
page(9, '1').save(p('scan-fax.tif'), compression='group4'); page(9, '1').save(p('scan-bw.pdf'), 'PDF', resolution=200)
page(1, 'RGB').save(p('photo.jpg'), quality=85)
import random; random.seed(1); im = page(7, 'RGB'); noise = Image.frombytes('RGB', (1654, 1000), random.randbytes(1654 * 1000 * 3)); im.paste(noise, (0, 1339)); im.save(p('screenshot.png'))
Image.new('RGB', (60, 20), 'red').save(p('logo.png'))

d = docx.Document(); d.add_heading('Meeting notes', 1); d.add_paragraph('Sarah sends the final list by Friday.'); t = d.add_table(2, 2); t.cell(0, 0).text = 'Task'; t.cell(0, 1).text = 'Owner'; t.cell(1, 0).text = 'Stock & count'; t.cell(1, 1).text = 'Moses'; d.sections[0].header.paragraphs[0].text = 'Confidential'; d.save(p('notes.docx'))
w = openpyxl.Workbook(); s = w.active; s.title = 'Deadlines'; s.append(['Item', 'Due', 'Amount', 'Paid']); s.append(['Rent', datetime.date(2027, 1, 5), 1250000, False]); s.append(['Café supplies', datetime.datetime(2027, 1, 9, 14, 30), 0.125, True]); s['B2'].number_format = 'dd/mm/yyyy'; s['B3'].number_format = 'dd/mm/yyyy hh:mm'; h = w.create_sheet('Rates'); h['A1'] = 'USD'; h['C3'] = 3650.5; h.sheet_state = 'hidden'; w.save(p('list.xlsx'))
r = pptx.Presentation(); s = r.slides.add_slide(r.slide_layouts[1]); s.shapes.title.text = 'Launch plan'; s.placeholders[1].text = 'Go live on 1 February'; r.save(p('plan.pptx'))
open(p('table.csv'), 'w').write('name,amount\nAnna,100\n'); open(p('latin.txt'), 'wb').write('Prix: 20 € à payer'.encode('cp1252')); open(p('note.rtf'), 'w').write(r'{\rtf1\ansi{\fonttbl{\f0 Arial;}}\f0 Please call \b the bank\b0  today.\par Second line caf\'e9.}')
subprocess.run(['soffice', '--headless', '--convert-to', 'doc', '--outdir', o, p('notes.docx')], check=True, capture_output=True); subprocess.run(['soffice', '--headless', '--convert-to', 'xls', '--outdir', o, p('list.xlsx')], check=True, capture_output=True); subprocess.run(['soffice', '--headless', '--convert-to', 'odt', '--outdir', o, p('notes.docx')], check=True, capture_output=True)
big = openpyxl.Workbook(); s = big.active; s.title = 'Many'
for i in range(3000): s.append([f'Customer number {i} of the été list', i * 1.5, i])
big.save(p('many.xlsx')); subprocess.run(['soffice', '--headless', '--convert-to', 'xls', '--outdir', o, p('many.xlsx')], check=True, capture_output=True)
with zipfile.ZipFile(p('papers.zip'), 'w', zipfile.ZIP_DEFLATED) as z: z.write(p('contract.pdf'), 'papers/contract.pdf'); z.write(p('table.csv'), 'papers/table.csv')
with zipfile.ZipFile(p('bomb.zip'), 'w', zipfile.ZIP_DEFLATED) as z: z.writestr('zeros.txt', b'0' * 90_000_000)
print(len(os.listdir(o)), 'files')
