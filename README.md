# DueDesk

Mail and tasks, in order: everything that is due, on one desk.

DueDesk is a task and mail tracker that runs as plain web files. It installs on
Windows (as an app window), on Android (as an app), in any browser, or inside
Claude, where Claude fills it from your mail.

Earlier versions were called Docket (2.0) and Cairn (2.1, 2.2). Some internal
names still say `cairn` on purpose (browser storage keys `cairn.v1.*`, the
Android package `app.cairn.tracker`, the Android bridge `CairnHost`), so that
3.0 updates in place and keeps everyone's data.

## For people who just want to use it

Download `DueDesk-3.0.zip` from the release, unzip it, and open
**START HERE - DueDesk guide.pdf**. Every step and button is in there.

## Folder map

| Folder | What it is |
|---|---|
| `app/` | The app: `index.html`, `css/`, `js/` (numbered, loaded in order, no build step), `fonts/`, `icons/` |
| `windows/` | `Install DueDesk on Windows.cmd`, `install.ps1`, the uninstaller and the icon |
| `android/` | The Android wrapper (a WebView around `app/`), its build script and signer |
| `claude-setup/` | Optional: how to let Claude fill DueDesk from your mail |
| `guide/` | The PDF guide: `build.py` draws it, `readme-shots.mjs` takes its screenshots |
| `tests/` | Playwright tests (see below) |
| `tools/` | `build-artifact.py` (the copy that runs inside Claude), `mkicons.py` |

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
| `node tests/t24-guide-buttons.mjs` | Every button the guide names really exists in the app |
| `node tests/sweep.mjs demo <out> light 1400x900,390x844` | Screenshots of every screen, plus text spill and tap-size checks |
| `node tests/apk-web-test.mjs` | The Android build's web layer with a fake Android bridge |
| `node tests/pkg-test.mjs` | The app run from the unzipped package |

`t21 real` needs `tests/mock-real.js`, which holds real tracker data and is
never committed.

## Build a release

`./release.sh` checks the code, builds the Claude copy, the Android app, the
guide and `dist/DueDesk-3.0.zip`, then tests the unzipped package.

Two things are not in this repo and must be put back by hand before building the
Android app:

- `android/tools/`: apktool 2.9.3, android 4.1.1.4 stubs, dalvik-dx 16.0.1 and
  apksig 2.3.0 (all from Maven Central or GitHub).
- `android/signing/cairn-release.p12`: the release key. Keep it private. An app
  signed with any other key cannot update the installed one.

## What has not been tested

- The Windows installer on a real Windows PC.
- The Android app on a real phone (its web layer is tested in Chrome).
- Live weather, and the Send to Claude button inside Claude.
