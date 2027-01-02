from lib import *

pg = lambda k: 'page %d' % PG[k]
Pg = lambda k: 'Page %d' % PG[k]


def cover(c):
    c.setFillColor(SLAB); c.rect(0, 0, W, H, stroke=0, fill=1)
    c.setStrokeColor(Color(1, 1, 1, alpha=0.05)); c.setLineWidth(0.6)
    for yy in range(30, int(H), 26):
        c.line(0, yy, W, yy)
    c.setStrokeAlpha(1)
    mark_logo(c, M - 2, H - 100, 44)
    txt(c, 'DueDesk', M + 50, H - 87, 'SerifB', 25, white)
    caps(c, 'Version ' + VER + '   /   Install and setup guide', M, H - 152, size=9, color=HexColor('#C9D6FA'))
    P(c, 'Mail and tasks,<br/>in order.', M, H - 172, CW, style('SerifB', 43, 47, white))
    P(c, 'Claude reads your mail, chat and calendar and turns them into tasks. You do the work and stay in charge. '
         'It lives inside Claude, or on your own Windows PC, Android phone or browser.', M, H - 282, 410, style('Sans', 13, 19.5, HexColor('#DCE5FB')))
    c.setFillColor(Color(0, 0, 0, alpha=0.18)); c.roundRect(M - 4, 84, W, 404, 9, stroke=0, fill=1); c.setFillAlpha(1)
    shot(c, 'today', M, H - 352, W - M + 110, r=7, shadow=False)
    c.setFillColor(SLAB); c.rect(0, 0, W, 84, stroke=0, fill=1)
    x = M
    for label in ('Inside Claude', 'Windows', 'Android', 'Any browser'):
        w = stringWidth(label, 'SansM', 9.6) + 22
        c.setStrokeColor(HexColor('#8FA6EC')); c.setLineWidth(0.8); c.roundRect(x, 40, w, 21, 10.5, stroke=1, fill=0)
        txt(c, label, x + 11, 46.8, 'SansM', 9.6, white)
        x += w + 8
    txt(c, 'Screens in this guide show made-up sample data.', W - M, 46.8, 'Sans', 8.6, HexColor('#B9C8F5'), 'r')
    c.showPage()


ABOUT = {'start': 'Ten ways, side by side', 'claude': 'One sentence and a few questions', 'mail': 'And which password', 'pcmail': 'The add-on DueDesk Mail', 'pchelp': 'Read it now, app passwords, first aid',
         'collect': 'It never sends', 'fix': 'And what the bar says', 'windows': 'Its own window and icon', 'android': 'Also iPhone and iPad', 'link': 'One DueDesk, always the newest', 'other': 'Any browser, or online', 'first': 'The questions at the start',
         'accounts': 'Add, change, turn off', 'today': 'What each part is', 'score': 'And clearing late work', 'tasks': 'Tabs, slicers, quick add', 'open': 'And four ways to show it', 'layouts': 'Table, Board, Matrix, print', 'screens': 'Events, Mail, Alerts, Insights',
         'routines': 'In your own words', 'phone': 'And in step with your computer', 'yours': 'See each change at once', 'looks': 'Light, dark, your own', 'workspace': 'And spaces, and the logo', 'settings': 'What is where', 'keys': 'All of them', 'backup': 'And a new computer', 'help': 'Questions and answers'}


def contents(c):
    page(c, PG['contents'], 'Contents', SLAB)
    y = h1(c, 'Contents', H - 62, 'Click a line to go there. "Contents" at the foot of each page brings you back.')
    y -= 18
    lw = 292; key = {n: k for k, n in PG.items()}; yy = y; last = ''
    for n in sorted(TITLES):
        if n == PG['contents']: continue
        chapter, title, col = TITLES[n]
        if chapter != last:
            yy -= 7 if last else 0
            caps(c, chapter, M, yy - 8, color=col); rule(c, M, yy - 13, lw, col, 0.9); yy -= 17; last = chapter
        txt(c, title, M, yy - 9.5, 'SansM', 9.2, INK); tw = stringWidth(title, 'SansM', 9.2)
        about = ABOUT[key[n]]
        if M + tw + 10 + stringWidth(about, 'Sans', 7.8) < M + lw - 24: txt(c, about, M + tw + 8, yy - 9.5, 'Sans', 7.8, INK4)
        txt(c, str(n), M + lw, yy - 9.5, 'SansB', 9.2, INK3, 'r'); c.linkAbsolute('', 'p%d' % n, (M, yy - 13, M + lw, yy)); yy -= 15.6
    x2 = M + lw + 20; w2 = CW - lw - 20
    want = [('See every way to install it', 'start'), ('Get tasks from my mail by themselves', 'claude'), ('Know which password to type', 'mail'), ('Add a second Gmail or school address', 'mail'), ("Connect my company's own mail", 'pcmail'), ('Read my mail right now', 'fix'), ('Change the days or the time', 'fix'),
            ('It says "not started" or "stopped"', 'fix'), ('Update to a new version', 'link'), ('Have it on my phone', 'android'), ('Same tasks on phone and computer', 'link'), ('Change the colours', 'looks'), ('Save a backup, or move to a new PC', 'backup'), ('Take it off my PC again', 'windows'), ('Something else is wrong', 'help')]
    hh = 40 + len(want) * 24.5
    box(c, x2, y, w2, hh, SURF, RULE, 8); caps(c, 'I want to', x2 + 14, y - 20, color=SLAB)
    y2 = y - 32
    for t, k in want:
        rule(c, x2 + 14, y2, w2 - 28, WASH2, 0.7); txt(c, t, x2 + 14, y2 - 15.4, 'Sans', 8, INK2)
        txt(c, str(PG[k]), x2 + w2 - 14, y2 - 15.4, 'SansB', 9.2, ACC, 'r'); c.linkAbsolute('', 'p%d' % PG[k], (x2 + 14, y2 - 23, x2 + w2 - 10, y2)); y2 -= 24.5
    note(c, 'How to read this guide', 'Words in <b>bold</b> are what you see on the screen: buttons, menus and boxes. "Settings, Accounts" means: press Settings, then Accounts.', x2, y - hh - 14, w2, SLAB)
    c.showPage()


