# DueDesk

Mail and tasks, in order: everything that is due, on one desk.

DueDesk is a task and mail tracker. Claude does the collecting: it reads your
mail, chat and calendar at the times you choose and turns them into tasks, without
doubles and without touching what you changed. You add a task by hand only when
it is in nobody's mail.

It is a set of plain web files, so it also runs on Windows (as an app window),
on Android (as an app) and in any browser. Claude cannot reach such a copy: there
you swap a file with Claude when you want new tasks.

Earlier versions were called Docket (2.0) and Cairn (2.1, 2.2). Some internal
names still say `cairn` on purpose (browser storage keys `cairn.v1.*`, the
Android package `app.cairn.tracker`, the Android bridge `CairnHost`), so that
every update installs in place and keeps everyone's data.

## For people who just want to use it

You need `DueDesk-3.4.zip`. Set it up inside Claude in three steps:

1. Open https://claude.ai/code/projects/browse, press **New project**, name it
   DueDesk, add the zip under **Context** and press **Create project**.
2. Send: *Set up DueDesk for me from this zip, and make its scheduled task.*
3. Open the link Claude gives you, answer the questions and press **Start
   collecting**. One of the questions is on which days, and at what time, your
   tasks should be ready.

The guide in the zip (**START HERE - DueDesk guide.pdf**) shows each step with a
picture, and how to install DueDesk on Windows, Android or in a browser.

### Work, school and personal mail

| The mailbox | Who reads it | Computer on? | Password |
|---|---|---|---|
| Gmail and Google Workspace (several), Microsoft 365 and Outlook.com, Zoho, Fastmail, Titan | Claude, through its own connectors | Not needed | The normal one, on the provider's page |
| A company's own mail server | **DueDesk Mail**, an add-on for the Claude desktop app | Needed | The normal one of that mailbox |
| Yahoo, iCloud, and a Google mailbox whose school blocks the connector | **DueDesk Mail** | Needed | An app password |

DueDesk Mail (`DueDesk Mail.mcpb` in the zip) is installed with a double-click,
finds the mail server by itself, and can read and save drafts only. After the
install its switch must be set to Enabled. The collection of such a mailbox is a
second scheduled task, tied to that computer.

### When it collects

The owner chooses the days and the time, in the first questions and later in
Settings, Accounts, **When Claude collects**, or switches to **Only when I ask**.
Claude makes the scheduled tasks; the page sets their time and starts them, with
two tools of the viewer's own "Claude Code Remote" connection (`update_trigger`,
`fire_trigger`). **Collect now** starts every account. A task that needs a
computer only reaches it when it starts by its schedule, so for work mail the page
moves that task to two minutes ahead and puts the usual time back after the run.
If Claude refuses a call, the page shows one sentence to send in the chat instead.
All of it is in `app/js/58-collect.js`.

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
| `android/` | The Android wrapper (a WebView around `app/`), its build script and signer |
| `claude-setup/` | What Claude follows: `START HERE.md` (set up and update), `refresh-procedure.md` (each collection), `by-hand.md` (swapping files), `helper-cli.js` (plans and checks every write), `CLAUDE.md` (goes to the top of the zip) |
| `mail-tool/` | DueDesk Mail: `src/` (`boxes.js` finds the server and knows which password it wants, `mailbox.js` reads, `files.js` opens attachments, `names.js` names conversations), `manifest.json` (the form people fill in), `build.mjs`, `test/` |
| `guide/` | The PDF guide: `build.py` draws it and stops if text runs off a page, `readme-shots.mjs` takes its screenshots |
| `tests/` | Playwright tests (see below) |
| `tools/` | `build-page.py` (the app in one file, for Claude to publish), `build-helper.mjs` (the helper script, the first database documents and `app/js/14-procedure.js`), `check-mcpb.py` (the add-on opens in every Claude app version), `mkicons.py` |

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
| `node tests/t33-times.mjs` | The owner's days and times: the schedules made from them, starting from the page, changing and pausing, Collect now for every account, and Claude saying no (build the page first) |
| `node mail-tool/test/run.mjs` | DueDesk Mail against a real mail server on this machine (needs root and Dovecot) |
| `node mail-tool/test/files.mjs <folder>` | Every kind of attachment it opens (`test/fixtures.py` makes the files) |
| `node tests/t24-guide-buttons.mjs` | Every button the guide names really exists in the app |
| `node tests/sweep.mjs demo <out> light 1400x900,390x844` | Screenshots of every screen, plus text spill and tap-size checks |
| `node tests/apk-web-test.mjs` | The Android build's web layer with a fake Android bridge |
| `node tests/pkg-test.mjs` | The app run from the unzipped package |

`t21 real` needs `tests/mock-real.js`, which holds real tracker data and is
never committed. The `t31` tests take `LIVE=<export file>` for a pass over real
data; they print counts only.

After a change to `claude-setup/` or `app/js/05-merge.js`, run
`node tools/build-helper.mjs` (`--check` says whether it is needed).

## Build a release

`./release.sh` checks the code, builds the page and helper for Claude, DueDesk
Mail (`npm ci` fetches its parts the first time), the Android app, the guide and `dist/DueDesk-3.4.zip`, then tests the unzipped package.

Two things are not in this repo and must be put back by hand before building the
Android app:

- `android/tools/`: apktool 2.9.3, android 4.1.1.4 stubs, dalvik-dx 16.0.1 and
  apksig 2.3.0 (all from Maven Central or GitHub).
- `android/signing/cairn-release.p12`: the release key. Keep it private. An app
  signed with any other key cannot update the installed one.

## What has not been tested

- The Windows installer on a real Windows PC.
- The Android app on a real phone (its web layer is tested in Chrome).
- Live weather.
- The three-step setup by a second person in their own Claude account.
- DueDesk Mail on a Mac. On Windows it was installed and read a company mailbox
  and a Google school mailbox.
- The scheduled run of DueDesk Mail on somebody's computer.
- The page starting a task and changing its time in a real Claude account. The
  tests use a stand-in for Claude; the calls follow the tools' own descriptions.
