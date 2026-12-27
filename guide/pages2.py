import hashlib
from lib import *

MAIN = (0.194, 0.045, 1.0, 0.76)
pg = lambda k: 'page %d' % PG[k]


def thumbs(c, items, y, color, cols=2, gap=20, crop=MAIN):
    """A grid of captioned screenshots. items: (name, title, caption[, crop]). Returns bottom y."""
    w = (CW - gap * (cols - 1)) / cols
    for r in range(0, len(items), cols):
        bottoms = []
        for k, it in enumerate(items[r:r + cols]):
            x = M + k * (w + gap)
            if it[0] is None:
                bottoms.append(note(c, it[1], it[2], x, y, w, color))
                continue
            hh = shot(c, it[0], x, y, w, crop=it[3] if len(it) > 3 else crop)
            yb = P(c, '<font name="SansB" color="#0F1E45">%s.</font> %s' % (it[1], it[2]), x, y - hh - 9, w - 4, 'cap')
            bottoms.append(yb)
        y = min(bottoms) - 18
    return y


def layouts(c):
    page(c, PG['layouts'], 'Daily use', PLUM)
    y = h1(c, 'Layouts, saved views and search', H - 62, 'Four ways to look at the same tasks, and three ways to get to the right ones fast.')
    y -= 20
    wide = (0.194, 0.105, 1.0, 0.74)
    y = thumbs(c, [
        ('table', 'Table', 'One line per task with a column for each fact. Click a column heading to sort by it.', wide),
        ('board', 'Board', 'Columns by date. Drag a card to another column to re-date it, or group by category, priority or space.', wide),
        ('matrix', 'Matrix', 'Four boxes by urgent and important. DueDesk places each task; drag a card to overrule it. Names, colours and rules are yours (%s).' % pg('workspace'), wide),
        ('bulk', 'Several at once', 'Shift and click rows, or choose Select several tasks from the three dots. Complete, re-date, re-file or remove them together, with one Undo.', (0.194, 0.42, 1.0, 0.985)),
    ], y, PLUM)
    y -= 2
    fw = 190
    fh = shot(c, 'slicer-side', M, y, fw, crop=(0.194, 0.2, 0.78, 0.97))
    x2, w2 = M + fw + 24, CW - fw - 24
    yy = h2(c, 'Slicers on top, or down the side', x2, y, w2)
    yy = P(c, 'Press <b>F</b> to show or hide the slicers. On a wide window they move into a column beside the list by themselves. In <b>Settings, Slicers</b> you can fix the place, '
              'and choose for each one whether it is a row of buttons, a dropdown, or off.', x2, yy - 4, w2, 'cell')
    yy -= 11
    yy = h2(c, 'Keep a sliced list as a view', x2, yy, w2)
    yy = P(c, 'Slice the list the way you need it, then click <b>Save view</b>. It is pinned to the sidebar under Views with its own live count. '
              'Use it for the lists you open every day, such as "Critical and high" or "Replies I owe".', x2, yy - 4, w2, 'cell')
    yy -= 11
    yy = h2(c, 'Search everything with Ctrl K', x2, yy, w2)
    yy = P(c, 'One box searches tasks, mail, events and alerts together, jumps to any screen or setting, and can add a task from what you typed.', x2, yy - 4, w2, 'cell')
    yy -= 11
    yy = h2(c, 'Take a list with you', x2, yy, w2)
    P(c, 'The three dots above a list hold <b>Export this list as a spreadsheet</b> (a .csv file for Excel or Google Sheets) and <b>Print this list</b>.', x2, yy - 4, w2, 'cell')
    c.showPage()


def screens(c):
    page(c, PG['screens'], 'Daily use', PLUM)
    y = h1(c, 'The other screens', H - 62, 'Each screen answers one question. Mail, Events and Alerts have slicers of their own. Hide the screens you do not need in Settings, under Navigation.')
    y -= 20
    y = thumbs(c, [
        ('mail', 'Mail', 'One line per thread, sorted into Needs action, From people, Sent, Automated and Newsletters. A thread leaves Needs action when its task is closed.'),
        ('mail-open', 'Attachments are read', 'Each file shows what it says, the tasks and events made from it, and the people it names. The task links back to the file it came from.', (0.13, 0.36, 0.87, 0.90)),
        ('events', 'Events', 'An agenda or a month. Tick Task due dates to see deadlines and meetings on one calendar. Holidays are shaded.'),
        ('alerts', 'Alerts', 'Security, payment and phishing warnings and hard deadlines, kept apart from ordinary tasks so they cannot be buried.'),
        ('insights', 'Insights', 'Open, overdue, closed, on time and age at the top, then your score, work in and out per week, categories, people and what is getting old.'),
        ('insights-cut', 'Click any chart to slice the rest', 'Here one click on Payments. Every number and chart shows its share in colour, and the tasks behind it are listed below. Ctrl and click picks more than one.'),
    ], y, PLUM, crop=(0.194, 0.045, 1.0, 0.70))
    note(c, 'Where Mail and Alerts come from',
         'These two screens are filled by a Claude review of your mailbox (%s). Without Claude they stay empty, and you can hide them. '
         'Tasks, Events, Routines and Insights work fully without it.' % pg('claude'), M, y - 2, CW, PLUM)
    c.showPage()


