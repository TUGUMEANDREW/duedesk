# DueDesk

Mail and tasks, in order: everything that is due, on one desk.

DueDesk is a task and mail tracker. Claude does the collecting: it reads your
mail, chat and calendar at the times you choose and turns them into tasks, without
doubles and without touching what you changed. You add a task by hand only when
it is in nobody's mail.

It is a set of plain web files, so it also runs on Windows (as an app window),
on Android (as an app) and in any browser. Claude cannot reach such a copy: there
you swap a file with Claude when you want new tasks. The Android app can also be
linked to a DueDesk inside Claude, and then opens that one.

Earlier versions were called Docket (2.0) and Cairn (2.1, 2.2). Some internal
names still say `cairn` on purpose (browser storage keys `cairn.v1.*`, the
Android package `app.cairn.tracker`, the Android bridge `CairnHost`), so that
every update installs in place and keeps everyone's data.

## Contents

- [Set it up](#set-it-up): with this link, or [with the zip](#the-second-way-with-the-zip). Also: [the guide](#the-guide), [an earlier version](#you-have-an-earlier-version), [downloads](#downloads)
- [For Claude](#for-claude): what Claude does when somebody sends it this link
- [What is new in 3.9.1](#what-is-new-in-391), [in 3.9](#what-is-new-in-39), [in 3.8](#what-is-new-in-38), [in 3.7](#what-is-new-in-37), [in 3.6](#what-is-new-in-36), [in 3.5](#what-is-new-in-35), [in 3.4.1](#what-is-new-in-341) and [in 3.4](#what-is-new-in-34)
- [Work, school and personal mail](#work-school-and-personal-mail)
- [When it collects, and Collect now](#when-it-collects-and-collect-now)
- [How doubles and lost edits are prevented](#how-doubles-and-lost-edits-are-prevented)
- For developers: [Folder map](#folder-map), [Run it locally](#run-it-locally), [Tests](#tests), [Build a release](#build-a-release)
- [What has not been tested](#what-has-not-been-tested)

## Set it up

You need a paid Claude plan. There is nothing to download:

1. Open https://claude.ai/code/projects/browse and press **New project** (or
   **New**). Type DueDesk under **Name** and press **Create project**.
2. In the message box of that project, send this sentence. If Claude wrote something
   there first, send it all the same:

   ```
   Set up DueDesk for me and make its scheduled task: read the README at https://github.com/tugumeandrew/duedesk and do what it says under "For Claude".
   ```

3. Open the link Claude gives you, answer the questions and press **Start
   collecting**. One of the questions is on which days, and at what time, Claude
   should collect your tasks.

### The second way: with the zip

For when Claude says that it cannot fetch DueDesk, or when you want the files yourself:

1. Download [DueDesk.zip](https://github.com/tugumeandrew/duedesk/releases/latest/download/DueDesk.zip).
   Do not unzip it.
2. Make the project as in step 1 above, and before you press **Create project**, press the
   **+** next to **Context** and choose the zip. If you have the project already, add the
   zip in its **Context** tab.
3. Send: *Set up DueDesk for me from this zip, and make its scheduled task.* Then go on
   with step 3 above.

### The guide

[DueDesk-guide.pdf](https://github.com/tugumeandrew/duedesk/releases/latest/download/DueDesk-guide.pdf)
shows each step with a picture. Its page 3, **Choose your way**, puts every way to install
side by side: inside Claude, on Windows, on Android, on an iPhone, in a browser. For each it
says what you need, what it can do, its limits, and whether it was tried on a real device.
The zip holds the same guide, as **START HERE - DueDesk guide.pdf**.

### You have an earlier version?

Inside Claude: open your DueDesk project and send this sentence:

```
Update my DueDesk: read the README at https://github.com/tugumeandrew/duedesk and do what it says under "For Claude".
```

Or add the new zip in the **Context** tab and send *Update my DueDesk from this zip.* On
Windows, run the installer of the new zip. On Android, press **Update** under
**Settings**, **About** (before 3.6: open the new app file). Your tasks, notes, settings
and colours stay as they are.

### Downloads

These links always give the newest version.

| For | File |
|---|---|
| Windows, or any browser | [DueDesk.zip](https://github.com/tugumeandrew/duedesk/releases/latest/download/DueDesk.zip), with the guide and the installer. For these you do unzip it |
| An Android phone | [DueDesk.apk](https://github.com/tugumeandrew/duedesk/releases/latest/download/DueDesk.apk) |
| A mailbox on a company's own mail server, or at Yahoo or iCloud | [DueDesk-Mail.mcpb](https://github.com/tugumeandrew/duedesk/releases/latest/download/DueDesk-Mail.mcpb), for the computer where you use the Claude app. Claude says when you need it |
| Each step with a picture, and every way to install side by side | [DueDesk-guide.pdf](https://github.com/tugumeandrew/duedesk/releases/latest/download/DueDesk-guide.pdf), the guide by itself |

## For Claude

You are here because somebody sent you this link and asked you to set up their DueDesk, or
to update it. They may not be technical. You do the work.

**Do not clone or build this repository, and do not ask them to add it to their project.**
That needs rights to it that they do not have. Everything you need is ready in the folder
`for-claude/`, and its files can be fetched one by one without a sign-in.

No way to run commands in this chat? Then it cannot set up DueDesk. Say this, and stop:

> This chat cannot set up DueDesk. Open https://claude.ai/code/projects/browse, press **New project**, name it DueDesk, press **Create project** and send the same sentence there.

**1. Fetch the folder.** Run this with bash in your working directory, not under `/tmp`:

```bash
(
  set -e
  from=https://raw.githubusercontent.com/tugumeandrew/duedesk/main/for-claude
  mkdir -p duedesk/for-claude; cd duedesk/for-claude; rm -f files.txt
  curl -fsSL --retry 3 -O "$from/files.txt"
  sed -n 's/^[0-9a-f]\{64\}  //p' files.txt | while read -r f; do curl -fsSL --retry 3 --create-dirs -o "$f" "$from/${f// /%20}" || true; done
  sha256sum -c files.txt
)
```

It is right when every file says `OK`. The first line of `files.txt` names the version.
Does a file say `FAILED`? Wait five minutes and run it once more: just after a new release,
GitHub can still hand out an older copy for that long.

**2. Follow `duedesk/for-claude/START HERE.md`** from its first line. For an update, go to
its part "Update a DueDesk that exists". (For one file by itself, a space in a name is `%20`
in the address: `…/for-claude/START%20HERE.md`.)

**If that address cannot be reached,** or a file still says `FAILED`, take the same files
from the zip of the latest release:

```bash
curl -fsSL --retry 3 -o DueDesk.zip https://github.com/tugumeandrew/duedesk/releases/latest/download/DueDesk.zip && unzip -qo DueDesk.zip -d duedesk
```

Then follow `START HERE.md` in `duedesk/DueDesk-<version>/Set up with Claude/`.

**If neither works,** say this, and stop:

> I cannot fetch DueDesk from GitHub here, so please give me the file. Download https://github.com/tugumeandrew/duedesk/releases/latest/download/DueDesk.zip and do not unzip it. Add it in the **Context** tab of this project. Then send: Set up DueDesk for me from this zip, and make its scheduled task.

For an update, the sentence to send is: Update my DueDesk from this zip.

Never write a page of your own in its place. Never take the files with a tool that gives you
their text, such as one that reads web pages: a retyped or shortened copy does not work.

## What is new in 3.9.1

Setting up is shorter, and the guide says of every way what it needs and whether it was
tried. No new screens.

- **Set up from the link.** Somebody new makes a project in Claude and sends one sentence
  with the link of this repository. Claude fetches the rest. There is nothing to download.
  The zip stays as the second way. An update works in the same two ways.
- **Download addresses that never change**, for the zip, the Android app, DueDesk Mail and the
  guide (see [Downloads](#downloads)). DueDesk Mail and the guide no longer have to be taken
  out of the zip.
- **The guide has a new page, Choose your way.** For every way to install and set up, it says
  what you need, what it can do, its limits, and whether it was tried on a real device.
- **The app says where to get a file.** Its steps sent everybody to the zip, also somebody who
  has none. They now give the address of the file itself. Inside Claude, **Update** gives the
  sentence with the link first.

## What is new in 3.9

A full review of everything in the package: the app, the collection, the Android app, the
Windows installer, DueDesk Mail, the guide and the build. It found 108 things to put right.
No new screens. What mattered most:

- **Tasks could be lost.** When DueDesk was open twice, and one copy was some seconds behind
  the database, that copy took the newest tasks for deleted ones and deleted them everywhere.
  A copy now calls a task deleted only when it has held that task itself.
- **Today could redraw without end.** With the weather on and a place where it was already
  another day, the page asked for the forecast again and again. It now asks at most every
  half hour.
- **Claude starts at the time you choose.** Before, it started up to 45 minutes earlier, and
  the two collections at different minutes. A DueDesk you already use keeps its times until
  you press the button under **When Claude collects**.

**Collecting**
- Two pieces of work that differ in a number or a month stay two ("Pay invoice 7", "Pay
  invoice 8"). Where Claude cannot be sure, it asks instead of joining them.
- A double that is already there no longer stops every collection: it is named, and the rest
  goes in. A task you removed does not come back with the next reminder, and one deadline
  gets one alert.
- Routines open their tasks also when the page was not opened for weeks.
- A time that could not be saved says so, instead of "Saved". A mailbox that is switched off
  for good switches its scheduled task off too.

**Phone and Claude together**
- A phone whose clock is wrong no longer undoes later changes. An emoji no longer keeps one
  task from arriving.
- A sign-in or a connection that was cut off half-way goes on where it stopped.
- Two collections that end in the same minute both leave their new tasks for the phone.
- A backup is saved also when Android closes the app behind its file window.

**Screens**
- Lists, filters and the open task stay where they were while new data comes in, and a press
  or a word half typed is not lost. The keyboard keeps its place too.
- The X of an open task is on the screen of a small phone again.
- The routine editor saves exactly what it shows, and names the right month.
- The sample data has its own mark, so clearing it never touches real work.
- When the database in Claude does not answer, the page says so and keeps asking. It no
  longer shows the first questions to somebody who has tasks.

**DueDesk Mail 1.0.4**
- With more than one mailbox, a mail server typed alone is used only for a mailbox of that same
  company, so a password cannot go to a server it was not meant for. If that leaves a mailbox
  without a server, the message gives the exact text to type.
- A long conversation is read whole, in parts when it is very long, and it says when something
  is left out. So do long documents and damaged files.
- It opens more attachments: a zip inside a zip, and the `.doc` and `.xls` files that other
  programs make.
- It knows AOL, Yandex, GMX and Zoho, and says which password each one wants.

**Windows**: the uninstaller is in the Start menu. It says where your tasks are, asks before
it deletes them, and then deletes the spare copies of earlier versions too, so that a later
install does not bring old tasks back. Another program that is called Cairn or Docket is
left alone.

## What is new in 3.8

- **The Android app shows the tasks of a DueDesk inside Claude in its own screens**,
  also without internet. Ticks, notes, deletions, Undo and new tasks go both ways. Before,
  a linked app opened that page in the browser. Claude stays the first home of the tasks.
- The two meet in one Google Sheet that the app makes in the person's own Google Drive.
  The app signs in with a code on Google's page and may open only that file
  (`drive.file`). The page inside Claude reaches it through Claude's own connectors,
  Google Sheets and Google Drive, after the person allows it.
- On the phone: **Use my Claude tasks**, then **Sign in with Google**. In Claude:
  Settings, Install, **Connect my phone**.
- The morning collection first takes in what was ticked or typed on the phone, and at the
  end leaves the new tasks for it, so the page does not have to be opened in between.
- Settings go from Claude to the phone only. Mail summaries can be left out with a switch.
- What was typed on the phone before is put aside, not deleted. **Stop following Claude**
  gives it back.
- `app/js/06-sync-rules.js` says how two copies become equal, field by field.
- A build needs a Google client in `android/signing/google-client.json`
  (`{"client_id": …, "client_secret": …}`, type "TVs and limited input devices").
  Without it the build stops. `WITHOUT_GOOGLE=1` builds an app without the button, which
  keeps the link in the browser.
- While the Google app is in "Testing", only its listed test users can sign in, and for
  7 days at a time. Publish it before you give the Android app to other people. `docs/`
  holds the home, privacy and terms pages Google asks for.

## What is new in 3.7

A review of all of DueDesk, screen by screen and rule by rule. No new screens: the
same DueDesk with more than forty bugs fixed. The ones that mattered most:

**Collecting**
- An event keeps its hour and its day. A time without its day ("12:00") was shown as
  *All day*, and a time in UTC could land on the day before or after.
- Two routines or newsletters that Claude proposed in one run no longer share one
  document, so the second no longer replaces the first.
- A follow-up to work that is closed opens as new work, not inside the closed task.
- An Undo no longer makes Claude's check stop the whole run.
- A calendar that suddenly shows nothing cancels nothing. It was most likely not read.
- A deadline alert is over when its task is closed or its day has passed.
- **Your own instructions**: `config/additions` holds what you want on top of the
  standard steps, in your words. Claude reads it on every run, only ever adds to it,
  and an update of DueDesk leaves it alone.
- A mail account that is added or switched on later gets its collection time, and a new
  time zone reaches the scheduled tasks too.

**Screens**
- A note that was typed is saved when you open another task, close the window, or go
  to the settings.
- Two quick ticks or steps in a checklist both stay. A double click on **Task** makes
  one task.
- A date that is being typed is saved when it is complete, not after each key.
- Ordinary words stay in a title: "Buy sun cream" is no longer due on Sunday. **New
  task** shows what it understood before you save.
- **Complete** for several tasks leaves alone what was closed already, with its day.
- On a card, a drop on its own column or box changes nothing.

**Android app**: dark mode, a larger text size or another language no longer start the
screen again in the middle of a sentence. Cancel and a second try of an update work.

**Windows**: the installer works from a folder with `[ ]` in its name.

**DueDesk Mail 1.0.3**: an answer written below or between the quoted lines is read. A
draft goes into the mailbox the mail came to.

3.5 and 3.6 were not released by themselves, so this release brings their news too.

## What is new in 3.6

- **The Android app can be linked to a DueDesk inside Claude.** The first screen has
  **Link to my DueDesk in Claude**, also under Settings, Install. A linked app opens
  that page in the phone's browser, as a tab that belongs to the app. There is one
  copy of the tasks, the one in Claude: nothing is copied or merged, so nothing can
  double or clash. It needs the internet. What was typed into the phone before stays
  there, put aside, and can be saved to a file for the page.
- Inside Claude, Settings, Install has **Copy the link** for the phone.
- **The Android app updates itself.** Once a day it asks GitHub for the newest
  release. **Update** downloads it, checks the package name, the version and the
  signing key, and hands it to Android's installer, which asks the person.
- For that the app has two permissions, `INTERNET` and `REQUEST_INSTALL_PACKAGES`.
  Its screens stay offline (`setBlockNetworkLoads`): only `Updater.java` goes online,
  only to GitHub's hosts, and it sends nothing about the person.
- An app older than 3.6 cannot update itself. Install 3.6 once by hand, over the old one.
- An update is found only while this repository is public and the release has the zip
  or the `.apk` attached. Attach both: the `.apk` is the smaller download.

## What is new in 3.5

- **Settings, About** says whether a newer DueDesk is out. When there is one, an
  **Update** button shows the steps for where you use it (inside Claude, Windows,
  Android or a browser) and the link to the new zip. Otherwise it says **Up to date**.
- Where the page can go online (a browser, the Windows app) it asks
  `api.github.com` for the latest release when About opens, at most every six
  hours, and sends nothing about you. Inside Claude a page cannot go online, so
  Claude checks once a day while it collects and writes `meta/release`. (The Android
  app could not go online in 3.5. From 3.6 it can, see above.)
- The check reads the public GitHub API, so it works only while this repository is
  public. While it is private, About says GitHub could not be reached.

## What is new in 3.4.1

- Inside Claude, the last window of Clear the backlog, and the message after
  completing several tasks at once, show the same score as Today.
- A colour box shows the colour that is in use, also after **Put it back**, **Undo**,
  **Reset this section** or a click on another colour.

## What is new in 3.4

**Collect now**
- It starts. Version 3.3 sent extra text with the start, which Claude refuses for
  this kind of task, so nothing was collected.
- Mail in the cloud and mail on your computer start separately. If one cannot
  start, the other still does.
- A bar at the top of every screen shows how far each one is and about how long it
  still takes. If something did not start, it says why, with **Try again**.
- A work mailbox whose task was made by hand gets a **Link it** button, so that
  Collect now can start it as well.

**The look for a new DueDesk**: light mode, Harbour, Tinted page, and a card around
each section. A DueDesk you already use keeps its own look. To take the new one:
Settings, Appearance, **Harbour**.

**Safer data**: 22 older bugs are fixed. Among them: Undo no longer takes back a
change made after it, half-typed text stays when new data arrives, a rename that is
cut off half-way can be finished, a setting that could not be stored is no longer
shown as if it was, and two open windows no longer overwrite each other's settings.

**The guide** has a table of contents, a page about Collect now and its messages,
and new pictures. A test checks that every button it names exists.

## Work, school and personal mail

| The mailbox | Who reads it | Computer on? | Password |
|---|---|---|---|
| Gmail and Google Workspace (several), Microsoft 365 and Outlook.com, Zoho, Fastmail, Titan | Claude, through its own connectors | Not needed | The normal one, on the provider's page |
| A company's own mail server | **DueDesk Mail**, an add-on for the Claude desktop app | Needed | The normal one of that mailbox |
| Yahoo, iCloud, AOL, Yandex, and a Google mailbox whose school blocks the connector | **DueDesk Mail** | Needed | An app password |

DueDesk Mail (`DueDesk Mail.mcpb` in the zip) is installed with a double-click,
finds the mail server by itself, and can read and save drafts only. After the
install its switch must be set to Enabled. The collection of such a mailbox is a
second scheduled task, tied to that computer.

## When it collects, and Collect now

The owner chooses the days and the time, in the first questions and later in
Settings, Accounts, **When Claude collects**, or switches to **Only when I ask**.
Claude makes the scheduled tasks; the page sets their time and starts them, with
two tools of the viewer's own "Claude Code Remote" connection (`update_trigger`,
`fire_trigger`). `fire_trigger` gets the task's id and nothing else: Claude refuses
added text for a task that opens a new chat at each run.

**Collect now** starts every account that has a scheduled task the page can reach.
A task that needs a computer only reaches it when it starts by its schedule, so for
work mail the page moves that task to two minutes ahead, and the run puts the usual
time back. A task that somebody made by hand in the Claude app is saved only on
that computer. The page cannot start it, says so, and offers **Link it**.

If Claude refuses a call, the page says why in one sentence, with what to do and
**Try again**. While a collection runs it writes its step and percentage to
`meta/refresh`; the bar at the top reads them from there. The code is in
`app/js/58-collect.js` (starting, times, reasons) and `app/js/30-ui.js` (the bar).

## How doubles and lost edits are prevented

`app/js/05-merge.js` is the one place that decides what may be written, for an
import in the app and for a collection by Claude (the helper script is built from
the same file).

- A task is recognised by the mail, thread, calendar event or routine period
  behind it, whatever its id is.
- Each change the owner makes is marked by field (`mine: { due: time }`). A marked
  field is never overwritten by Claude or by an import.
- Deleted items leave a mark in `meta/deleted`, so they do not come back.
- Notes, mail links and checklists are joined, never replaced.
- A long mail conversation keeps one name, also after the mail program drops its
  oldest mails from the list (`mail-tool/src/names.js`).
- A save is whole or not at all. If it fails, the screen goes back to what is stored.

## Folder map

| Folder | What it is |
|---|---|
| `app/` | The app: `index.html`, `css/`, `js/` (numbered, loaded in order, no build step), `fonts/`, `icons/` |
| `windows/` | `Install DueDesk on Windows.cmd`, `install.ps1`, the uninstaller and the icon |
| `android/` | The Android app: `MainActivity.java` (a WebView around `app/`, and the bridge), `Links.java` (which addresses are allowed), `Updater.java` and `ApkProvider.java` (updates), `LinkActivity.java` (`duedesk://link`), its build script and signer, and its tests (`test/`, `jvm-test/`) |
| `claude-setup/` | What Claude follows: `START HERE.md` (set up and update), `refresh-procedure.md` (each collection), `by-hand.md` (swapping files), `helper-cli.js` (plans and checks every write), `CLAUDE.md` (goes to the top of the zip) |
| `for-claude/` | What Claude fetches when somebody sends it the link of this repository: the folder "Set up with Claude" of the last release, with `files.txt` (its version, and a checksum of each file). `release.sh` makes it. Do not edit it by hand: change `claude-setup/` or `app/` instead |
| `mail-tool/` | DueDesk Mail: `src/` (`boxes.js` finds the server and knows which password it wants, `mailbox.js` reads, `files.js` opens attachments, `names.js` names conversations), `manifest.json` (the form people fill in), `build.mjs`, `test/` |
| `guide/` | The PDF guide: `build.py` draws it (contents page, links and bookmarks included) and stops if text runs off a page, `readme-shots.mjs` takes its screenshots |
| `tests/` | Playwright tests (see below) |
| `tools/` | `build-page.py` (the app in one file, for Claude to publish), `build-helper.mjs` (the helper script, the first database documents and `app/js/14-procedure.js`), `check-mcpb.py` (the add-on opens in every Claude app version), `pack.py` (puts together the setup folder of the zip, `for-claude/` and the files to attach to a release), `check-release.py` (the version is the same everywhere, nothing private is in the zip, and `for-claude/` is the same as in the zip), `mkicons.py` |

## Run it locally

```
npx http-server app -p 8765 -a 127.0.0.1
```

Then open http://127.0.0.1:8765. Opening `app/index.html` straight from disk
also works.

## Tests

The tests use Playwright with Chrome and expect the app on 127.0.0.1:8765.

| Test | Checks |
|---|---|
| `node tests/t21.mjs desk phone migrate` | Behaviour on desktop and phone, and moving data from earlier versions |
| `node tests/t22.mjs` | Settings, looks, slicers, routines and the rest of 2.2 |
| `node tests/t23.mjs` | Ways back from Settings, actions on rows, Accounts |
| `node tests/t31-merge.mjs` | The merge engine: doubles, owner's changes, deletes, notes, routines, threads |
| `node tests/t31-helper.mjs` | The helper script Claude runs: plan, check, first documents |
| `node tests/t31-app.mjs` | Imports, undo, failed saves, two windows, and the page inside Claude with a pretend database (build the page first) |
| `node tests/t32-mail.mjs` | Work mail: the two collections, the steps for each kind of mailbox, and which password each one wants (build the page first) |
| `node tests/t34-collect.mjs` | Collect now: what is sent, each reason Claude can give, nothing started twice, the bar and its messages, linking a task made by hand (build the page first) |
| `node tests/t35-older.mjs` | The older bugs fixed in 3.4 and 3.4.1: undo, failed and late saves, two windows, renames, imports, long names (build the page first) |
| `node tests/t36-update.mjs` | The update check on About: newer, up to date, offline, a private repository, Android, and inside Claude (GitHub is answered by the test) |
| `node tests/t37-link.mjs` | The phone linked to a DueDesk in Claude, and the app updating itself, with a pretend phone (build the page first) |
| `android/test/run.sh` | The updater's Java against a pretend GitHub: redirects, limits, damaged files. `LIVE=1` also asks the real one |
| `android/jvm-test/run.sh` | The rest of the app's Java on the real Android classes of Android 7, 8, 11, 15 and 16 (Robolectric; needs Maven and Java 21) |
| `node tests/t38-joining.mjs` | What the review for 3.7 found in joining, event times, routines, alerts and the helper (build the helper first) |
| `node tests/t39-screens.mjs` | What the review for 3.7 found on the screens and in the connections, with a database that answers late (build the page first) |
| `node tests/t40-sync-rules.mjs 1000` | The joining rules of the sync: single cases, then that many made-up weeks with three copies that must end up equal |
| `node tests/t41-sync.mjs` | The phone app against the page inside Claude, through a pretend Google (build the page first) |
| `node tests/t42-run.mjs` | A collection while the page is closed: the phone's changes go in, new tasks come out (build the page and the helper first) |
| `node tests/t33-times.mjs` | The owner's days and times: the schedules made from them, starting from the page, changing and pausing, Collect now for every account, and Claude saying no (build the page first) |
| `node mail-tool/test/run.mjs` | DueDesk Mail against a real mail server on this machine (needs root and Dovecot) |
| `node mail-tool/test/servers.mjs` | Which mailbox a typed mail server belongs to, and that no password goes anywhere else |
| `node mail-tool/test/pretend.mjs` | Long conversations and long lists, with a pretend mail server that answers like Gmail |
| `node mail-tool/test/quotes.mjs` | What is new in a mail that answers another one |
| `node mail-tool/test/files.mjs <folder>` | Every kind of attachment it opens (`test/fixtures.py` makes the files) |
| `node tests/t24-guide-buttons.mjs` | Every button the guide names really exists in the app, and the messages it quotes are the app's own. The sentences to send and the download addresses are the same in the guide, in this README and in the app, and each way to install has one of the two marks. `GUIDE=<the PDF>` also reads the finished guide (needs `pdftotext`) |
| `node tests/t44-from-link.mjs` | Setup from the link of this repository: runs the commands under [For Claude](#for-claude) against a small server in place of GitHub, notices a missing or damaged file, compares what came with the zip, and makes the first documents from it (build the page and the helper first). `LINK=<address of a for-claude folder>` fetches from there instead |
| `node tests/t45-release-files.mjs` | The files to attach to a release, and which of them a phone takes: with this version, and with 3.6 to 3.9.0 as they are in the git history |
| `node tests/sweep.mjs demo <out> light 1400x900,390x844` | Screenshots of every screen, plus text spill and tap-size checks |
| `node tests/apk-web-test.mjs` | The Android build's web layer with a fake Android bridge |
| `node tests/pkg-test.mjs` | The app run from the unzipped package. It stops a release when a value is wrong |
| `PWSH=<pwsh> tests/t43-windows.sh` | The Windows installer and uninstaller, with PowerShell 7 on Linux and made-up folders |

`t21 real` needs `tests/mock-real.js`, which holds real tracker data and is
never committed. The `t31` tests take `LIVE=<export file>` for a pass over real
data; they print counts only.

After a change to `claude-setup/`, `app/js/05-merge.js` or `app/js/06-sync-rules.js`, run
`node tools/build-helper.mjs` (`--check` says whether it is needed).

## Build a release

`./release.sh` checks the code, builds the page and helper for Claude, DueDesk
Mail (`npm ci` fetches its parts the first time), the Android app, the guide and `dist/DueDesk-3.9.1.zip`, then tests the unzipped package.

When all of it passed, two things are ready, and they belong together:

- `for-claude/`, now of this version. Commit it and get it on `main`: from then on the link of
  this repository sets up this version.
- `dist/attach-to-release/`. Attach every file in it to the release on GitHub:
  `DueDesk-3.9.1.zip`, `DueDesk-3.9.1.apk`, and the same two as `DueDesk.zip` and `DueDesk.apk`,
  with `DueDesk-Mail.mcpb` and `DueDesk-guide.pdf`. The names without a version never change, so
  the download links above stay right. They work only when the latest release has these files.

Three things are not in this repo and must be put back by hand before building the
Android app:

- `android/tools/`: apktool 2.9.3, android 4.1.1.4 stubs, dalvik-dx 16.0.1 and
  apksig 2.3.0 (from GitHub, Maven Central and Google's Maven repository).
- `android/signing/google-client.json`: the Google client for the sign-in (see 3.8 above).
- `android/signing/cairn-release.p12`: the release key. Keep it private. An app
  signed with any other key cannot update the installed one. Its password goes in
  `android/signing/key-password.txt`, or in the variable `DUEDESK_KEY_PASSWORD`.

## What has not been tested

The guide puts one of two marks on each way to install, "Tried on a real device" or "Not yet
tried on a real device" (page 3, **Choose your way**). They say the same as this list.

**What has been seen**, in one real Claude account and on real devices: DueDesk inside Claude as
a page with its database; Claude collecting from Gmail and Google Calendar into it, at chosen
times and with **Collect now**; an update of that DueDesk to 3.9.0, done by Claude with the files
of the release; DueDesk Mail 1.0.0 on a Windows PC; the Android app, by itself in an earlier
version and with the Claude tasks in 3.8.1; the app from its folder, in Chrome on a computer.

**What has not:**

- The setup by a new person in their own Claude account: neither from the link nor from the
  zip. What was tested here, with a small server in place of GitHub, is that the commands for
  Claude fetch every file whole and notice a damaged one, and that the first documents can be
  made from what they fetch.
- An update sentence sent by a person: neither the one with the link nor the one for the zip.
- Claude's connectors other than Gmail and Google Calendar: Microsoft 365, Zoho, Fastmail, Titan
  and Slack.
- DueDesk Mail: version 1.0.4, its download link, a Mac, a draft saved on a real mail server, and
  its scheduled run on somebody's computer. Version 1.0.0 was installed on Windows from the zip
  and read a company mailbox and a Google school mailbox.
- The Android app by itself: 3.9 and 3.9.1. An earlier version was installed and opened on a
  phone. Its web layer is tested in Chrome and its Java on the Android classes.
- The Android app with the Claude tasks: 3.9 and 3.9.1. With 3.8.1 and a real DueDesk inside
  Claude the tasks came over, and a note typed on the phone reached the database. Not seen to the
  end on a phone: an update, from the download to Android's installer. Not seen at all: a
  DueDesk inside Claude in the phone's browser, the tab that opens from the app, **Link the app
  on this phone** from the page, and **Paste**.
- The Windows installer on a real Windows PC. It is tested with PowerShell on Linux and made-up
  folders.
- The app from its folder in a browser other than Chrome.
- An online copy on real web space. The tests serve it from this machine.
- DueDesk inside Claude on an iPhone or iPad, in Safari.
- Inside Claude: the page of this very version, an update of a 3.3 DueDesk, a change of the
  collection time from the page, Undo against the real database, and the bar during a real
  collection. The tests use a stand-in for Claude.
- Live weather.
