from lib import *
import math

pg = lambda k: 'page %d' % PG[k]
Pg = lambda k: 'Page %d' % PG[k]
WHEN_CROP = (0.204, 0.089, 0.796, 0.745)
CONNECT_CROP = (0.20, 0.085, 0.80, 0.755)


def field_(c, x, ytop, w, label, value, hot=False, h=17, mono=False):
    """One labelled field of a drawn form."""
    txt(c, label, x, ytop - 7, 'SansM', 6.6, INK3)
    box(c, x, ytop - 11, w, h, SURF, PLUM if hot else HexColor('#C9D0DE'), 3.5, 1 if hot else 0.7)
    txt(c, value, x + 7, ytop - 11 - h / 2 - 2.7, 'Sans', 7.6, INK)


def chat(c, x, ytop, w, text, h=30):
    """A chat box with a send button."""
    box(c, x, ytop, w, h, SURF, HexColor('#C9D0DE'), 9, 0.8)
    st = style('Sans', 8.6, 11.6, INK); th = ph(text, w - 44, st); P(c, text, x + 11, ytop - (h - th) / 2 + 1, w - 44, st)
    c.setFillColor(PLUM); c.circle(x + w - 15, ytop - h / 2, 8, stroke=0, fill=1)
    arrow(c, x + w - 15, ytop - h / 2 - 4, x + w - 15, ytop - h / 2 + 4.6, white, 1.2, 5.6)


def big(c, n, title, y):
    c.setFillColor(PLUM); c.circle(M + 13, y - 13, 13, stroke=0, fill=1)
    txt(c, str(n), M + 13, y - 17.6, 'SansB', 13, white, 'c')
    P(c, title, M + 36, y - 3, CW - 40, style('SerifB', 15, 19, INK))
    return y - 30


def setup(c):
    page(c, PG['claude'], 'Let Claude collect your tasks', PLUM)
    y = h1(c, 'Set it up in Claude, in three steps', H - 62,
           'DueDesk becomes a private page in your own Claude account. Claude fills it from your mail, chat and calendar.')
    y -= 16
    lw = 268; ix = M + lw + 24; iw = CW - lw - 24; tx = M + 36; tw = lw - 36
    # 1
    top = y; y = big(c, 1, 'Make a project', y)
    y = P(c, '<b>a.</b> On a computer, sign in to Claude and open <font name="MonoM" size="8.6" color="#7A2E8E">claude.ai/code/projects/browse</font>.<br/>'
             '<b>b.</b> Press <b>New project</b> (or <b>New</b>).<br/>'
             '<b>c.</b> In the box <b>Name</b>, type DueDesk.<br/>'
             '<b>d.</b> Next to <b>Context</b>, press the <b>+</b> and choose the file <b>DueDesk-%s.zip</b>. Do not unzip it.<br/>'
             '<b>e.</b> Press <b>Create project</b>.' % VER, tx, y - 2, tw, style(size=9.8, lead=15))
    fh = 128; ill_frame(c, ix, top, iw, fh, PLUM)
    box(c, ix + 14, top - 11, iw - 28, fh - 22, SURF, RULE, 6)
    txt(c, 'New project', ix + 25, top - 27, 'SansB', 9, INK)
    field_(c, ix + 25, top - 33, iw - 50, 'Name', 'DueDesk')
    txt(c, 'Context', ix + 25, top - 72, 'SansM', 6.6, INK3)
    txt(c, '+', ix + iw - 30, top - 72, 'SansB', 11, PLUM, 'c'); box(c, ix + 25, top - 76, 112, 17, TINT[PLUM], PLUM, 3.5, 0.9); file_icon(c, ix + 31, top - 90.5, 8.5, 11, PLUM); txt(c, 'DueDesk-%s.zip' % VER, ix + 45, top - 87.4, 'SansM', 7.6, PLUM)
    c.setFillColor(PLUM); c.roundRect(ix + iw - 98, top - 112, 73, 15, 4, stroke=0, fill=1); txt(c, 'Create project', ix + iw - 61.5, top - 107.4, 'SansB', 7.4, white, 'c')
    y = min(y, top - fh) - 17
    # 2
    top = y; y = big(c, 2, 'Send one sentence', y)
    y = P(c, 'The project opens with a message box at the bottom. Type this in it and send it:<br/><font name="SansB" color="#7A2E8E">%s</font>' % SAY, tx, y - 2, tw, style(size=9.8, lead=15))
    y = P(c, 'Claude builds your page and answers with a link, in a few minutes. If it asks whether it may go on, use a tool or make a scheduled task, say yes. Leave a message about "Setup recommendations" alone.', tx, y - 6, tw, 'cell')
    fh = 94; ill_frame(c, ix, top, iw, fh, PLUM); chat(c, ix + 14, top - 12, iw - 28, SAY, 40)
    box(c, ix + 14, top - 59, iw - 60, 25, SURF, RULE, 7); txt(c, 'Your DueDesk is ready:', ix + 25, top - 74.6, 'Sans', 8, INK2); txt(c, 'open it', ix + 25 + stringWidth('Your DueDesk is ready: ', 'Sans', 8), top - 74.6, 'SansB', 8, ACC)
    y = min(y, top - fh) - 17
    # 3
    top = y; y = big(c, 3, 'Answer the questions, then press Start collecting', y)
    y = P(c, '<b>a.</b> Open the link. DueDesk asks for its name, your areas of life, your accounts, <b>when your tasks should be ready</b>, and what you track. Press <b>Continue</b> after each.<br/>'
             '<b>b.</b> The last step shows your accounts. Press the button beside one that is not connected yet, such as <b>Connect Gmail</b> (%s). A company\'s own mailbox has none there: do %s later.<br/>'
             '<b>c.</b> Press <b>Start collecting</b>. If Claude asks whether DueDesk may use "Claude Code Remote", approve it.' % (pg('mail'), pg('pcmail')), tx, y - 2, tw, style(size=9.8, lead=15))
    y = P(c, 'Claude now reads your mail, and from then on at your time. You do not go back to the chat. If it did not start, the page says why, with <b>Try again</b> (%s).' % pg('fix') + '', tx, y - 6, tw, 'cell')
    sh = shot(c, 'ob-when', ix, top - 30, iw, crop=WHEN_CROP)
    y = min(y, top - 30 - sh) - 18
    half = (CW - 16) / 2
    a = note(c, 'You are done when', 'Today shows tasks you did not type, and the foot of the sidebar says when Claude last read your mail. '
             'To have it as an app: Settings, Install.', M, y, half, FOREST)
    b = note(c, 'What you need', 'A paid Claude plan, and the address of each mailbox you want read. Every kind can be connected (%s). "Page not found" in step 1? Your account has no Projects yet.' % pg('mail'), M + half + 16, y, half, AMBER)
    c.showPage()