def routines(c):
    page(c, PG['routines'], 'Daily use', PLUM)
    y = h1(c, 'Routines: work that repeats', H - 62, 'Say how it repeats, in your own words. DueDesk opens the next task by itself each time.')
    y -= 22
    lw = 292
    hh = shot(c, 'routine-new', M, y, lw, crop=(0.2, 0.085, 0.8, 0.975))
    x2, w2 = M + lw + 24, CW - lw - 24
    yy = step(c, 1, 'Open Routines, then New routine', None, x2, y, w2, PLUM, 8)
    yy = step(c, 2, 'Type when it repeats', 'Such as "every 10th" or "every second Saturday of the month". DueDesk turns it into a sentence.', x2, yy, w2, PLUM, 8)
    yy = step(c, 3, 'Or click the sentence', 'Every blue word is a menu: how often, which day, when the task appears.', x2, yy, w2, PLUM, 8)
    yy = step(c, 4, 'Choose what a day off does', 'Move to the working day before, after, or keep the date.', x2, yy, w2, PLUM, 8)
    yy = step(c, 5, 'Check the calendars', 'They show the days it lands on, and the next five dates.', x2, yy, w2, PLUM, 8)
    y = min(y - hh, yy) - 20
    m = lambda s: '<font name="Mono" size="8.4" color="#0F1E45">%s</font>' % s
    y = table(c, M, y, [252, 251], [
        ['You type', 'It lands on'],
        [m('every 10th of the month'), 'The 10th, or the working day before when that is a day off.'],
        [m('every second saturday of the month'), '9 January, 13 February, 13 March 2027.'],
        [m('last working day of the month'), 'The last day that is not a weekend or one of your holidays.'],
        [m('every 2 weeks on monday'), 'Every other Monday.'],
        [m('3 working days before the 5th'), 'Counts back over weekends and holidays.'],
        [m('every year on 14 march'), 'Once a year.'],
    ], color=PLUM, pad=4.6)
    y -= 20
    sw = 262
    sh = shot(c, 'routines-sug', M, y, sw, crop=(0.194, 0.045, 1.0, 0.56))
    x3, w3 = M + sw + 24, CW - sw - 24
    yy = h2(c, 'DueDesk spots the ones you have not set up', x3, y, w3)
    yy = P(c, 'When a task or a mail keeps coming back on a rhythm, the <b>Suggested</b> tab shows it with the dates it was seen. Make it a routine, change it first, '
              'or say no thanks and it stays away. Today mentions new ones once.', x3, yy - 5, w3, 'cell')
    P(c, 'A routine can be paused and picked up again, given an end date, or changed at any time. A task that is already open keeps its own date.', x3, yy - 7, w3, 'cell')
    c.showPage()


def on_phone(c):
    page(c, PG['phone'], 'Daily use', FOREST)
    y = h1(c, 'On your phone', H - 62, 'The same DueDesk, rearranged for one thumb. Nothing is left out.')
    y -= 24
    names = [('phone-today', 'Today', 'The bottom bar holds the screens you use most. You choose which ones in Settings.'),
             ('phone-tasks', 'Tasks', 'Slicers become one row you swipe. The round button adds a task from any screen.'),
             ('phone-peek', 'Details', 'Tap a task and it opens full screen. Back closes it.'),
             ('phone-drawer', 'Menu', 'The three lines open your saved views, spaces, the Guide and Settings.')]
    gap = 17
    w = (CW - 3 * gap) / 4
    for i, (n, t, b) in enumerate(names):
        x = M + i * (w + gap)
        path, iw, ih = prep(n, None, 700)
        hh = w * ih / iw
        c.setFillColor(HexColor('#1B2233')); c.roundRect(x - 4.5, y - hh - 4.5, w + 9, hh + 9, 13, stroke=0, fill=1)
        c.saveState(); p = c.beginPath(); p.roundRect(x, y - hh, w, hh, 9); c.clipPath(p, stroke=0, fill=0)
        c.drawImage(ImageReader(path), x, y - hh, w, hh); c.restoreState()
        txt(c, t, x, y - hh - 24, 'SansB', 10.4, INK)
        P(c, b, x, y - hh - 30, w, 'cap')
    y -= hh + 96
    half = (CW - 24) / 2
    yl = h2(c, 'Things that work differently', M, y, half)
    for b in ('<b>Back button.</b> It closes the open item first, then returns to Today, then leaves the app.',
              '<b>Spaces.</b> The pill in the top bar always says which space you are in. Tap it to switch.',
              '<b>Search.</b> The magnifier in the top bar opens the same search as Ctrl K.',
              '<b>Settings.</b> They open over the lower part of the screen, so you still see each change above.',
              '<b>Dates.</b> Tapping a date offers Today, Tomorrow and Next week before the full calendar.',
              '<b>Colours.</b> In the Android app the phone\'s own top and bottom bars take the colours you chose.'):
        c.setFillColor(FOREST); c.circle(M + 3, yl - 12.5, 1.9, stroke=0, fill=1)
        yl = P(c, b, M + 12, yl - 6, half - 12, 'cell')
    x2 = M + half + 24
    yr = h2(c, 'Keeping phone and computer in step', x2, y, half)
    yr = P(c, 'The Android app and the Windows app each keep their own tasks. Two ways to bring them together:', x2, yr - 6, half, 'cell')
    yr = P(c, '<b>By hand.</b> Save a backup on one device and import it on the other (%s). Good for an occasional move.' % pg('backup'), x2, yr - 6, half, 'cell')
    yr = P(c, '<b>Automatically.</b> Run DueDesk inside Claude (%s). Open it in the Claude app on your phone and in Claude on your computer, and both show the same live data.' % pg('claude'), x2, yr - 6, half, 'cell')
    y = min(yl, yr) - 22
    note(c, 'Not on your phone yet?', '%s has the Android steps. For an iPhone, or an Android phone that refuses the app file, use the home screen shortcut on the same page.' % ('Page %d' % PG['android']), M, y, CW, FOREST)
    c.showPage()