# Every way to install and set up, in the order of the page. One place for what each needs, can do and cannot do, and for whether it was tried:
# "tried" is True only when somebody used it on a phone, a computer or a Claude account of their own. The last text says what that covers, and what not yet.
# README.md, "What has not been tested", must say the same.
WAYS = [
    (PLUM, 'Inside Claude', 'Your tasks arrive by themselves. Claude reads your mail, chat and calendar at the times you choose, also when your computer is off. Every computer and phone shows the same tasks. You need a paid Claude plan and the internet. A few accounts do not have Claude Projects yet, and there neither way works.', [
        ('link', 'From the link', 'claude', False, 'A browser, and one sentence to send. Nothing to download.', 'Claude fetches DueDesk and builds your page. An update is one sentence too.',
         'Claude has to reach GitHub. If it cannot, take way 2.', 'DueDesk inside Claude works in one real account. Nobody new has set it up in their own account yet.'),
        ('zip', 'From the zip', 'claude', False, 'The same, and DueDesk.zip. Do not unzip it.', 'The same. You give Claude the files, so it fetches nothing.', 'One download, and a new one for each update.', '')]),
    (PLUM, 'Your mailboxes', 'For a DueDesk inside Claude. Each mailbox goes one of these two ways, and you can use both.', [
        ('mail', "Claude's own connectors", 'mail', True, 'Your normal password, on the page of Google or Microsoft.', 'Reads Gmail, Outlook, Zoho, Fastmail, Titan, Slack and calendars.',
         "At work, IT may have to allow it once. Not for Yahoo, iCloud or a company's own server.", 'Gmail and Google Calendar were tried. The others not yet.'),
        ('pcmail', 'DueDesk Mail, an add-on', 'pcmail', True, 'A Windows PC or a Mac with the Claude app, and one small file.', "Reads a company's own mail server, Yahoo, iCloud, or a Gmail that way 3 cannot.",
         'Only when that computer is on and the Claude app is open. A company can block add-ons.', 'Version 1.0.0 was tried on Windows. Not yet: version 1.0.4, a Mac, its link, drafts, reading at your time.')]),
    (FOREST, 'On your phone too', 'For a DueDesk inside Claude.', [
        ('linked', 'Android app, connected', 'link', True, 'The Android app, and a Google account that was invited.', 'The same tasks in the app, also without internet. A tick here is a tick there.',
         'For now only invited test users can sign in, and Google asks again after 7 days.', 'Version 3.8.1 was tried on a phone. This version, and the app updating itself, not yet.'),
        ('iphone', 'iPhone or iPad', 'android', False, 'Safari, and the link of your DueDesk.', 'Shows the same tasks. An icon can go on the home screen.', 'There is no iPhone app. It needs the internet.', '')]),
    (TEAL, 'On one device only', 'Without Claude: no account, no cost, and it works without the internet. Your tasks stay on that device. Claude cannot reach them, so you type a task, or swap a file with Claude (page %d).' % PG['collect'], [
        ('android', 'Android app by itself', 'android', True, 'Android 7 or newer, and the file DueDesk.apk.', 'A real app on the phone. It looks for new versions.', 'Not in the Play Store, so Android asks you to allow it.',
         'An earlier version was tried on a phone. This version not yet.'),
        ('windows', 'Windows app', 'windows', False, 'Windows 10 or 11, and the file DueDesk.zip.', 'A window of its own, with an icon on the desktop.', 'Some work PCs block the installer: take way 9.', ''),
        ('folder', 'In a browser', 'other', True, 'Any computer, also a Mac or a locked work PC, and DueDesk.zip.', 'Nothing to install. You double-click one file.', 'Your tasks are kept in that one browser, for that one folder.',
         'Chrome on a computer was tried. Other browsers not yet.'),
        ('online', 'An online copy', 'other', False, 'Web space with https, and somebody who can upload a folder.', 'One link for every phone and computer. After the first visit it works offline.', 'Each device still keeps its own tasks.', '')]),
]
MARKS = {w[0]: (w[3], w[7]) for _, _, _, ways in WAYS for w in ways}   # of each way: tried or not, and what that covers


def start(c):
    """Every way side by side: what you need, what it can do, its limits, and whether it was tried."""
    page(c, PG['start'], 'Start here', SLAB)
    y = h1(c, 'Choose your way', H - 56)
    y = P(c, '<b>Not sure? Take way 1.</b> It fits most people. You can change later: a backup takes your tasks along.', M, y - 5, CW, style(size=10.6, lead=15))
    y -= 7
    st = style(size=8, lead=10.3); w_ = mark(c, True, M, y - 9); P(c, 'Somebody has used it this way, on their own phone, computer or Claude account.', M + w_ + 6, y - 1.2, 160, st)
    x2 = M + w_ + 180; w2_ = mark(c, False, x2, y - 9); P(c, 'Its parts were tested. Nobody has used it this way yet.', x2 + w2_ + 6, y - 1.2, W - M - x2 - w2_ - 6, st)
    y -= 29
    cw = [136, 113, 124, CW - 373]; xs = [M + sum(cw[:i]) for i in range(4)]; cell = style(size=8.7, lead=11.2); small = style(size=8, lead=10.3, color=INK3); n = 0
    for col, title, about, ways in WAYS:
        c.setFillColor(col); c.roundRect(M, y - 16, CW, 16, 3, stroke=0, fill=1); txt(c, title, M + 8, y - 11.6, 'SansB', 9.6, white)
        for i, t in enumerate(('What you need', 'What it can do', 'Its limits')): caps(c, t, xs[i + 1], y - 11, size=6.6, color=white)
        y = P(c, about, M + 8, y - 18.5, CW - 16, cell) - 3.5
        for k, name, where, tried, need, can, limit, seen in ways:
            n += 1
            h3 = max(ph(t, cw[i + 1] - 10, cell) for i, t in enumerate((need, can, limit)))
            hh = max(h3 + (ph(seen, CW - cw[0] - 6, small) + 1 if seen else 0), 35) + 6.5
            if n % 2: c.setFillColor(WASH); c.rect(M, y - hh, CW, hh, stroke=0, fill=1)
            marker(c, M + 9, y - 9.5, n, col, 6.6); txt(c, name, M + 20, y - 12, 'SansB', 9, INK); mark(c, tried, M + 20, y - 24.5, size=6.3); P(c, Pg(where), M + 20, y - 29.3, 60, style('SansB', 7.8, 10, ACC))
            for i, t in enumerate((need, can, limit)): P(c, t, xs[i + 1], y - 2.5, cw[i + 1] - 10, cell)
            if seen: P(c, seen, xs[1], y - 2.5 - h3 - 1, CW - cw[0] - 6, small)
            rule(c, M, y - hh, CW); y -= hh
        y -= 6
    c.showPage()