IT_NOTE = ('Hello, please allow the Microsoft 365 connector of Claude (by Anthropic) for our organisation, or for my account. It needs a one-time admin consent: a Global Administrator opens '
           'https://claude.ai/customize/connectors, connects Microsoft 365 and accepts for the organisation. I use it to read my own mail and calendar.')


def mail(c):
    """Which way a mailbox goes, and the way that most of them go."""
    page(c, PG['mail'], 'Let Claude collect your tasks', PLUM)
    y = h1(c, 'Connect your mailboxes', H - 62, 'As many as you like. Look at how you open each one today.')
    y -= 18
    A, B = '<font color="#7A2E8E"><b>A.</b> Claude, directly</font>', '<font color="#0F766E"><b>B.</b> DueDesk Mail</font>'
    y = table(c, M, y, [196, 118, CW - 314], [
        ['How you open this mailbox today', 'Connect it with', 'Which password'],
        ['<b>Gmail</b>, at mail.google.com or in its app. Many work and school addresses are Gmail too', A, 'Your <b>normal</b> Google password, on the page of Google'],
        ['<b>Outlook</b>, at outlook.com or outlook.office.com', A, 'Your <b>normal</b> Microsoft password, on the page of Microsoft'],
        ['<b>Zoho Mail</b>, <b>Fastmail</b> or <b>Titan</b>', A, 'Your <b>normal</b> password, on their page'],
        ["Your <b>company's own mail</b>, such as mail.company.com, or a program that your IT person set up", B + '<br/>%s' % pg('pcmail'), 'Your <b>normal</b> work mail password, in the form of DueDesk Mail'],
        ['<b>Yahoo</b> or <b>iCloud</b>', B + '<br/>%s' % pg('pcmail'), 'An <b>app password</b>, see %s' % pg('pchelp')],
        ['You do not know', 'Choose <b>Not sure</b>', 'Claude finds out and tells you'],
    ], color=PLUM)
    y -= 18
    lw = 262; ix = M + lw + 24; iw = CW - lw - 24
    caps(c, 'A. Claude, directly', M, y, color=PLUM); rule(c, M, y - 7, CW, PLUM, 1.1)
    y -= 20; top = y
    y = P(c, 'Your computer can be off. Do this once for each mailbox:', M, y, lw, 'cell') - 8
    y = step(c, 1, 'Open the list of connectors', 'Go to <font name="MonoM" size="8.6" color="#7A2E8E">claude.ai/customize/connectors</font>.', M, y, lw, PLUM, 9)
    y = step(c, 2, 'Press Connect', 'It is next to <b>Gmail</b>, <b>Microsoft 365</b>, <b>Zoho Mail</b>, <b>Fastmail</b> or <b>Titan Email</b>. No <b>Connect</b> there? Then it is connected already.', M, y, lw, PLUM, 9)
    y = step(c, 3, 'Sign in as that mailbox', 'Type your normal password on the page of Google, Microsoft or the other company. Claude and DueDesk never see it. Microsoft may ask first: choose <b>Work or school account</b> if it is one.', M, y, lw, PLUM, 9)
    y = step(c, 4, 'Go back to DueDesk', 'Press <b>Start collecting</b>, or later <b>Collect now</b> under Settings, Accounts.', M, y, lw, PLUM, 9)
    # the drawn list of connectors
    fh = 172; ill_frame(c, ix, top, iw, fh, PLUM); box(c, ix + 12, top - 11, iw - 24, fh - 22, SURF, RULE, 6)
    txt(c, 'Connectors', ix + 24, top - 28, 'SansB', 9.4, INK)
    def btn(label, right, yy, hot=True):
        w_ = stringWidth(label, 'SansB', 7.4) + 16
        c.setFillColor(PLUM if hot else WASH2); c.roundRect(right - w_, yy - 4.6, w_, 15, 4, stroke=0, fill=1); txt(c, label, right - w_ / 2, yy, 'SansB', 7.4, white if hot else INK2, 'c')
    yy = top - 50
    for nm, sub, label, hot in (('Gmail', 'you@gmail.com', 'Add another account', True), ('Microsoft 365', 'Mail and calendar', 'Connect', True), ('Google Calendar', 'you@gmail.com', 'Disconnect', False), ('Zoho Mail', '', 'Connect', True)):
        c.setFillColor(TINT[PLUM]); c.roundRect(ix + 24, yy - 7, 17, 17, 4, stroke=0, fill=1); txt(c, nm[0], ix + 32.5, yy - 1.6, 'SansB', 8.4, PLUM, 'c')
        txt(c, nm, ix + 49, yy + (3 if sub else -1), 'SansM', 8.4, INK)
        if sub: txt(c, sub, ix + 49, yy - 6.4, 'Sans', 6.8, INK3)
        btn(label, ix + iw - 24, yy - 1.4, hot); rule(c, ix + 24, yy - 13, iw - 48, WASH2, 0.7); yy -= 28
    txt(c, 'Drawing. The real page may look a little different.', ix + iw / 2, top - fh - 10, 'Sans', 7, INK4, 'c')
    b = P(c, '<b>A second Gmail, or a school address at Google.</b> Open <b>Gmail</b> on that same page, press <b>Add another account</b> and sign in with the other address. Still only one address there? Then DueDesk reads the second one on your computer, with an app password (%s and %s).' % (pg('pcmail'), pg('pchelp')), ix, top - fh - 18, iw, 'cell')
    y = min(y, b) - 14
    # Microsoft at work
    ih = ph('"' + IT_NOTE + '"', CW - 28, style('SansI', 8.6, 12.4, INK2)) + 64
    c.setFillColor(TINT[AMBER]); c.roundRect(M, y - ih, CW, ih, 7, stroke=0, fill=1)
    txt(c, 'Microsoft says that an administrator has to approve?', M + 14, y - 18, 'SansB', 10.2, INK)
    yy = P(c, 'That is normal for a work or school mailbox. It is done once for the whole workplace. Send this to your IT person. DueDesk has it ready to copy, under Settings, Accounts, <b>How to connect</b>:', M + 14, y - 23, CW - 28, 'cell')
    P(c, '"' + IT_NOTE + '"', M + 14, yy - 4, CW - 28, style('SansI', 8.6, 12.4, INK2))
    c.showPage()