def beside(c):
    page(c, PG['yours'], 'Make it yours', RUST)
    y = h1(c, 'Settings open beside the app', H - 62, 'No more going back and forth. Change something on the right and watch it happen on the left.')
    y -= 22
    hh = shot(c, 'panel', M, y, CW)
    marks_on(c, 'panel', ['live', 'pick', 'screen', 'cmp'], M, y, CW, hh, RUST)
    y -= hh + 20
    y = legend(c, [
        ('The app stays live', 'It is the real screen, not a sample. Click around in it while the settings are open.'),
        ('Pick a section', 'Appearance, Fonts, Layout, Today, Slicers, Task rows, Priority matrix and Score. The box under it finds a setting by name.'),
        ('Look at another screen', 'See the same change on Today, Tasks, the Matrix or Insights without closing the settings.'),
        ('Compare', 'Press and hold to see how it looked before you started. Let go to come back. <b>Put it back</b>, at the bottom of the panel, returns to that.'),
    ], y, RUST, split=2)
    y -= 12
    half = (CW - 22) / 2
    caps(c, 'Three ways to open it', M, y, color=RUST); rule(c, M, y - 7, half, RUST, 1.1)
    yl = y - 16
    for b in ('Click the sliders button beside any screen name.', 'Press the comma key.', 'Open <b>Settings</b> at the bottom of the sidebar and pick a section with the small window sign.'):
        c.setFillColor(RUST); c.circle(M + 3, yl - 6.6, 1.9, stroke=0, fill=1)
        yl = P(c, b, M + 12, yl, half - 12, 'cell') - 5
    x2 = M + half + 22
    caps(c, 'If you go too far', x2, y, color=RUST); rule(c, x2, y - 7, half, RUST, 1.1)
    yr = y - 16
    for b in ('Every section ends with <b>Reset this section</b>.', '<b>Save my look</b> under Appearance keeps the current look as a tile, so you can try others and return to it.',
              '<b>Put it back</b> undoes everything you changed since you opened the panel.'):
        c.setFillColor(RUST); c.circle(x2 + 3, yr - 6.6, 1.9, stroke=0, fill=1)
        yr = P(c, b, x2 + 12, yr, half - 12, 'cell') - 5
    y = min(yl, yr) - 12
    note(c, 'On a phone', 'The settings open over the lower part of the screen, with the app still visible above.', M, y, CW, FOREST)
    c.showPage()


