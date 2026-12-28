from lib import *
import math

pg = lambda k: 'page %d' % PG[k]
SAY = 'Set up DueDesk for me from this zip.'


def field_(c, x, ytop, w, label, value, hot=False, h=17, mono=False):
    """One labelled field of a drawn form."""
    txt(c, label, x, ytop - 7, 'SansM', 6.6, INK3)
    box(c, x, ytop - 11, w, h, SURF, PLUM if hot else HexColor('#C9D0DE'), 3.5, 1 if hot else 0.7)
    txt(c, value, x + 7, ytop - 11 - h / 2 - 2.7, 'Sans', 7.6, INK)


def chat(c, x, ytop, w, text, h=30):
    """A chat box with a send button."""
    box(c, x, ytop, w, h, SURF, HexColor('#C9D0DE'), 9, 0.8)
    txt(c, text, x + 11, ytop - h / 2 - 3, 'Sans', 8.6, INK)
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
           'Your DueDesk becomes a private page in your own Claude account. Claude reads your mail, chat and calendar every working day and fills it. You open two links and send two messages. Claude does the rest.')
    y -= 16
    lw = 268; ix = M + lw + 24; iw = CW - lw - 24; tx = M + 36; tw = lw - 36
    # 1
    top = y; y = big(c, 1, 'Make a project', y)
    y = P(c, '<b>a.</b> On a computer, sign in to Claude and open <font name="MonoM" size="8.6" color="#7A2E8E">claude.ai/code/projects/browse</font>.<br/>'
             '<b>b.</b> Press <b>New project</b>.<br/>'
             '<b>c.</b> Name it <b>DueDesk</b>.<br/>'
             '<b>d.</b> Under <b>Context</b>, add <b>DueDesk-%s.zip</b>, the file you downloaded. Do not unzip it first.<br/>'
             '<b>e.</b> Press <b>Create project</b>.' % VER, tx, y - 2, tw, style(size=9.8, lead=15))
    fh = 128; ill_frame(c, ix, top, iw, fh, PLUM)
    box(c, ix + 14, top - 11, iw - 28, fh - 22, SURF, RULE, 6)
    txt(c, 'New project', ix + 25, top - 27, 'SansB', 9, INK)
    field_(c, ix + 25, top - 33, iw - 50, 'Name', 'DueDesk')
    txt(c, 'Context', ix + 25, top - 72, 'SansM', 6.6, INK3)
    box(c, ix + 25, top - 76, 112, 17, TINT[PLUM], PLUM, 3.5, 0.9); file_icon(c, ix + 31, top - 90.5, 8.5, 11, PLUM); txt(c, 'DueDesk-%s.zip' % VER, ix + 45, top - 87.4, 'SansM', 7.6, PLUM)
    c.setFillColor(PLUM); c.roundRect(ix + iw - 98, top - 112, 73, 15, 4, stroke=0, fill=1); txt(c, 'Create project', ix + iw - 61.5, top - 107.4, 'SansB', 7.4, white, 'c')
    y = min(y, top - fh) - 17
    # 2
    top = y; y = big(c, 2, 'Send one sentence', y)
    y = P(c, 'In the project\'s chat, type this and send it:<br/><font name="SansB" color="#7A2E8E">%s</font>' % SAY, tx, y - 2, tw, style(size=9.8, lead=15))
    y = P(c, 'Claude builds your page and answers with a link. That takes a few minutes. If it asks whether it may go on, or to use a tool, say yes.', tx, y - 6, tw, 'cell')
    fh = 84; ill_frame(c, ix, top, iw, fh, PLUM); chat(c, ix + 14, top - 12, iw - 28, SAY)
    box(c, ix + 14, top - 49, iw - 60, 25, SURF, RULE, 7); txt(c, 'Your DueDesk is ready:', ix + 25, top - 64.6, 'Sans', 8, INK2); txt(c, 'open it', ix + 25 + stringWidth('Your DueDesk is ready: ', 'Sans', 8), top - 64.6, 'SansB', 8, ACC)
    y = min(y, top - fh) - 17
    # 3
    top = y; y = big(c, 3, 'Answer the questions, then type "continue"', y)
    y = P(c, '<b>a.</b> Open the link. DueDesk asks six short questions: its name, your areas of life, your accounts, what you track, the look, and how to start (%s).<br/>'
             '<b>b.</b> Go back to the chat and send <b>continue</b>.' % pg('first'), tx, y - 2, tw, style(size=9.8, lead=15))
    y = P(c, 'Claude now checks your mail and calendar, collects your tasks for the first time and turns on the daily collection. If an account is not connected yet, it names it. Then open '
             '<font name="MonoM" size="8" color="#7A2E8E">claude.ai/customize/connectors</font>, press <b>Connect</b> next to it, sign in, and send <b>continue</b> again.', tx, y - 6, tw, 'cell')
    sh = shot(c, 'claude-next', ix, top - 30, iw, crop=(0.281, 0.09, 0.719, 0.455))
    y = min(y, top - 30 - sh) - 20
    half = (CW - 16) / 2
    a = note(c, 'You are done when', 'Today shows tasks you did not type, and the foot of the sidebar says when Claude last read your mail. From then on tasks arrive every working day, also when your computer is off. '
             'To have it as an app, open it and go to Settings, Install.', M, y, half, FOREST)
    b = note(c, 'What you need', 'A paid Claude plan, and one mailbox Claude can connect to: Gmail or Google Workspace, or a Microsoft 365 work or school mailbox. Google Calendar, Outlook calendar and Slack are welcome too.', M + half + 16, y, half, AMBER)
    y = min(a, b) - 14
    note(c, 'Already keep tasks in DueDesk on a computer or phone?', 'In that copy, open Settings, Data and backup, and press <b>Save a backup</b>. In step 1, add that file under Context next to the zip. Your tasks, notes and settings move in with you.', M, y, CW, PLUM)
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
    yy = P(c, '<b>In DueDesk.</b> Change the task itself. To change how Claude works, add a rule under Routines, for example "Newsletters are never tasks".', x2, y0 - 14, w2, 'cell')
    yy = P(c, '<b>In the chat.</b> Tell Claude in your own words: "The rent goes under Home", or "Also collect on Saturdays".', x2, yy - 5, w2, 'cell')
    yy = P(c, '<b>Right now.</b> Settings, Accounts, <b>Collect now</b> does the same job straight away.', x2, yy - 5, w2, 'cell')
    yy = P(c, '<b>A task that is in nobody\'s mail?</b> Press N and type it. Work that repeats goes under Routines (%s), which open their tasks by themselves.' % pg('routines'), x2, yy - 5, w2, 'cell')
    y = min(left, yy) - 14
    c.setFillColor(WASH2); c.roundRect(M, 52, CW, y - 52, 7, stroke=0, fill=1)
    caps(c, 'If DueDesk must stay on your own device: swap files by hand', M + 14, y - 17, color=INK)
    P(c, 'Claude cannot reach a copy on your computer or phone. It can still do the reading for it, each time you ask:', M + 14, y - 22, CW - 28, 'cap')
    w3 = (CW - 28 - 32) / 3
    for i, (t, b) in enumerate((('Save a file for Claude', 'Settings, Data and backup. It holds your open work, your rules and the instructions Claude needs.'),
                                ('Give it to Claude', 'In a new chat with your mail connected, attach it and paste the sentence shown under Settings, Accounts.'),
                                ('Import the update file', 'Press <b>Choose a file</b> under Import. You see what would change first, and you can undo it.'))):
        x = M + 14 + i * (w3 + 16)
        marker(c, x + 8, y - 48, i + 1, PLUM, 7.2); txt(c, t, x + 21, y - 51.4, 'SansB', 9.2, INK)
        P(c, b, x, y - 58, w3, 'cap')
    c.showPage()