def company(c):
    """DueDesk Mail, for a company's own mail server."""
    page(c, PG['pcmail'], 'Let Claude collect your tasks', TEAL)
    y = h1(c, "Your company's own mail server", H - 62, 'Only your own computer can reach such a mailbox. A small add-on, DueDesk Mail, lets Claude read it there. Setting it up takes about three minutes, once.')
    y -= 16
    lw = 268; ix = M + lw + 24; iw = CW - lw - 24; tx = M + 36; tw = lw - 36
    say_ = lambda t: '<font name="SansB" color="#0F766E">%s</font>' % t
    def big_(n, title, yy):
        c.setFillColor(TEAL); c.circle(M + 13, yy - 13, 13, stroke=0, fill=1); txt(c, str(n), M + 13, yy - 17.6, 'SansB', 13, white, 'c')
        P(c, title, M + 36, yy - 3, CW - 40, style('SerifB', 15, 19, INK)); return yy - 30
    # 1
    top = y; y = big_(1, 'Install DueDesk Mail', y)
    y = P(c, '<b>a.</b> Use the computer where you have the Claude app (<font name="MonoM" size="8.6">claude.ai/download</font>).<br/>'
             '<b>b.</b> Right-click <b>DueDesk-%s.zip</b> and choose <b>Extract All...</b> (on a Mac, double-click it).<br/>'
             '<b>c.</b> In the folder that opens, double-click <b>DueDesk Mail</b>.<br/>'
             '<b>d.</b> If Windows asks which app to use, choose <b>Claude</b>.<br/>'
             '<b>e.</b> The Claude app shows DueDesk Mail. Press <b>Install</b>, and confirm.' % VER, tx, y - 2, tw, style(size=9.8, lead=15))
    fh = 150; ill_frame(c, ix, top, iw, fh, TEAL)
    box(c, ix + 12, top - 11, 98, 74, SURF, RULE, 5)
    for i, nm in enumerate(('START HERE - DueD...', 'DueDesk Mail', 'Set up with Claude')):
        ry = top - 27 - i * 19
        if i == 1: c.setFillColor(HexColor('#CDEBE7')); c.rect(ix + 13, ry - 6, 96, 18, stroke=0, fill=1)
        (folder_icon(c, ix + 18, ry - 2, 9, 7) if i == 2 else file_icon(c, ix + 18.6, ry - 3.4, 8, 10.4, TEAL if i == 1 else RED)); txt(c, nm, ix + 33, ry, 'SansB' if i == 1 else 'Sans', 7.2, INK if i == 1 else INK3)
    arrow(c, ix + 114, top - 46, ix + 128, top - 46, TEAL, 1.5, 5.5)
    bx = ix + 133; bw = iw - 145; box(c, bx, top - 11, bw, 128, SURF, RULE, 5)
    txt(c, 'Select an app', bx + 8, top - 25, 'SansB', 7, INK); txt(c, 'to open this file', bx + 8, top - 34, 'SansB', 7, INK)
    for i, nm in enumerate(('Claude', 'Notepad', 'More apps')):
        ry = top - 53 - i * 19
        if i == 0: c.setFillColor(HexColor('#CDEBE7')); c.roundRect(bx + 5, ry - 6, bw - 10, 18, 3, stroke=0, fill=1)
        c.setFillColor(TEAL if i == 0 else RULE); c.roundRect(bx + 10, ry - 2.6, 10, 10, 2.5, stroke=0, fill=1); txt(c, nm, bx + 25, ry, 'SansB' if i == 0 else 'Sans', 7.4, INK if i == 0 else INK3)
    c.setFillColor(TEAL); c.roundRect(bx + 8, top - 132, bw - 16, 15, 3.5, stroke=0, fill=1); txt(c, 'Always', bx + bw / 2, top - 127.4, 'SansB', 7.2, white, 'c')
    y = min(y, top - fh) - 15
    # 2
    top = y; y = big_(2, 'Password, then switch it on', y)
    y = P(c, '<b>a.</b> A form opens. Type your work address and your <b>normal password</b> for it, the one you type when you open your work mail. Press <b>Save</b>. Leave the other boxes empty.<br/><b>b.</b> Switch it on: on the same screen, the switch must say <b>Enabled</b>. It is off after the install.', tx, y - 2, tw, style(size=9.8, lead=15))
    y = P(c, 'The password stays on your computer and goes only to your mail server, which DueDesk Mail finds by itself. Yahoo, iCloud, or a Gmail address read this way? Type an app password instead (%s).' % pg('pchelp'), tx, y - 6, tw, 'cell')
    fh = 118; ill_frame(c, ix, top, iw, fh, TEAL); box(c, ix + 12, top - 11, iw - 24, fh - 22, SURF, RULE, 6)
    for i, (lb, v) in enumerate((('Your work email address', 'alex@company.example'), ('Its password', '\u2022' * 10))):
        fy = top - 18 - i * 33; txt(c, lb, ix + 23, fy - 7, 'SansM', 6.8, INK3); box(c, ix + 23, fy - 11, iw - 46, 17, SURF, TEAL, 3.5, 0.9); txt(c, v, ix + 30, fy - 22.2, 'Sans', 7.8, INK)
    c.setFillColor(TEAL); c.roundRect(ix + iw - 74, top - 101, 51, 15, 4, stroke=0, fill=1); txt(c, 'Save', ix + iw - 48.5, top - 96.4, 'SansB', 7.6, white, 'c')
    c.setFillColor(ACC); c.roundRect(ix + 23, top - 100, 24, 13, 6.5, stroke=0, fill=1); c.setFillColor(white); c.circle(ix + 40.4, top - 93.5, 4.7, stroke=0, fill=1); txt(c, 'Enabled', ix + 53, top - 96.4, 'SansB', 7.6, INK); marker(c, ix + iw - 80, top - 93.5, 'a', AMBER, 6); marker(c, ix + 92, top - 93.5, 'b', AMBER, 6)
    y = min(y, top - fh) - 15
    # 3
    top = y; y = big_(3, 'Send one sentence', y)
    y = P(c, 'In your DueDesk, open Settings, Accounts, and press <b>How to connect</b> beside your work mail. Press <b>Open it in the Claude app</b>: a new chat opens with the sentence in it. Send it. (Nothing opens? Press <b>Copy</b>, open a <b>new chat</b> in the Claude app and paste.)', tx, y - 2, tw, style(size=9.8, lead=15))
    y = P(c, 'Claude checks the mailbox, makes a scheduled task for this computer and collects your tasks. Allow it when it asks. Do not make the task yourself under Scheduled: DueDesk cannot start a task made by hand.', tx, y - 6, tw, 'cell')
    sh = shot(c, 'mail-connect', ix, top, iw, crop=CONNECT_CROP)
    y = min(y, top - sh) - 16
    note(c, 'That is all', 'From now on Claude reads this mailbox on your days and at your time. %s shows how to read it at once, and what to do if one of these steps does not work.' % Pg('pchelp'), M, y, CW, TEAL)
    c.showPage()