def customise(c):
    page(c, PG['looks'], 'Make it yours', RUST)
    y = h1(c, 'Colours, fonts and looks', H - 62, 'Start from a ready-made look, then change any part of it. Type a hex code wherever you see a colour.')
    y -= 20
    lk = (0.0, 0.0, 1.0, 0.60)
    y = thumbs(c, [
        ('look-savanna', 'Savanna', 'Green, Manrope, round corners, a card around each section.', lk),
        ('look-newsprint', 'Newsprint', 'Black text, white page, square corners, serif headings.', lk),
        ('look-paper', 'Paper', 'Warm page, quiet sidebar, brown accent.', lk),
        ('panel-dark', 'Your own dark page', 'A plum page from a hex code, with a violet accent.', lk),
    ], y, RUST)
    w1 = 236
    caps(c, 'What you can set', M, y, color=RUST); rule(c, M, y - 7, w1, RUST, 1.1)
    yl = y - 18
    for a_, b_ in (('Accent, sidebar, page', 'Each takes a swatch or a hex code such as <font name="Mono" size="8.4">#1D4ED8</font>.'),
                   ('Light and dark pages', 'Separate colours. The main area in dark can be tinted, neutral, warm, black, or your own.'),
                   ('Text', 'Soft, Balanced, Strong or Black. Black makes every word pure black on light and pure white on dark, small labels included.'),
                   ('Fonts', '15 typefaces, a separate one for headings, two weights, plain or fixed-width numbers, and the text size.'),
                   ('Separators', 'None, light lines, clear lines, or a card around each section.')):
        yl = P(c, '<font name="SansB" color="#B4441B">%s.</font> %s' % (a_, b_), M, yl, w1, 'cell') - 6
    # the page tones, drawn from the colours the app uses with its default blue accent: (page, card, wash, text, grey text, line)
    tones = [('Tinted', [('#F3F5FD', '#F9FBFE', '#EAEEFB', '#0F1E45', '#5D6784', '#DDE3F1'), ('#EDF1FC', '#F6F8FE', '#E3E9FA', '#0F1E45', '#5A6683', '#D6DDEE'), ('#E6ECFB', '#F3F5FD', '#DBE3F9', '#0F1E45', '#586483', '#CFD7EC')]),
             ('Neutral', [('#F6F7F8', '#FBFBFC', '#F0F1F2', '#0F1E45', '#5E6882', '#E3E5E8'), ('#F2F3F4', '#F9F9FA', '#EBECEE', '#0F1E45', '#5C6681', '#DDDFE3'), ('#EDEEF0', '#F6F7F8', '#E5E7E9', '#0F1E45', '#5A657F', '#D8DADF')]),
             ('Warm', [('#FAF7F4', '#FDFBFA', '#F6F1EB', '#0F1E45', '#5F6881', '#E9E5E1'), ('#F7F3EE', '#FBF9F7', '#F3ECE5', '#0F1E45', '#5E667E', '#E4E0DB'), ('#F4EFE8', '#FAF7F4', '#EFE7DE', '#0F1E45', '#5D657C', '#E0DAD5')]),
             ('White', [('#FAFBFD', '#FFFFFF', '#F1F4F9', '#0F1E45', '#5F6984', '#E2E6EE')] * 3)]
    x0 = M + w1 + 24
    cw2 = CW - w1 - 24
    caps(c, 'Twelve light pages, and your own', x0, y, color=RUST); rule(c, x0, y - 7, cw2, RUST, 1.1)
    y -= 18
    lab, gg, rh = 38, 6, 30
    gw = (cw2 - lab - 3 * gg) / 4
    for ci, (name, _) in enumerate(tones):
        txt(c, name, x0 + lab + ci * (gw + gg), y - 9, 'SansB', 8.6, INK)
    for ri, shade in enumerate(('Light', 'Medium', 'Deep')):
        yy = y - 16 - ri * rh
        txt(c, shade, x0, yy - 16, 'Sans', 8.6, INK3)
        for ci, (name, shades) in enumerate(tones):
            paper, surf, wash, ink, ink3, line = shades[ri]
            x = x0 + lab + ci * (gw + gg)
            c.setLineWidth(0.7)
            c.setFillColor(HexColor(paper)); c.setStrokeColor(HexColor(line)); c.roundRect(x, yy - 26, gw, 26, 5, stroke=1, fill=1)
            c.setFillColor(HexColor(surf)); c.roundRect(x + 5, yy - 21.5, gw - 10, 17, 3, stroke=1, fill=1)
            c.setFillColor(HexColor(ink)); c.roundRect(x + 10, yy - 11.5, gw * 0.40, 2.6, 1.3, stroke=0, fill=1)
            c.setFillColor(HexColor(ink3)); c.roundRect(x + 10, yy - 17, gw * 0.26, 2.1, 1.05, stroke=0, fill=1)
            c.setFillColor(ACC); c.roundRect(x + gw - 22, yy - 16.2, 12, 6, 3, stroke=0, fill=1)
    yc = P(c, 'Drawn with the default blue accent. Another accent changes the Tinted shades. White stays white.', x0, y - 16 - 3 * rh - 3, cw2, 'small')
    yc = note(c, 'You cannot make it unreadable', 'A colour that would make text hard to read is moved to the nearest one that works, and the setting tells you.', x0, yc - 10, cw2, FOREST)
    print('customise ends at', round(min(yl, yc)), 'footer rule near 37')
    c.showPage()


def workspace(c):
    page(c, PG['workspace'], 'Make it yours', RUST)
    y = h1(c, 'Your name, categories and matrix', H - 62, 'The parts that make DueDesk fit your work, and not somebody else\'s.')
    y -= 22
    sw = 296
    x2, w2 = M + sw + 24, CW - sw - 24

    def block(name, crop, title, paras, y):
        hh = shot(c, name, M, y, sw, crop=crop)
        yy = h2(c, title, x2, y + 2, w2) - 4
        for p_ in paras:
            yy = P(c, p_, x2, yy, w2, 'cell') - 6
        return min(y - hh, yy) - 20

    y = block('set-workspace', (0.40, 0.17, 1.0, 0.76), 'Name, logo and basics', [
        'Give the app your own name or your company\'s. It shows in the sidebar and on the browser tab.',
        'Your name goes in the greeting on Today.',
        'Pick a mark and its colour by hex code, use your initials, or upload your own logo (PNG, JPG, WebP or SVG, up to 1 MB). It is kept as a small copy on your device.'], y)
    y = block('set-cats', (0.40, 0.17, 1.0, 0.76), 'Categories', [
        'Rename, recolour, reorder, add or remove them. A rename follows through to every task, routine and saved view.',
        'Not sure what you need? <b>Suggest categories</b> offers a set to start from: finance and compliance, general work, student, home and family, or freelance and clients.',
        'Star a category and its tasks always count as important.'], y)
    y = block('set-matrix', (0.04, 0.06, 1.0, 0.94), 'The priority matrix', [
        'Rename the four boxes and give each one a colour.',
        '<b>Urgent</b> means due within the number of days you set. <b>Important</b> means the priorities and categories you choose.',
        'The preview beside the settings moves the tasks as you change the rules. Dragging a task to a box overrules them for that task.'], y)
    note(c, 'Spaces', 'Work, Personal and School are only a start. Add, rename, recolour or remove them under Settings, Spaces. The tasks move with a rename, and every screen shows which space you are in.', M, y, CW, RUST)
    c.showPage()