def windows(c):
    page(c, PG['windows'], 'On one device', TEAL); head_mark(c, *MARKS['windows'])
    y = h1(c, 'Install on Windows', H - 62, 'Two minutes. You need Windows 10 or 11. No administrator password. Your tasks stay on this PC. For tasks that arrive by themselves, start on %s instead.' % pg('claude'))
    y = address(c, M, y - 11, CW, 'Get the zip', ZIP, TEAL) - 12
    lw, ix, iw, ih = 300, M + 322, CW - 322, 76

    def frame(y0):
        ill_frame(c, ix, y0 + 2, iw, ih, TEAL)
        return ix, y0 + 2

    # 1
    y0 = y; fx, fy = frame(y0)
    file_icon(c, fx + 26, fy - 60, 30, 40, INK3, 'ZIP')
    arrow(c, fx + 68, fy - 40, fx + 104, fy - 40, TEAL, 1.6, 6)
    folder_icon(c, fx + 116, fy - 58, 44, 36)
    y = min(step(c, 1, 'Download the zip, then unzip it',
                 'Open the address above. Right-click the file <b>DueDesk.zip</b> you get, choose <b>Extract All...</b>, then <b>Extract</b>. A window opens. Installing from inside the zip does not work.',
                 M, y0, lw, TEAL), y0 - ih - 9.5)
    # 2
    y0 = y; fx, fy = frame(y0)
    box(c, fx + 10, fy - 9, iw - 20, 58, SURF, RULE, 4)
    for i, (nm, hot) in enumerate((('files', False), ('Install DueDesk on Windows', True), ('START HERE - DueDesk guide', False))):
        ry = fy - 15 - i * 17
        if hot:
            c.setFillColor(HexColor('#CDEBE7')); c.rect(fx + 11, ry - 13.5, iw - 22, 17, stroke=0, fill=1)
        if i == 0:
            folder_icon(c, fx + 17, ry - 10, 11, 9)
        else:
            file_icon(c, fx + 18, ry - 11, 8.5, 11, TEAL if hot else RED)
        txt(c, nm, fx + 34, ry - 8.5, 'SansB' if hot else 'Sans', 7.8, INK if hot else INK3)
    y = min(step(c, 2, 'Double-click "Install DueDesk on Windows"',
                 'In that window, open the folder <b>DueDesk-%s</b>. The file is in it. Windows may hide the ending ".cmd"; its type is <b>Windows Command Script</b>. A black window opens and does the work.' % VER, M, y0, lw, TEAL), y0 - ih - 9.5)
    # 3
    y0 = y; fx, fy = frame(y0)
    c.setFillColor(HexColor('#1565C0')); c.roundRect(fx + 10, fy - 67, iw - 20, 58, 3, stroke=0, fill=1)
    txt(c, 'Windows protected your PC', fx + 18, fy - 23, 'SansB', 8.2, white)
    txt(c, 'More info', fx + 18, fy - 36, 'Sans', 7.6, white)
    c.setStrokeColor(white); c.setLineWidth(0.6); c.line(fx + 18, fy - 37.5, fx + 18 + stringWidth('More info', 'Sans', 7.6), fy - 37.5)
    marker(c, fx + 62, fy - 33.5, 'a', AMBER, 6)
    c.setFillColor(white); c.roundRect(fx + iw - 112, fy - 61, 50, 14, 2, stroke=0, fill=1)
    txt(c, 'Run anyway', fx + iw - 87, fy - 57, 'SansM', 6.8, HexColor('#0D3F7A'), 'c')
    c.setStrokeColor(white); c.setLineWidth(0.6); c.roundRect(fx + iw - 58, fy - 61, 40, 14, 2, stroke=1, fill=0)
    txt(c, "Don't run", fx + iw - 38, fy - 57, 'Sans', 6.8, white, 'c')
    marker(c, fx + iw - 116, fy - 54, 'b', AMBER, 6)
    y = min(step(c, 3, 'If Windows asks, allow it',
                 'Files from the internet can trigger a blue <b>Windows protected your PC</b> box. Click <b>More info</b> (a), then <b>Run anyway</b> (b). '
                 'The installer only copies DueDesk into your own user folder and adds its shortcuts.', M, y0, lw, TEAL), y0 - ih - 9.5)
    # 4
    y0 = y; fx, fy = frame(y0)
    c.setFillColor(HexColor('#10141F')); c.roundRect(fx + 10, fy - 67, iw - 20, 58, 3, stroke=0, fill=1)
    for i, line in enumerate(('Installing DueDesk for Alex ...', '', 'DueDesk is installed.', 'Press any key to continue . . .')):
        txt(c, line, fx + 17, fy - 22 - i * 10.5, 'Mono', 6.9, HexColor('#D6DCEA') if i != 2 else HexColor('#8FE3B0'))
    y = min(step(c, 4, 'DueDesk opens',
                 'The black window reports <b>DueDesk is installed</b> and DueDesk opens in a window of its own. Press any key (Enter is fine) to close the black window.',
                 M, y0, lw, TEAL), y0 - ih - 9.5)
    # 5
    y0 = y; fx, fy = frame(y0)
    app_icon(c, fx + iw / 2 - 19, fy - 50, 38)
    txt(c, 'DueDesk', fx + iw / 2, fy - 63, 'SansM', 8.4, INK, 'c')
    y = min(step(c, 5, 'Find it again',
                 'Use the <b>DueDesk</b> icon on your desktop or in the Start menu. Right-click it to pin it to the taskbar.', M, y0, lw, TEAL), y0 - ih - 9.5)

    y -= 4
    cw3 = (CW - 24) / 3
    facts = [
        ('Where it lives', 'App: <font name="Mono" size="8">%LOCALAPPDATA%\\DueDesk\\app</font><br/>Your data: <font name="Mono" size="8">%LOCALAPPDATA%\\DueDesk\\data</font><br/>'
                           'Clearing your normal browser history does not touch it.'),
        ('To update', 'Download the zip again, unzip it and run the installer in it. It replaces the app and keeps your data. If an earlier version is installed under its old name (Cairn 2.1 or 2.2, or Docket 2.0), '
                      'its tasks and settings are brought across and its old shortcut is removed.'),
        ('To remove', 'Choose <b>Uninstall DueDesk</b> in the Start menu. It removes the app and asks before deleting your data, with the spare copies of earlier versions: type DELETE to remove it, or press Enter to keep it.'),
    ]
    hh = max(ph(b, cw3 - 4, 'cap') for _, b in facts) + 22
    for i, (t, b) in enumerate(facts):
        x = M + i * (cw3 + 12)
        rule(c, x, y, cw3, TEAL, 1.1)
        caps(c, t, x, y - 13, color=TEAL)
        P(c, b, x, y - 19, cw3 - 4, 'cap')
    y -= hh + 12
    note(c, 'If the installer cannot finish',
         'Some work computers block scripts. DueDesk still works: open the <b>files</b> folder, then <b>app</b>, and double-click <b>index.html</b>. '
         'It opens in your browser with every feature (%s).' % pg('other'), M, y, CW, AMBER)
    c.showPage()