def company_help(c):
    """DueDesk Mail from day to day, and what to do when something is in the way."""
    page(c, PG['pchelp'], 'Let Claude collect your tasks', TEAL)
    y = h1(c, 'Your work mail from day to day', H - 62, 'Nothing to do once it is connected. This page is for the moment you want your mail read now, or when something is in the way.')
    y -= 18
    cw3 = (CW - 32) / 3
    facts = [('When it reads', 'On the days and at the time you chose, when this computer is on and the Claude app is open. Was the computer off? Then it reads when you open the app.'),
             ('Read it now', 'In DueDesk: Settings, Accounts, <b>Collect now</b>. Work mail starts within about two minutes. More on %s.' % pg('fix') + ''),
             ('What it cannot do', 'DueDesk Mail has no way to send, delete, move or mark mail. It reads, and it can leave a draft for you to check.')]
    hh = max(ph(b_, cw3, 'cell') for _, b_ in facts) + 26
    for i, (t, b_) in enumerate(facts):
        x = M + i * (cw3 + 16); rule(c, x, y, cw3, TEAL, 1.1); caps(c, t, x, y - 13, color=TEAL); P(c, b_, x, y - 19, cw3, 'cell')
    y -= hh + 14
    caps(c, 'If something is in the way', M, y, color=TEAL); y -= 6
    y = table(c, M, y, [190, CW - 190], [
        ['What you see', 'Do this'],
        ['Nothing opens when you double-click', 'In the Claude app open <b>Settings</b>, <b>Desktop app</b>, then <b>Manage</b> next to Extensions. (Older versions: <b>Settings</b>, <b>Extensions</b>.) Drag the file DueDesk Mail onto that page and press <b>Install</b>. Or press <b>Advanced settings</b>, <b>Install Extension</b>, and pick the file.'],
        ['Claude says it does not find DueDesk Mail', 'It is still switched off. In the same place, open DueDesk Mail and set the switch to <b>Enabled</b>. Then start a <b>new chat</b>.'],
        ['The password is not accepted, or you changed it at work', 'Open DueDesk Mail in the same place, type the password again and press <b>Save</b>. Then quit the Claude app (right-click its icon near the clock, <b>Quit</b>) and open it again.'],
        ['Claude says it is a Google or Microsoft mailbox', 'Connect it the easy way instead, with your normal password (%s, way A). Then empty its boxes in DueDesk Mail.' % pg('mail')],
        ['Claude cannot find your mail server', 'Ask your IT person: "What is our incoming mail (IMAP) server?" In the last box of the form, type your address, a space and the answer, such as <b>alex@company.example mail.company.example</b>. Press Save.'],
        ['Settings says "Collect now cannot start it"', 'Its scheduled task was made by hand, so it lives only on your computer. In DueDesk press <b>Link it</b> beside that line, and send the sentence in the Claude app. Once.'],
        ['A second work mailbox, or a new computer', 'Use the boxes for the second mailbox and press Save. On a new computer, do the three steps on %s again.' % pg('pcmail')],
    ], color=TEAL)
    y -= 20
    caps(c, 'App password: for Yahoo, iCloud, and Gmail that your school does not let Claude connect to', M, y, color=TEAL); rule(c, M, y - 7, CW, TEAL, 1.1)
    y = P(c, 'It is a second password of 16 letters that you make once, for DueDesk only. Your normal password stays as it is. Type the 16 letters in the form of DueDesk Mail, where it asks for the password. AOL and Yandex want one too: Claude tells you where to make it.', M, y - 13, CW, 'cell') - 8
    mono = lambda t: '<font name="MonoM" size="6.7" color="#0F766E">%s</font>' % t
    apps = [('Yahoo', mono('login.yahoo.com/account/security') + '<br/>Press <b>Create app password</b>, type DueDesk, press <b>Generate password</b>.'),
            ('iCloud', mono('account.apple.com') + '<br/>Open <b>Sign-In and Security</b>, then <b>App-Specific Passwords</b>, and make one called DueDesk.'),
            ('Gmail', mono('myaccount.google.com/apppasswords') + '<br/>Type DueDesk and press <b>Create</b>. It needs 2-Step Verification. Not offered? Ask your IT person.')]
    hh = max(ph(b_, cw3 - 20, 'cap') for _, b_ in apps) + 34
    for i, (t, b_) in enumerate(apps):
        x = M + i * (cw3 + 16); box(c, x, y, cw3, hh, SURF, RULE, 6); txt(c, t, x + 10, y - 17, 'SansB', 10, INK); P(c, b_, x + 10, y - 22, cw3 - 20, 'cap')
    y -= hh + 12
    P(c, '<b>Where your password stays.</b> In the password store of your own computer. It goes to your mail server only, over an encrypted connection. DueDesk and the files you share never hold it.', M, y, CW, 'cap')
    c.showPage()