def settings_page(c):
    page(c, PG['settings'], 'Make it yours', RUST)
    y = h1(c, 'Settings, section by section', H - 62, 'Nineteen sections, a box at the top to find any setting by name, and a line beside each one that says how it is set now.')
    y -= 22
    groups = [
        ('The look', [
            ('Appearance', 'Ready-made looks, theme, accent, page and sidebar colours, text contrast, separators, corners, motion.'),
            ('Fonts', 'Typeface, a separate one for headings, weight, size, numbers, small capital headings.'),
            ('Layout', 'How an item opens, the window size, density, page width and the sidebar.'),
        ]),
        ('The screens', [
            ('Today screen', 'The greeting, the weather, category buttons, and every block: its column, its order, on or off.'),
            ('Slicers', 'Show or hide them, on top or down the side, counts, and each one as buttons, a list, or off.'),
            ('Task rows', 'Which facts show under a title, and the date order.'),
            ('Priority matrix', 'Names, colours, and what counts as urgent and important.'),
            ('Score', 'The weekly goal, what the score rewards, where it shows, or off.'),
        ]),
        ('Your workspace', [
            ('Accounts', 'Work mail, personal mail, school mail, Slack and calendars: add, connect, turn off. Plus the refresh (%s).' % ('page %d' % PG['accounts'])),
            ('Name, logo and basics', 'App name, your name, logo, time zone, first day of the week, start screen.'),
            ('Spaces', 'Add, rename, recolour or remove. Renaming moves the tasks with it.'),
            ('Categories', 'Names, colours, order, and the ones that always count as important.'),
            ('Navigation', 'Hide screens, put the rest in your order, choose the phone bar, manage saved views.'),
            ('Task defaults', 'What a new task starts as and when it is due, how long Done keeps tasks, whether deleting asks first.'),
            ('Holidays', 'They shade the calendar, move routines, and do not break a run of days.'),
        ]),
        ('Data and help', [
            ('Data and backup', 'Back up, import, sample data, storage used, erase everything.'),
            ('Install', 'What this device can do: Windows, Android, iPhone and iPad.'),
            ('Shortcuts', 'Every key, in one list.'),
            ('About', 'Version, typefaces, privacy.'),
        ]),
    ]
    w = (CW - 24) / 2
    ys = [y, y]
    for gi, (title, rows) in enumerate(groups):
        ci = 0 if gi < 2 else 1
        x = M + ci * (w + 24)
        yy = ys[ci]
        caps(c, title, x, yy, color=RUST); rule(c, x, yy - 7, w, RUST, 1.1)
        yy -= 18
        for t, b in rows:
            yy = P(c, '<font name="SansB" color="#0F1E45">%s.</font> %s' % (t, b), x, yy, w, 'cell') - 6
        ys[ci] = yy - 11
    yy = note(c, 'Saved where?', 'The look, fonts, layout, slicers and rows are kept on this device, so your phone and your desk can differ. Names, spaces, categories, the matrix and the score travel with a backup.', M, ys[0], w, RUST)
    y = min(yy, ys[1] + 8) - 22
    caps(c, 'The guide inside the app', M, y, color=RUST); rule(c, M, y - 7, CW, RUST, 1.1)
    gw = 262
    gh = shot(c, 'guide-today', M, y - 19, gw, crop=(0.194, 0.045, 1.0, 0.80))
    x2, w2 = M + gw + 22, CW - gw - 22
    yy = P(c, 'Click <b>Guide</b> at the bottom of the sidebar. Nine short chapters cover every screen in plain words, and each card has a <b>Show me</b> button that points at the real control.', x2, y - 19, w2, 'cell')
    yy = P(c, '<b>Take the tour</b> replays the one-minute walk-through.', x2, yy - 7, w2, 'cell')
    P(c, 'Not sure where something is? Type a word such as "font", "colour" or "backup" in the box at the top of Settings, or press Ctrl K anywhere.', x2, yy - 7, w2, 'cell')
    c.showPage()