def android(c):
    page(c, PG['android'], 'On one device', FOREST); head_mark(c, *MARKS['android'])
    y = h1(c, 'Install on Android', H - 62, 'Three minutes. You need Android 7 or newer. The tasks stay on this phone. To see your Claude tasks in the app, go on with %s afterwards.' % pg('link'))
    y = address(c, M, y - 11, CW, 'Get the app', APP, FOREST) - 20
    caps(c, 'Option A: the app file', M, y, color=FOREST); rule(c, M, y - 7, CW, FOREST, 1.1)
    y -= 22
    lw = 292
    y0 = y; qs = 66; qr(c, APP, M + lw - qs - 3, y - 3, qs)
    y = step(c, 1, 'Get the file onto the phone',
             'Point the phone\'s camera at this square and open the address it shows, or type the address above in Chrome. If Chrome warns about the file, download it all the same.', M, y, lw - qs - 14, FOREST, 7)
    y = step(c, 2, 'Tap the file', 'Open it from the Files app (Downloads). Do you have the zip already? The same app is in its folder, as <b>DueDesk for Android.apk</b>: send it to the phone.', M, y, lw, FOREST)
    y = step(c, 3, 'Allow the install, once',
             'Android asks whether the app you opened the file from may install apps. Tap <b>Settings</b>, switch on <b>Allow from this source</b>, then go back.', M, y, lw, FOREST)
    y = step(c, 4, 'Tap Install',
             'If Play Protect warns about an unknown app, tap <b>More details</b>, then <b>Install anyway</b>. DueDesk is not in the Play Store, so Google has not seen it before.', M, y, lw, FOREST)
    y = step(c, 5, 'Open DueDesk', 'It is in your apps list. Press and hold the icon to put it on the home screen.', M, y, lw, FOREST)

    px, pw, phh, gap = M + lw + 28, 78, 138, 24
    labels = ['2  Tap the file', '3  Allow once', '4  Install', '5  Open']
    for i in range(4):
        x = px + (i % 2) * (pw + gap)
        yt = y0 + 2 - (i // 2) * (phh + 30)
        sx, sy, sw, sh = phone(c, x, yt, pw, phh)
        if i == 0:
            txt(c, 'Downloads', sx + 6, sy - 15, 'SansB', 6.6, INK)
            for r in range(4):
                ry = sy - 24 - r * 20
                if r == 1:
                    c.setFillColor(HexColor('#D6EEDC')); c.rect(sx, ry - 17, sw, 19, stroke=0, fill=1)
                    c.setFillColor(FOREST); c.roundRect(sx + 6, ry - 13.5, 10, 12, 1.5, stroke=0, fill=1)
                    txt(c, 'DueDesk.apk', sx + 20, ry - 10, 'SansB', 5.8, INK)
                else:
                    c.setFillColor(WASH2); c.roundRect(sx + 6, ry - 13.5, 10, 12, 1.5, stroke=0, fill=1)
                    c.setFillColor(WASH2); c.roundRect(sx + 20, ry - 9, sw - 32 - r * 5, 4, 2, stroke=0, fill=1)
        elif i == 1:
            txt(c, 'Install unknown apps', sx + 6, sy - 15, 'SansB', 5.8, INK)
            c.setFillColor(WASH2); c.roundRect(sx + 6, sy - 30, sw - 26, 4, 2, stroke=0, fill=1)
            c.setFillColor(HexColor('#D6EEDC')); c.rect(sx, sy - 62, sw, 22, stroke=0, fill=1)
            txt(c, 'Allow from', sx + 6, sy - 49, 'SansM', 5.4, INK); txt(c, 'this source', sx + 6, sy - 56, 'SansM', 5.4, INK)
            c.setFillColor(FOREST); c.roundRect(sx + sw - 24, sy - 55.5, 18, 9, 4.5, stroke=0, fill=1)
            c.setFillColor(white); c.circle(sx + sw - 10.5, sy - 51, 3.3, stroke=0, fill=1)
        elif i == 2:
            app_icon(c, sx + sw / 2 - 11, sy - 44, 22)
            txt(c, 'DueDesk', sx + sw / 2, sy - 54, 'SansB', 6.6, INK, 'c')
            txt(c, 'Do you want to', sx + sw / 2, sy - 66, 'Sans', 5.4, INK3, 'c'); txt(c, 'install this app?', sx + sw / 2, sy - 73, 'Sans', 5.4, INK3, 'c')
            txt(c, 'Cancel', sx + sw * 0.3, sy - 96, 'SansM', 6, INK3, 'c')
            c.setFillColor(FOREST); c.roundRect(sx + sw * 0.52, sy - 101, sw * 0.4, 13, 6.5, stroke=0, fill=1)
            txt(c, 'Install', sx + sw * 0.72, sy - 96.5, 'SansB', 6, white, 'c')
        else:
            for r in range(3):
                for k in range(3):
                    gx, gy = sx + 8 + k * ((sw - 16 - 14) / 2), sy - 22 - r * 26
                    if r == 1 and k == 1:
                        app_icon(c, gx - 1, gy - 15, 16)
                        txt(c, 'DueDesk', gx + 7, gy - 21, 'SansM', 4.6, INK, 'c')
                    else:
                        c.setFillColor(WASH2); c.roundRect(gx, gy - 14, 14, 14, 3.5, stroke=0, fill=1)
        txt(c, labels[i], x + pw / 2, yt - phh - 12, 'SansM', 8, INK3, 'c')
    y = min(y, y0 - 2 * (phh + 30)) - 6

    y = note(c, 'If your phone will not install it',
             'Phones differ, and the app has been on few of them so far. Take option B then. '
             'Is Cairn 2.1 or 2.2 on the phone, the earlier name? DueDesk installs over it and keeps your tasks. '
             'Docket, the first release, is a separate app: save a backup in it, import that into DueDesk (%s), then remove Docket.' % pg('backup'), M, y, CW, AMBER) - 20
    half = (CW - 22) / 2
    caps(c, 'Option B: a home screen shortcut', M, y, color=FOREST); rule(c, M, y - 7, half, FOREST, 1.1)
    mark(c, MARKS['online'][0], M, y - 22); P(c, 'Needs DueDesk to be online somewhere (%s). Then, on the phone:<br/>'
         '<b>1.</b> Open the link in Chrome.<br/><b>2.</b> Tap the three dots, then <b>Add to Home screen</b>, then <b>Install</b>.<br/>'
         '<b>3.</b> DueDesk opens full screen and keeps working without a signal.' % pg('other'), M, y - 30, half, 'cell')
    x2 = M + half + 22
    caps(c, 'iPhone and iPad', x2, y, color=FOREST); rule(c, x2, y - 7, half, FOREST, 1.1)
    mark(c, MARKS['iphone'][0], x2, y - 22); P(c, 'There is no app for iPhone. Use DueDesk inside Claude (%s), or an online copy (%s):<br/><b>1.</b> Open its link in Safari.<br/>' % (pg('claude'), pg('other')) +
         '<b>2.</b> Tap <b>Share</b>, then <b>Add to Home Screen</b>.<br/><b>3.</b> Open DueDesk from the new icon.', x2, y - 30, half, 'cell')
    c.showPage()


def link_phone(c):
    page(c, PG['link'], 'On one device', FOREST); head_mark(c, *MARKS['linked'])
    y = h1(c, 'Your Claude tasks on the phone', H - 62, 'Already use DueDesk inside Claude? The Android app shows the same tasks in its own screens, also without internet. A tick on one side is a tick on the other.')
    y -= 22
    caps(c, 'Connect the Android app, once', M, y, color=FOREST); rule(c, M, y - 7, CW, FOREST, 1.1)
    y -= 22
    lw = 268; y0 = y
    y = step(c, 1, 'Start on the phone', 'On the first screen of the app, press <b>Use my Claude tasks</b>. In an app you already use, the same button is under <b>Settings</b>, <b>Accounts</b>.', M, y, lw, FOREST)
    y = step(c, 2, 'Sign in with Google', 'Press <b>Sign in with Google</b>, <b>Copy the code</b> and <b>Open Google’s page</b>. Put the code in, choose the Google account that Claude uses for Google Drive, and press <b>Allow</b>.', M, y, lw, FOREST)
    y = step(c, 3, 'Connect it in Claude', 'Open your DueDesk in Claude. Press <b>Settings</b>, then <b>Install</b>, then <b>Connect my phone</b>, then <b>Connect</b>. Allow Google Drive and Google Sheets.', M, y, lw, FOREST)
    y = step(c, 4, 'That is all', 'Your tasks come in within a minute, and new ones each time you open the app.', M, y, lw, FOREST)
    pw = (CW - lw - 30 - 18) / 2
    for i, (n, t) in enumerate((('sync-first', '1  The first screen'), ('sync-code', '2  The code for Google'))):
        x = M + lw + 26 + i * (pw + 18); path = SH + n + '.png'; iw, ih = ImageReader(path).getSize(); hh = pw * ih / iw
        c.setFillColor(HexColor('#1B2233')); c.roundRect(x - 4, y0 - hh - 2, pw + 8, hh + 8, 11, stroke=0, fill=1)
        c.saveState(); p = c.beginPath(); p.roundRect(x, y0 + 2 - hh, pw, hh, 8); c.clipPath(p, stroke=0, fill=0); c.drawImage(ImageReader(path), x, y0 + 2 - hh, pw, hh); c.restoreState()
        txt(c, t, x + pw / 2, y0 - hh - 15, 'SansM', 8, INK3, 'c')
    x = M + lw + 22; b = P(c, '<b>For now by invitation only.</b> Only invited test users can sign in, and Google asks them again after 7 days. Not invited? Open the link of your DueDesk in the phone\'s browser (not yet tried).', x, y0 - hh - 23, W - M - x, 'cap')
    y = min(y, b - 8) - 3
    half = (CW - 24) / 2; x2 = M + half + 24
    yl = P(c, '<b>How they meet.</b> In one Google Sheet that the app makes in your own Google Drive. Google lets the app open that file and nothing else of yours. Do not change it by hand.', M, y, half, 'cell')
    yl = P(c, '<b>Stop following Claude</b>, under <b>Settings</b>, <b>Accounts</b>, ends it. The phone keeps a copy, and no task in Claude changes. Another phone or tablet that follows Claude stops too.', M, yl - 6, half, 'cell')
    yr = P(c, '<b>Tasks already on the phone?</b> They are put aside, not deleted. After connecting, <b>Settings</b>, <b>Accounts</b> offers <b>Add them</b>. Nothing is doubled.', x2, y, half, 'cell')
    yr = P(c, '<b>iPhone and iPad.</b> Open the address of your DueDesk in Safari (%s).' % pg('android'), x2, yr - 6, half, 'cell')
    y = min(yl, yr) - 12
    caps(c, 'A newer version of DueDesk', M, y, color=FOREST); rule(c, M, y - 7, CW, FOREST, 1.1)
    y = P(c, '<b>Settings</b>, <b>About</b> says <b>Up to date</b>, or shows the button <b>Update</b>. Your tasks, notes, settings and colours always stay.', M, y - 11, CW, 'cell') - 4
    y = table(c, M, y, [92, 168, CW - 260], [
        ['Where you use it', 'How it finds out', 'What you do'],
        ['<b>Android app</b>', 'It looks on GitHub once a day and tells you when there is one.', 'Press <b>Update</b>, then <b>Download and install</b>. Android asks before it goes in. The first time, it also asks you to switch on <b>Allow from this source</b>.'],
        ['<b>Inside Claude</b>', 'Claude looks once a day while it collects.', 'Press <b>Update</b>, then <b>Copy the message</b>, and send it in your DueDesk project (%s).' % pg('fix')],
        ['<b>On a computer</b>', 'It looks when you open About.', 'Press <b>Update</b> and download DueDesk.zip. On Windows, run the installer in it (%s). From the folder, put its files over the old ones.' % pg('windows')],
    ], color=FOREST, pad=4) - 12
    note(c, 'If the app on your phone is older than 3.6', 'Install the new one once by hand, over the old one (%s). Never remove the old one first: its tasks go with it.' % pg('android'), M, y, CW, AMBER)
    c.showPage()


def other_ways(c):
    page(c, PG['other'], 'On one device', PLUM)
    y = h1(c, 'Other ways to run DueDesk', H - 62, 'DueDesk is a folder of ordinary web files. Anything with a modern browser can run it. %s compares every way.' % Pg('start'))
    y -= 20
    blocks = [
        ('A', 'Straight from the folder', 'Mac, Linux, Chromebook, or a work PC that blocks installers', MARKS['folder'][0],
         'Download DueDesk.zip and unzip it. Open the folder <b>DueDesk-%s</b>, then <b>files</b>, then <b>app</b>, and double-click <b>index.html</b>. DueDesk opens in your browser. Add a bookmark so you can find it again. '
         'Your tasks are kept in that browser on that computer, so use the same browser each time and do not move the folder afterwards. Chrome was tried; other browsers not yet.' % VER),
        ('B', 'Online, for yourself or a team', 'One link that works on every phone and computer', MARKS['online'][0],
         'The <b>files/app</b> folder has no server part. Upload it as it is to any web space that uses https: a company web server, GitHub Pages, '
         'Netlify or Cloudflare Pages. Open the link once and install it: Chrome and Edge show an install icon in the address bar, phones use '
         '<b>Add to Home screen</b>. After the first visit it works offline. Every device still keeps its own tasks.'),
    ]
    for letter, title, sub, tried, body in blocks:
        hh = ph(body, CW - 66, 'body') + 54
        box(c, M, y, CW, hh, SURF, RULE, 7)
        c.setFillColor(TINT[PLUM]); c.roundRect(M + 12, y - 12 - 28, 28, 28, 6, stroke=0, fill=1)
        txt(c, letter, M + 26, y - 31.5, 'SerifB', 15, PLUM, 'c')
        txt(c, title, M + 52, y - 22, 'SansB', 11.4, INK); mark(c, tried, W - M - 12, y - 22, right=True)
        txt(c, sub, M + 52, y - 35, 'Sans', 8.8, INK3)
        P(c, body, M + 52, y - 42, CW - 66, 'body')
        y -= hh + 11
    y -= 10
    caps(c, 'The four files, always the newest', M, y, color=PLUM); rule(c, M, y - 7, CW, PLUM, 1.1)
    y = P(c, 'Click an address, or type it in a browser. They are also at github.com/tugumeandrew/duedesk, under Downloads. To set DueDesk up inside Claude you need none of them (%s).' % pg('claude'), M, y - 13, CW, 'cell') - 8
    for name, link, what in (('DueDesk.zip', ZIP, 'The whole package: Windows, any browser, this guide, and the second way into Claude.'), ('DueDesk.apk', APP, 'The Android app, to open on the phone (%s).' % pg('android')),
                             ('DueDesk-Mail.mcpb', ADDON, "The add-on for a company's own mail server, Yahoo or iCloud (%s)." % pg('pcmail')), ('DueDesk-guide.pdf', GUIDE, 'This guide, by itself.')):
        y = address(c, M, y, CW, name, link, PLUM) - 2
        y = P(c, what, M + 10, y, CW - 20, 'cap') - 7
    y -= 9
    caps(c, 'What is in the zip', M, y, color=PLUM); rule(c, M, y - 7, CW, PLUM, 1.1)
    y -= 15
    rows = [('pdf', 'START HERE - DueDesk guide.pdf', 'The same guide as above.'),
            ('mail', 'DueDesk Mail.mcpb', 'The same add-on as above.'),
            ('apk', 'DueDesk for Android.apk', 'The same Android app as above.'),
            ('cmd', 'Install DueDesk on Windows.cmd', 'One double-click installs the Windows app (%s).' % pg('windows')),
            ('cmd', 'Uninstall DueDesk from Windows.cmd', 'Takes it off again. Asks before touching your data.'),
            ('dir', 'Set up with Claude', 'What Claude uses to set DueDesk up for you. You do not open it.'),
            ('txt', 'CLAUDE.md', 'One note that shows Claude where to begin.'),
            ('dir', 'files', 'What the installers use, and licences. Leave it next to them.')]
    for kind, name, what in rows:
        if kind == 'dir': folder_icon(c, M + 1, y - 12, 13, 10.5)
        else: file_icon(c, M + 2.5, y - 12.6, 10, 12.6, {'pdf': RED, 'mail': PLUM, 'cmd': TEAL, 'txt': PLUM, 'apk': FOREST}[kind])
        txt(c, name, M + 24, y - 9.4, 'MonoM', 8.4, INK); P(c, what, M + 222, y - 0.6, CW - 222, style(size=8.7, lead=11, color=INK3))
        y -= 17.2
    c.showPage()


def first_run(c):
    page(c, PG['first'], 'First steps', SLAB)
    y = h1(c, 'First run: six steps and a tour', H - 62, 'The first time DueDesk opens it asks a few short questions. Every answer can be changed later in Settings. Inside Claude, step 4 asks <b>when Claude should collect your tasks</b>, and step 6 is <b>Start collecting</b> (%s).' % pg('claude'))
    y -= 16
    gap = 16
    w = (CW - 2 * gap) / 3
    steps_ = [
        ('Name it', 'Give the app any name, add your own for the greeting, and pick a mark. Your own logo can go in later.'),
        ('Choose your spaces', 'Spaces split your life into parts, such as Work, Personal and School. Add your own.'),
        ('Your accounts', 'Tick the mailboxes, Slack and calendar to follow and type their addresses. No passwords (%s).' % pg('accounts')),
        ('Say what you track', 'Pick the set that sounds like you, then rename, drop or add categories.'),
        ('Pick a look', 'Six ready-made looks. The app behind the window changes as you click.'),
        ('Start', 'A clean page, or a made-up week of sample data. Then press <b>Open DueDesk</b>.'),
    ]
    for r in (0, 3):
        bottoms = []
        for i in range(r, r + 3):
            t, b_ = steps_[i]
            x = M + (i % 3) * (w + gap)
            hh = shot(c, 'wizard-%d' % (i + 1), x, y, w, crop=(0.2, 0.085, 0.8, 0.69))
            marker(c, x + 10, y - hh - 14, i + 1, SLAB, 8)
            txt(c, t, x + 24, y - hh - 17.4, 'SansB', 10.2, INK)
            bottoms.append(P(c, b_, x, y - hh - 25, w - 4, 'cap'))
        y = min(bottoms) - 14
    caps(c, 'Then: the one-minute tour', M, y, color=SLAB); rule(c, M, y - 7, CW, SLAB, 1.1)
    half = (CW - 22) / 2
    yy = P(c, 'Leave <b>Show me around when I finish</b> ticked and DueDesk walks you through eight stops: the sections, the space you are in, the score, '
              'adding a task, the slicers, a task row, Settings and search. Each stop lights up the real control and says what it is for.', M, y - 16, half, 'cell')
    yy2 = P(c, 'Skip it whenever you like. It is always there again under <b>Guide</b> at the bottom of the sidebar, with a short chapter for every screen, '
               'and a <b>Getting started</b> card on Today ticks itself off as you try things.', M + half + 22, y - 16, half, 'cell')
    c.showPage()


def accounts(c):
    page(c, PG['accounts'], 'First steps', TEAL)
    y = h1(c, 'Accounts: work, personal, school, Slack', H - 62, 'This list tells Claude what to read, and shows how to connect each account. DueDesk never asks for a password.')
    y -= 20
    lw = 300
    hh = shot(c, 'claude-collect', M, y, 352, crop=(0.40, 0.17, 1.0, 0.61))
    P(c, 'This is the list inside Claude. Each row has <b>How to connect</b>, <b>Change</b>, a bin to remove it, and a switch to turn it off for a while.', M + 372, y - 2, CW - 372, 'cell')
    P(c, '<b>The label on the right.</b> "Read today": all is well. "No scheduled task yet": press <b>How to connect</b>. "Could not be read": the line under the address says why.', M + 372, y - 78, CW - 372, 'cell')
    y -= hh + 18
    y0 = y
    y = step(c, 1, 'Open Settings, then Accounts', '<b>Settings</b> is at the bottom of the sidebar (on a phone: <b>More</b>, then <b>Settings</b>). <b>Accounts</b> is the first item under "Your workspace".', M, y, lw, TEAL)
    y = step(c, 2, 'Press "Add an account"', 'Pick what it is: <b>Work mail</b>, <b>Personal mail</b>, <b>School mail</b>, <b>Slack</b>, <b>Calendar</b> or <b>Other mail</b>. A second personal mailbox is just another <b>Personal mail</b>.', M, y, lw, TEAL)
    y = step(c, 3, 'Type the address', 'DueDesk knows Gmail and Outlook from the address. For any other it asks <b>Who runs this mailbox?</b> <b>Not sure</b> is a fine answer. Choose the <b>Space</b> and press <b>Add account</b>.', M, y, lw, TEAL)
    y = step(c, 4, 'Follow the steps it shows', 'A window called <b>Connect</b> lists what to do for that mailbox, with the sentences ready to copy. %s shows the same steps with pictures.' % Pg('mail'), M, y, lw, TEAL)
    x2, w2 = M + lw + 22, CW - lw - 22
    sh = shot(c, 'acc-form', x2, y0 + 2, w2, crop=(0.20, 0.085, 0.80, 0.75))
    yy = y0 + 2 - sh - 10
    y = min(y, yy) - 6
    table(c, M, y, [118, CW - 118], [
        ['How Claude reads it', 'What it means'],
        ['Claude, directly', 'Claude connects to the mailbox by itself, through a connector that you switch on once. Your computer can be off. Gmail and Google Workspace (more than one address too), Microsoft 365 and Outlook.com, Zoho, Fastmail, Titan, Slack and calendars (%s).' % pg('mail')],
        ['DueDesk Mail', "For a company's own mail server. A small add-on on your computer reads it, when that computer is on and the Claude app is open (%s)." % pg('pcmail')],
        ['Update files', 'For a copy on your own device: save a file for Claude, and import the update file it sends back (%s).' % pg('collect')],
    ], color=TEAL)
    c.showPage()


def today(c):
    page(c, PG['today'], 'Daily use', PLUM)
    y = h1(c, 'The Today screen', H - 62, 'Open DueDesk, read one sentence, and start at the top. Everything below it is in the order you should deal with it.')
    y -= 22
    hh = shot(c, 'today', M, y, CW)
    marks_on(c, 'today', ['nav', 'hello', 'space', 'cats', 'review', 'list', 'score', 'week', 'gear', 'foot'], M, y, CW, hh, PLUM)
    y -= hh + 20
    y = legend(c, [
        ('Sections', 'Today, Tasks, Events, Mail, Alerts, Routines and Insights, each with a live count. Press [ to fold the sidebar away.'),
        ('The greeting', 'It follows the clock, and the picture beside it follows the time of day, or the weather if you switch that on. Under it is your whole day in one sentence.'),
        ('The space you are in', 'On every screen. Click it to switch between Everything, Work, Personal and the rest. An empty list tells you where the tasks are.'),
        ('Category buttons', 'Click one and the whole page shows only that kind of work. The numbers add up to the tasks you see.'),
        ('Review and hints', 'The latest review of your mail in one line, and work that keeps coming back and could be a routine.'),
        ('Focus, overdue, due today', 'Tasks you pinned come first. Tick the circle to complete one. An Undo button appears for a few seconds.'),
        ('Score', 'How you are doing, and the one task to start with (%s).' % pg('score')),
        ('This week', 'One dot per item: red is overdue, blue is due, grey is an event. Click a day to see it.'),
        ('Settings for this screen', 'Opens beside the page, so you see each change as you make it (%s).' % pg('yours')),
        ('Status, Guide, Settings', 'Where your data is saved, the built-in guide, and every setting.'),
    ], y, PLUM, split=5)
    note(c, 'Make Today yours', 'Every block can be switched off, moved up or down, or sent to another column. On a very wide screen the page uses three columns. '
         'Click the sliders button (9), or press the comma key.', M, y - 4, CW, PLUM)
    c.showPage()


def score(c):
    page(c, PG['score'], 'Daily use', PLUM)
    y = h1(c, 'Your score, and the backlog', H - 62, 'One number from 0 to 100 that rises when you close work. It is there to nudge you, not to grade you.')
    y -= 22
    lw = 172
    sh = shot(c, 'today', M, y, lw, crop=(0.752, 0.375, 0.99, 0.815))
    x2, w2 = M + lw + 24, CW - lw - 24
    yy = h2(c, 'What it adds up', x2, y + 2, w2) - 5
    parts = [(HexColor('#1D4ED8'), 'Pace', '40', 'What you closed in the last 7 days, against your weekly goal.'),
             (HexColor('#0F766E'), 'Dates', '30', 'Dated tasks that kept their first due date. A late finish counts half.'),
             (HexColor('#B45309'), 'Clear list', '30', 'How much of your open work is not past due.')]
    x = x2
    for col, name, n, _ in parts:
        ww = w2 * int(n) / 100.0
        c.setFillColor(col); c.roundRect(x, yy - 20, ww - 2, 18, 3, stroke=0, fill=1)
        txt(c, '%s  %s' % (name, n), x + 8, yy - 14.4, 'SansB', 8.8, white)
        x += ww
    yy -= 30
    for col, name, n, what in parts:
        c.setFillColor(col); c.circle(x2 + 4, yy - 7.4, 3, stroke=0, fill=1)
        yy = P(c, '<font name="SansB" color="#0F1E45">%s.</font> %s' % (name, what), x2 + 14, yy, w2 - 14, 'cell') - 4
    yy -= 4
    yy = P(c, '<b>It plays fair.</b> Closing a task never lowers it, even a late one. Pushing a date back never raises it. Days off and holidays do not break a run of days.', x2, yy, w2, 'cell') - 7
    yy = P(c, '<b>The stones.</b> One is added to the pile for each task you close today.', x2, yy, w2, 'cell') - 7
    yy = P(c, '<b>Your goal, your rules.</b> The weekly goal is worked out from your own weeks until you set one. Choose what the score rewards: Balanced, Clear the backlog or Keep dates. '
              'It starts after five closed tasks, and one switch hides it.', x2, yy, w2, 'cell')
    y = min(y - sh, yy) - 22
    caps(c, 'Clear the backlog', M, y, color=PLUM); rule(c, M, y - 7, CW, PLUM, 1.1)
    y -= 20
    bw = 300
    bh = shot(c, 'backlog', M, y, bw, crop=(0.235, 0.08, 0.78, 0.72))
    x3, w3 = M + bw + 24, CW - bw - 24
    yy = P(c, 'When late tasks pile up, press <b>B</b> or click <b>Clear the backlog</b>. It shows one at a time, with its last note and the mail behind it, and asks for one decision.', x3, y, w3, 'cell') - 12
    for k, what in (('D', 'Done'), ('T', 'Do it today'), ('N', 'New date'), ('W', 'Waiting on someone'), ('X', 'Drop it'), ('S', 'Leave it for now'), ('Z', 'Take the last one back')):
        keycap(c, k, x3, yy - 9)
        txt(c, what, x3 + 28, yy - 9, 'Sans', 9.6, INK2)
        yy -= 20
    y = min(y - bh, yy) - 14
    note(c, 'A good habit', 'Start the day on Today, clear what is late, then work down the list. The card under the score always names the one task that helps most.', M, y, CW, PLUM)
    c.showPage()


def tasks(c):
    page(c, PG['tasks'], 'Daily use', PLUM)
    y = h1(c, 'Tasks', H - 62, 'One list for everything. Slicers narrow it in one click, and each row shows the facts you need before you open it.')
    y -= 20
    crop = (0, 0, 1, 0.80)
    hh = shot(c, 'tasks', M, y, CW, crop=crop)
    marks_on(c, 'tasks', ['tabs', 'tools', 'due', 'dd', 'cat', 'qa', 'facts', 'clear'], M, y, CW, hh, PLUM, crop=crop)
    y -= hh + 17
    y = legend(c, [
        ('Four lists', 'Each task is in exactly one of them. See below.'),
        ('Find, slicers, sort, layout', 'Search the list, show or hide the slicers, change the order, or switch between List, Table, Board and Matrix.'),
        ('Slicers', 'One button per choice, with a live count. Click to slice the list, click again to clear. Several work together.'),
        ('Dropdown slicers', 'Longer lists open as a menu. Any slicer can be buttons, a dropdown or off.'),
        ('Categories', 'Your own set, in your own colours (%s).' % pg('workspace')),
        ('Quick add', 'Type a task the way you would say it and press Enter. Press N for the full form.'),
        ('Facts on the row', 'Priority, category, start date, space, person, source, checklist and notes. Choose which ones show.'),
        ('Clear them one by one', 'Works through the late tasks (%s).' % pg('score')),
    ], y, PLUM, split=4)
    y -= 8
    half = (CW - 22) / 2
    caps(c, 'The tabs say whose move it is', M, y, color=PLUM); rule(c, M, y - 7, half, PLUM, 1.1)
    yl = P(c, '<b>Open</b> is your move. <b>Waiting</b> means someone else has to move first. <b>Upcoming</b> has not started yet and moves to Open on its start date. <b>Done</b> is finished.', M, y - 14, half, 'cell')
    x2 = M + half + 22
    caps(c, 'The Due slicer says when', x2, y, color=PLUM); rule(c, x2, y - 7, half, PLUM, 1.1)
    yr = P(c, '<b>Overdue, Today, This week, Next week, Later</b> sort the work inside a tab by its date. A task in Waiting can be overdue too, which is why both exist.', x2, y - 14, half, 'cell')
    y = min(yl, yr) - 16
    caps(c, 'Quick add understands plain words', M, y, color=PLUM)
    y -= 6
    m = lambda s: '<font name="Mono" size="8.4" color="#0F1E45">%s</font>' % s
    y = table(c, M, y, [262, 241], [
        ['You type', 'DueDesk makes'],
        [m('Call the landlord tomorrow !high @personal'), 'Call the landlord. Due tomorrow, High priority, in Personal.'],
        [m('Send the weekly report fri #reports'), 'Send the weekly report. Due on Friday, category Reports.'],
    ], color=PLUM, pad=4.5)
    P(c, '<b>Dates:</b> today, tomorrow, mon to sun, next tue, next week, in 3 days, 14 mar.   <b>Priority:</b> !c  !h  !n  !l.   '
         '<b>Category:</b> # and the first letters.   <b>Space:</b> @ and the first letters.', M, y - 7, CW, 'small')
    c.showPage()


def open_item(c):
    page(c, PG['open'], 'Daily use', PLUM)
    y = h1(c, 'Opening an item', H - 62, 'Click a row and it opens in a window over the page. The list behind it keeps its width and its place, so nothing jumps.')
    y -= 20
    crop = (0.1, 0.03, 0.9, 0.72)
    hh = shot(c, 'open-center', M, y, CW, crop=crop)
    marks_on(c, 'open-center', ['acts', 'step', 'title', 'next', 'subs', 'props', 'close'], M, y, CW, hh, PLUM, crop=crop)
    y -= hh + 18
    y = legend(c, [
        ('Complete, snooze, pin', 'Pin puts the task in Focus on Today. The three dots hold Make a copy, Waiting on someone, the matrix box and Delete.'),
        ('Step through', 'The arrows, or J and K, move to the next and previous item without closing the window.'),
        ('Title', 'Click it to rename the task.'),
        ('Next step', 'One line on what happens next. It can show on the row.'),
        ('Checklist', 'Break the task into steps. The row shows how many are done.'),
        ('Facts', 'Due, start, priority, category, space, type, person and a link. Each one changes in place.'),
        ('Close', 'Also Esc, or a click outside the window. Notes and the linked mail are further down.'),
    ], y, PLUM, split=4)
    y -= 14
    caps(c, 'Prefer another way? There are four', M, y, color=PLUM); rule(c, M, y - 7, CW, PLUM, 1.1)
    y -= 18
    gap = 14
    w = (CW - 2 * gap) / 3
    items = [('open-sheet', 'Side sheet', 'Slides in over the right edge. The list stays as it is.'),
             ('open-inline', 'In the list', 'Opens under its own row and pushes the rest down.'),
             ('open-dock', 'Docked', 'A fixed column beside the list, for wide screens.')]
    bottoms = []
    for k, (n, t, b) in enumerate(items):
        x = M + k * (w + gap)
        h2_ = shot(c, n, x, y, w, crop=(0, 0, 1, 0.78), maxw=900)
        bottoms.append(P(c, '<font name="SansB" color="#0F1E45">%s.</font> %s' % (t, b), x, y - h2_ - 8, w - 2, 'cap'))
    y = min(bottoms) - 12
    P(c, 'Choose in <b>Settings, Layout, When you open an item</b>. On a phone an item always opens full screen, and Back closes it.', M, y, CW, 'small')
    c.showPage()
