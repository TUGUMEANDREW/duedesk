import sys, os
from reportlab.pdfgen import canvas
from lib import *
import pages1, pages2

OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), 'DueDesk-guide.pdf')
c = canvas.Canvas(OUT, pagesize=A4, pageCompression=1)
c.setTitle('DueDesk 3.0: install and setup guide')
c.setAuthor('DueDesk')
c.setSubject('How to install, set up and use DueDesk on Windows, Android, in a browser and inside Claude')
for fn in (pages1.cover, pages1.start, pages1.windows, pages1.android, pages1.other_ways, pages1.first_run, pages1.accounts, pages1.today, pages1.score, pages1.tasks, pages1.open_item,
           pages2.layouts, pages2.screens, pages2.routines, pages2.on_phone, pages2.beside, pages2.customise, pages2.workspace, pages2.settings_page, pages2.shortcuts,
           pages2.backup, pages2.claude, pages2.help_page):
    fn(c)
c.save()
print('wrote', OUT)