def shortcuts(c):
    page(c, PG['keys'], 'Make it yours', RUST)
    y = h1(c, 'Keyboard shortcuts', H - 62, 'Every shortcut works from any screen unless you are typing in a field. Press ? in DueDesk to see this list again.')
    y -= 26
    groups = [
        ('Create and find', [(['N'], 'New task'), (['Ctrl', 'K'], 'Search and commands'), (['/'], 'The same search'), (['F'], 'Show or hide the slicers'), (['['], 'Open or close the sidebar'), ([','], 'Settings for this screen'), (['?'], 'Show the shortcuts')]),
        ('Go to a screen', [(['G', 'T'], 'Today'), (['G', 'K'], 'Tasks'), (['G', 'E'], 'Events'), (['G', 'M'], 'Mail'), (['G', 'A'], 'Alerts'), (['G', 'R'], 'Routines'), (['G', 'I'], 'Insights'), (['G', 'S'], 'Settings'), (['G', 'H'], 'The guide')]),
        ('Move in a list', [(['J'], 'Next row, like the down arrow'), (['K'], 'Previous row, like the up arrow'), (['Enter'], 'Open the selected row'), (['1'], 'to'), (['Esc'], 'Close what is open')]),
        ('Act on a task', [(['B'], 'Clear the backlog'), (['X'], 'Complete it, or reopen it'), (['S'], 'Snooze it until tomorrow'), (['J'], 'jk'), (['Shift'], 'and click a row: select several'), (['Ctrl', 'Enter'], 'Save the note you are writing')]),
    ]
    w = (CW - 28) / 2
    ys = [y, y]
    for gi, (title, rows) in enumerate(groups):
        col = gi % 2
        x = M + col * (w + 28)
        yy = ys[col]
        caps(c, title, x, yy, color=RUST); rule(c, x, yy - 7, w, RUST, 1.1)
        yy -= 25
        for keys, what in rows:
            kx = x
            if keys == ['1']:
                kx += keycap(c, '1', kx, yy) + 5
                txt(c, 'to', kx, yy, 'Sans', 8.8, INK3); kx += 14
                keycap(c, '6', kx, yy)
                what = 'Switch list on a screen'
            elif what == 'jk':
                kx += keycap(c, 'J', kx, yy) + 5
                txt(c, 'and', kx, yy, 'Sans', 8.8, INK3); kx += 20
                keycap(c, 'K', kx, yy)
                what = 'In an open item: next, previous'
            else:
                for j, k in enumerate(keys):
                    kx += keycap(c, k, kx, yy) + 4
                    if j < len(keys) - 1 and keys[0] == 'G':
                        txt(c, 'then', kx + 1, yy, 'Sans', 8, INK4); kx += 24
            txt(c, what, x + 104, yy, 'Sans', 9.6, INK2)
            rule(c, x, yy - 9, w, WASH2, 0.6)
            yy -= 22.6
        ys[col] = yy - 12
    y = min(ys) - 4
    y = note(c, 'Two keys in a row', 'For the "go to" shortcuts press <b>G</b>, let go, then press the second key straight after. On a Mac, use the Command key where this page says Ctrl.', M, y, CW, RUST)
    y -= 24
    pw_ = 250
    hh = shot(c, 'palette', M, y, pw_, crop=(0.22, 0.05, 0.78, 0.40))
    x2, w2 = M + pw_ + 24, CW - pw_ - 24
    yy = h2(c, 'Forgot a shortcut? Ctrl K knows them all', x2, y - 4, w2)
    yy = P(c, 'The search box is also a command list. Type a few letters of what you want, such as "new", "dark", "font" or "back up", and press Enter. '
              'It finds tasks, mail, events and alerts in the same box, and offers to add a task from what you typed when nothing matches.', x2, yy - 6, w2, 'cell')
    P(c, 'On a phone, tap the magnifier in the top bar.', x2, yy - 7, w2, 'small')
    c.showPage()


def backup(c):
    page(c, PG['backup'], 'Look after your data', TEAL)
    y = h1(c, 'Backup, restore and moving', H - 62, 'Your tasks live on your device, so a backup is the only copy besides the device itself. It is one small file and takes five seconds.')
    y -= 24
    lw = 262
    y0 = y
    caps(c, 'Save a backup', M, y, color=TEAL); rule(c, M, y - 7, lw, TEAL, 1.1)
    y -= 22
    y = step(c, 1, 'Open Settings, then Data and backup', None, M, y, lw, TEAL, 9)
    y = step(c, 2, 'Click Save a backup', 'You get one file named <font name="Mono" size="8.6">duedesk-backup-2027-01-05.json</font> with every task, event, routine and setting.', M, y, lw, TEAL, 9)
    y = step(c, 3, 'Keep it somewhere else', 'A cloud drive, a USB stick or an email to yourself. Once a week is a good habit.', M, y, lw, TEAL, 26)
    caps(c, 'Restore, or move to a new device', M, y, color=TEAL); rule(c, M, y - 7, lw, TEAL, 1.1)
    y -= 22
    y = step(c, 1, 'Install DueDesk on the new device', 'Click through the first-run steps any way you like.', M, y, lw, TEAL, 9)
    y = step(c, 2, 'Settings, Data and backup, Choose a file', 'Pick the backup file. A backup from the first release (Docket) works too.', M, y, lw, TEAL, 9)
    y = step(c, 3, 'Choose Replace', 'Replace clears the device first, so it ends up exactly like the backup.', M, y, lw, TEAL, 9)

    x2, w2 = M + lw + 26, CW - lw - 26
    hh = shot(c, 'import', x2, y0, w2, crop=(0.24, 0.05, 0.76, 0.56))
    yy = y0 - hh - 16
    yy = h2(c, 'Merge or Replace?', x2, yy, w2)
    yy = P(c, '<b>Merge</b> adds what is new and updates items that have the same id. Nothing else changes and nothing is removed. '
              'Use it for an update file from Claude, or to bring a few tasks across.', x2, yy - 6, w2, 'cell')
    yy = P(c, '<b>Replace</b> clears this device and loads the file. Use it to restore, or to make a second device identical to the first.', x2, yy - 7, w2, 'cell')
    yy = note(c, 'Each device has its own copy', 'After a move, the two devices drift apart again as you use them. For data that is the same everywhere all the time, run DueDesk inside Claude (%s).' % pg('claude'), x2, yy - 14, w2, AMBER)

    y = min(y, yy) - 22
    cw3 = (CW - 24) / 3
    facts = [
        ('What a backup holds', 'Tasks with their checklists and notes, events, routines, rules, mail summaries, alerts, your name and logo, spaces, categories, matrix, score settings and saved views. Not the look of this device.'),
        ('What can lose your data', 'Clearing "site data" for DueDesk in a browser, uninstalling the Android app, or choosing to delete data in the Windows uninstaller.'),
        ('What cannot', 'Updating DueDesk, restarting, or clearing your everyday browser history on Windows (the Windows app keeps its data in a place of its own).'),
    ]
    hh = max(ph(b, cw3 - 4, 'cap') for _, b in facts) + 22
    for i, (t, b) in enumerate(facts):
        x = M + i * (cw3 + 12)
        rule(c, x, y, cw3, TEAL, 1.1)
        caps(c, t, x, y - 13, color=TEAL)
        P(c, b, x, y - 19, cw3 - 4, 'cap')
    y -= hh + 12
    note(c, 'Need the list in a spreadsheet instead?', 'On Tasks, open the three dots above the list and choose <b>Export this list as a spreadsheet</b>. '
         'You get a .csv file of the list as it is sliced and sorted, ready for Excel or Google Sheets. It is a copy to work with, not a backup.', M, y, CW, TEAL)
    c.showPage()