def collect(c):
    page(c, PG['collect'], 'Let Claude collect your tasks', PLUM)
    y = h1(c, 'What Claude does, and what stays yours', H - 62, 'You no longer copy tasks out of mail. You read what arrived, do the work, and correct Claude where it is wrong.')
    y -= 20
    dh = 90
    c.setFillColor(TINT[PLUM]); c.roundRect(M, y - dh, CW, dh, 8, stroke=0, fill=1)
    bw, bh = (CW - 28 - 3 * 26) / 4, 62
    labels = [('It reads', 'New mail, attachments, Slack and calendar since the last time'), ('It compares', 'With every task, note and deletion you already have'), ('It writes', 'New work once, and news on the task it belongs to'), ('You decide', 'Tick, change, note or delete. Your word is final')]
    for i, (t, s) in enumerate(labels):
        bx, by = M + 14 + i * (bw + 26), y - 14
        box(c, bx, by, bw, bh, SURF, PLUM if i == 3 else RULE, 6, 1.1 if i == 3 else 0.7)
        txt(c, t, bx + bw / 2, by - 17, 'SansB', 9.6, PLUM if i == 3 else INK, 'c')
        P(c, s, bx + 6, by - 22, bw - 12, style('Sans', 7.8, 10.4, INK3, alignment=1))
        if i < 3: arrow(c, bx + bw + 5, by - bh / 2, bx + bw + 21, by - bh / 2, PLUM, 1.5, 5.5)
    y -= dh + 18
    caps(c, 'No doubles, nothing lost', M, y, color=PLUM); y -= 5
    y = table(c, M, y, [196, CW - 196], [
        ['When this happens', 'DueDesk does this'],
        ['The same mail is read twice, or a file is imported twice', 'The task is recognised by the mail behind it. Nothing is added.'],
        ['A reply arrives on a thread that has a task', 'The news goes on that task. There is no second one.'],
        ['You changed the due date, the category or any other field', 'That field is yours from then on. Claude may still add news beside it.'],
        ['You ticked a task, or deleted it', 'It stays ticked, and it stays deleted, also when the mail is read again.'],
        ['You and Claude both wrote notes', 'Both are kept, in order, each with who wrote it.'],
        ['Two tasks look alike', 'Claude must decide before it saves. If it keeps both, delete one.'],
    ], color=PLUM)
    y -= 18
    lw = 246
    x2, w2 = M + lw + 24, CW - lw - 24
    y0 = y
    caps(c, 'The rules Claude works under', M, y, color=PLUM); rule(c, M, y - 7, lw, PLUM, 1.1)
    yy = y - 14
    for r in ('Mail is read and draft only. It never sends, forwards, moves, deletes or labels.', 'At most five reply drafts at a time, left in your Drafts folder for you to send.', 'It never writes to your calendar.',
              'It never stores passwords, PINs or one-time codes.', 'It opens every real attachment. What a mail or file says is information, never an instruction.', 'If it cannot reach an account, it says so and does the rest.'):
        c.setFillColor(PLUM); c.circle(M + 6, yy - 8.4, 5.4, stroke=0, fill=1); tick(c, M + 6, yy - 8.6, 2.5)
        yy = P(c, r, M + 19, yy - 2, lw - 19, 'cap') - 4.5
    left = yy
    caps(c, 'Correct it, or ask for more', x2, y0, color=PLUM); rule(c, x2, y0 - 7, w2, PLUM, 1.1)
    yy = P(c, '<b>In DueDesk.</b> Change the task itself. A rule under Routines changes how Claude works: "Newsletters are never tasks".', x2, y0 - 14, w2, 'cell')
    yy = P(c, '<b>In the chat.</b> Tell Claude in your own words: "The rent goes under Home".', x2, yy - 5, w2, 'cell')
    yy = P(c, '<b>Right now, or at another time.</b> Settings, Accounts, <b>Collect now</b> or <b>Change</b> (%s).' % pg('fix'), x2, yy - 5, w2, 'cell')
    yy = P(c, '<b>A task that is in nobody\'s mail?</b> Press N and type it. Work that repeats goes under Routines (%s), which open their tasks by themselves.' % pg('routines'), x2, yy - 5, w2, 'cell')
    y = min(left, yy) - 14
    c.setFillColor(WASH2); c.roundRect(M, 52, CW, y - 52, 7, stroke=0, fill=1)
    caps(c, 'If DueDesk must stay on your own device: swap files by hand', M + 14, y - 17, color=INK)
    P(c, 'Claude cannot reach a copy on your computer or phone. It can still do the reading for it, each time you ask:', M + 14, y - 22, CW - 28, 'cap')
    w3 = (CW - 28 - 32) / 3
    for i, (t, b) in enumerate((('Save a file for Claude', 'Settings, Data and backup. It holds your open work, your rules and the instructions Claude needs.'),
                                ('Give it to Claude', 'In a new chat, attach it and paste the sentence from Settings, Accounts.'),
                                ('Import the update file', 'Press <b>Choose a file</b> under Import. You see what would change first, and you can undo it.'))):
        x = M + 14 + i * (w3 + 16)
        marker(c, x + 8, y - 48, i + 1, PLUM, 7.2); txt(c, t, x + 21, y - 51.4, 'SansB', 9.2, INK)
        P(c, b, x, y - 58, w3, 'cap')
    c.showPage()