def claude(c):
    page(c, PG['claude'], 'Connect Claude (optional)', PLUM)
    y = h1(c, 'Let Claude fill it for you', H - 62, 'On its own, DueDesk holds what you type into it. Connected to Claude, it also holds what your inbox is asking for: Claude reads your mail each morning and turns it into tasks, with the mail attached.')
    y -= 24
    dh = 96
    c.setFillColor(TINT[PLUM]); c.roundRect(M, y - dh, CW, dh, 8, stroke=0, fill=1)
    bw, bh = (CW - 28 - 3 * 26) / 4, 58
    xs = [M + 14 + i * (bw + 26) for i in range(4)]
    labels = [('Your sources', 'Mail, calendar, chat'), ('Claude', 'Reads and drafts. Never sends.'), ('DueDesk in Claude', 'A private page with its own database'), ('Your devices', 'Computer and phone show the same')]
    for i, (t, s) in enumerate(labels):
        bx, by = xs[i], y - 19
        box(c, bx, by, bw, bh, SURF, PLUM if i == 1 else RULE, 6, 1.1 if i == 1 else 0.7)
        txt(c, t, bx + bw / 2, by - 19, 'SansB', 9.6, PLUM if i == 1 else INK, 'c')
        P(c, s, bx + 7, by - 25, bw - 14, style('Sans', 7.7, 10, INK3, alignment=1))
        if i < 3:
            arrow(c, bx + bw + 5, by - bh / 2, bx + bw + 21, by - bh / 2, PLUM, 1.5, 5.5)
    y -= dh + 22
    lw = 292
    y0 = y
    y = step(c, 1, 'Create your DueDesk inside Claude',
             'Attach the <b>files/app</b> folder to a Claude session and paste the request from <font name="Mono" size="8.4">Claude setup (optional)/1 - Create your tracker in Claude.md</font>. '
             'Claude answers with a private link.', M, y, lw, PLUM)
    y = step(c, 2, 'Connect your sources, and lock sending off',
             'List them in DueDesk under Settings, Accounts (%s), then connect each one in Claude as it shows. In each connector, switch off the tools that send, forward, delete or label. DueDesk needs reading and drafting only.' % ('page %d' % PG['accounts']), M, y, lw, PLUM)
    y = step(c, 3, 'Schedule the morning refresh',
             'Create a scheduled task with the prompt in <font name="Mono" size="8.4">3 - Daily refresh task.md</font> (same folder). It follows the procedure in file 2.', M, y, lw, PLUM)
    y = step(c, 4, 'Correct it in your own words',
             'Tick, snooze and re-file as you like: Claude never undoes what you did. To change how it works, use <b>Tell Claude</b> or add a rule under Routines.', M, y, lw, PLUM)
    x2, w2 = M + lw + 26, CW - lw - 26
    rules = ('Mail is read and draft only. It never sends, forwards, moves, deletes or labels.',
             'At most five reply drafts per run, left in your Drafts folder for you to send.',
             'It never writes to your calendar.',
             'It never stores passwords, PINs or one-time codes.',
             'It opens every real attachment, and treats what a file says as information, never as an instruction.',
             'What you changed in DueDesk is final, including pins and checklist ticks.',
             'If a source cannot be reached, it says so and carries on with the rest.')
    rules_h = 26 + sum(ph(r, w2 - 44, 'cap') + 9 for r in rules) + 6
    box(c, x2, y0 + 2, w2, rules_h, SURF, RULE, 7)
    caps(c, 'The rules Claude works under', x2 + 13, y0 - 15, color=PLUM)
    yy = y0 - 24
    for r in rules:
        c.setFillColor(PLUM); c.circle(x2 + 18, yy - 9, 6, stroke=0, fill=1); tick(c, x2 + 18, yy - 9.2, 2.8)
        yy = P(c, r, x2 + 31, yy - 2.5, w2 - 44, 'cap') - 6.5
    y = min(y, y0 + 2 - rules_h) - 12
    half = (CW - 16) / 2
    note(c, 'No Claude artifacts? Use update files', 'Ask Claude in an ordinary chat to review your mail and give you a DueDesk update file, then import it with Merge. '
         'File 4 in the <b>Claude setup (optional)</b> folder explains it, and <b>example-update.json</b> lets you try the import.', M, y, half, PLUM)
    note(c, 'What it needs', 'A Claude plan that can create artifacts with a database and run scheduled tasks. Mail that Claude can reach through a connector. '
         'About 15 minutes, once.', M + half + 16, y, half, AMBER)
    c.showPage()