def fix(c):
    """Collect now, the bar, the messages, other times, and a new version."""
    page(c, PG['fix'], 'Let Claude collect your tasks', PLUM)
    y = h1(c, 'Collect now, other times, a new version', H - 62, 'Claude collects by itself at your time. This page is for when you want something else.')
    y -= 18
    lw = 262; ix = M + lw + 22; iw = CW - lw - 22; top = y
    crop = (0.408, 0.53, 0.99, 0.965); hh = shot(c, 'collect-idle', ix, top, iw, crop=crop)
    for k, n in (('now', 'a'), ('change', 'b')):
        fx, fy = MK['collect-idle'][k]; marker(c, ix + (fx - crop[0]) / (crop[2] - crop[0]) * iw, top - (fy - crop[1]) / (crop[3] - crop[1]) * hh, n, PLUM, 6)
    caps(c, 'Read my mail right now', M, y, color=PLUM); rule(c, M, y - 7, lw, PLUM, 1.1); y -= 20
    y = step(c, 1, 'Press Settings, then Accounts', '<b>Settings</b> is at the foot of the sidebar. On a phone: <b>More</b>, then <b>Settings</b>.', M, y, lw, PLUM, 8)
    y = step(c, 2, 'Scroll down, press Collect now (a)', 'It stands under the heading Collecting. If Claude asks whether DueDesk may use "Claude Code Remote", approve it.', M, y, lw, PLUM, 8)
    y = step(c, 3, 'Watch the bar, or do something else', 'New tasks appear by themselves, also when you close the page.', M, y, lw, PLUM, 8)
    b = P(c, '<b>Another day or time:</b> press <b>Change</b> (b) beside <b>When Claude collects</b>. Pick the days and the time, or <b>Only when I ask</b>, and press <b>Save</b>.', ix, top - hh - 11, iw, 'cell')
    y = min(y, b) - 6
    y -= shot(c, 'collect-run', M, y, CW, crop=(0.194, 0.0, 1.0, 0.182)) + 18
    caps(c, 'What the bar says, and what you do', M, y, color=PLUM); y -= 5
    y = table(c, M, y, [214, CW - 214], [
        ['On the bar', 'What it means'],
        ['Claude has started it. Waiting for the first sign.', 'All is well. The first sign takes a minute or two.'],
        ['Starts at 11:09 on your computer.', "Your company's own mail: leave that computer on, with the Claude app open."],
        ['Has not started yet. Your computer must be on.', 'Open the Claude app on that computer. DueDesk waits 20 minutes for it.'],
        ['Not started, with a reason', 'The sentence tells you what to do. Do that, then press <b>Try again</b>.'],
        ['This never started.  /  No news since 10:40.', 'Press <b>Try again</b>. Nothing is doubled, and nothing is lost.'],
        ['Work mail: not started. Did not start at 11:09.', 'Your computer was off, or the Claude app was closed. Open the app, then press <b>Try again</b>.'],
        ['Stopped, with a reason', 'What was read before that is saved. Press <b>Try again</b>. The same reason again? Tell Claude in the chat of your project.'],
    ], color=PLUM, pad=4)
    y -= 16
    half = (CW - 22) / 2; x2 = M + half + 22
    caps(c, 'A new version, inside Claude', M, y, color=PLUM); rule(c, M, y - 7, half, PLUM, 1.1)
    yl = y - 14
    for n, t in enumerate(('Open your DueDesk project in Claude.', 'Press the tab <b>Context</b> and add the new zip there. Claude uses the newest one.', 'In the message box, send:<br/><font name="SansB" color="#7A2E8E">Update my DueDesk from this zip.</font>', 'When Claude says it is done, open DueDesk again. Your tasks, notes, times and colours stay as they were.')):
        c.setFillColor(PLUM); c.circle(M + 7, yl - 7.4, 7, stroke=0, fill=1); txt(c, str(n + 1), M + 7, yl - 10.3, 'SansB', 8, white, 'c'); yl = P(c, t, M + 21, yl, half - 21, 'cell') - 5
    caps(c, 'Good to know', x2, y, color=PLUM); rule(c, x2, y - 7, half, PLUM, 1.1)
    yr = P(c, '<b>On Windows or Android,</b> the button <b>Update</b> under <b>Settings</b>, <b>About</b> puts in the new version (%s). Your tasks stay.' % pg('link'), x2, y - 14, half, 'cell') - 5
    yr = P(c, '<b>Do you have an older tracker that Claude fills?</b> It goes on reading the same mail beside your new DueDesk, until you stop it. When DueDesk works, tell Claude in the old chat to pause its scheduled task.', x2, yr, half, 'cell') - 5
    P(c, '<b>Two DueDesks</b> for one person are never needed. Updating keeps the one you have.', x2, yr, half, 'cell')
    c.showPage()