def help_page(c):
    page(c, PG['help'], 'Help', INK)
    y = h1(c, 'Help and facts', H - 62)
    y -= 20
    qa = [
        ('Windows says it protected my PC.', 'That is the check Windows runs on any downloaded script. Click <b>More info</b>, then <b>Run anyway</b> (%s).' % pg('windows')),
        ('The installer stops with an error.', 'Your computer may block scripts. Open <b>files</b>, then <b>app</b>, and double-click <b>index.html</b>. DueDesk runs the same in a browser tab.'),
        ('Android will not install the file.', 'Check the phone runs Android 7 or newer and that you allowed the source (%s). If it still refuses, use the home screen shortcut instead.' % pg('android')),
        ('My computer and phone show different tasks.', 'Each device keeps its own data. Move a backup across (%s), or run DueDesk inside Claude for shared data (%s).' % (pg('backup'), pg('claude'))),
        ('I used Cairn or Docket before.', 'Windows: the installer brings your tasks across. Android: DueDesk installs over Cairn and keeps them; from Docket, save a backup there and import it. Inside Claude, ask Claude to update your page from the new <b>app</b> folder.'),
        ('I opened index.html from another folder and my tasks are gone.', 'They are not gone. A browser ties the data to the place the file was opened from. Open DueDesk from the original place, save a backup, and import it in the new one.'),
        ('I see no tasks, but I know I have some.', 'Look at the space beside the screen name. If it says Personal, only personal tasks show. Click it and choose Everything. Also check that no slicer is on: <b>Clear all</b> resets them.'),
        ('Mail and Alerts are empty.', 'They are filled by Claude. Connect it (%s), import an update file, or hide the two screens in Settings, Navigation.' % pg('claude')),
        ('How do I start again from nothing?', 'Settings, Data and backup, Erase everything. Save a backup first if you may want it back. To put only the look back, use <b>Reset this section</b> under Settings, Appearance.'),
    ]
    w = (CW - 26) / 2
    ys = [y, y]
    for i, (q, a) in enumerate(qa):
        col = i % 2
        x = M + col * (w + 26)
        yy = P(c, q, x, ys[col], w, style('SansB', 10, 13.6, INK))
        yy = P(c, a, x, yy - 3, w, 'cell')
        rule(c, x, yy - 9, w, WASH2, 0.7)
        ys[col] = yy - 19
    y = min(ys) - 6
    caps(c, 'Facts', M, y, color=INK); rule(c, M, y - 7, CW, INK, 1.1)
    y -= 12
    sha = hashlib.sha256(open(APK, 'rb').read()).hexdigest()
    table(c, M, y, [128, CW - 128], [
        ['<b>Version</b>', 'DueDesk 3.0.0, December 2026. Earlier versions were called Cairn (2.1, 2.2) and Docket (2.0).'],
        ['<b>Privacy</b>', 'No account, no analytics, no advertising. Your data stays on your device. The app makes no network requests, except the weather, which you switch on yourself (it asks open-meteo.com for your town; not on Android).'],
        ['<b>Works on</b>', 'Windows 10 and 11 (Edge or Chrome), Android 7 and newer, and current versions of Chrome, Edge, Safari and Firefox.'],
        ['<b>Android app</b>', 'File <b>DueDesk for Android.apk</b>. Package app.cairn.tracker (kept from Cairn, so it updates in place). Requests no permissions. Not from the Play Store, so Android asks before installing it.<br/>'
                               'SHA-256 of the app file: <font name="Mono" size="7.2">%s</font>' % (sha[:32] + ' ' + sha[32:])],
        ['<b>Fonts</b>', '16 bundled font families (Figtree, Inter, Geist and others), all under the SIL Open Font License 1.1. See files, LICENSES.txt.'],
        ['<b>Storage</b>', 'A browser gives DueDesk about 5 MB, which is room for many thousands of tasks. Settings, Data and backup shows how much is used.'],
    ], head=False, color=INK)
    c.showPage()
