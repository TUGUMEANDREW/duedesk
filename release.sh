#!/bin/bash
# Builds everything that ships, from this folder: the page and helper for Claude, the add-on DueDesk Mail, the Android app, the guide PDF, one zip.
# Needs: node 22 with Playwright + Chrome, python3 with reportlab and Pillow, Java 17, zip. With pdftotext the finished guide is read back too.
# Android also needs android/tools/ (apktool, android.jar stubs, dx, apksig) and two private files in android/signing/: the release key cairn-release.p12
# with its password, and google-client.json for the sign-in with Google (WITHOUT_GOOGLE=1 builds an app without it, on purpose).
# None of them is in the repo: see README.md.
set -e -o pipefail
V=3.9.1
ROOT="$(cd "$(dirname "$0")" && pwd)"
python3 "$ROOT/tools/check-release.py" versions "$V"
OUT="$ROOT/dist"; P="$OUT/DueDesk-$V"; F="$P/files"
mkdir -p "$OUT"; LOG="$OUT/release.log"
# step "what it is" "lines to show" command: runs it, shows those lines or else the last one, and stops with the reason when it fails
step() { local what="$1" show="$2"; shift 2; if "$@" > "$LOG" 2>&1; then if [ -n "$show" ]; then grep -E "$show" "$LOG" || true; else tail -1 "$LOG"; fi; else tail -25 "$LOG"; echo "STOP: $what did not work. The reason is above, and all of it is in $LOG"; exit 1; fi; }
cd "$ROOT/app" && for f in js/*.js; do node --check "$f"; done
node "$ROOT/tools/build-helper.mjs" | tail -1
python3 "$ROOT/tools/build-page.py" | tail -1
(cd "$ROOT/mail-tool" && { [ -d node_modules ] || npm ci --silent; } && node build.mjs | tail -1)
step "The test of the Android app's Java" "" "$ROOT/android/test/run.sh"
step "The Android app" "^Google sign-in|verified|stored entries|MISALIGNED" "$ROOT/android/build.sh"
grep -q "^Google sign-in: in this app" "$LOG" || [ "$WITHOUT_GOOGLE" = 1 ] || { echo "STOP: this Android app has no sign-in with Google, so nobody could use their Claude tasks in it. Put google-client.json in android/signing/, or set WITHOUT_GOOGLE=1 if that is what you want."; exit 1; }
if grep -q "MISALIGNED" "$LOG"; then echo "STOP: files in the Android app are not aligned, and Android would refuse it."; exit 1; fi
# the guide prints the APK checksum, so it is built after the APK. Shots need the app served on 127.0.0.1:8765.
(cd "$ROOT/guide" && node readme-shots.mjs | tail -1 && python3 build.py >/dev/null)
rm -rf "$P" && mkdir -p "$F/windows" "$F/android-source"
cp "$ROOT/guide/DueDesk-guide.pdf" "$P/START HERE - DueDesk guide.pdf"
cp "$ROOT/windows/Install DueDesk on Windows.cmd" "$ROOT/windows/Uninstall DueDesk from Windows.cmd" "$P/"
cp "$ROOT/mail-tool/build/DueDesk Mail.mcpb" "$P/"
cp "$ROOT/android/build/DueDesk-$V.apk" "$P/DueDesk for Android.apk"
C="$P/Set up with Claude"
cp "$ROOT/claude-setup/CLAUDE.md" "$P/CLAUDE.md"
python3 "$ROOT/tools/pack.py" setup "$C"
cp -R "$ROOT/app" "$F/app"
cp "$ROOT/windows/install.ps1" "$ROOT/windows/uninstall.ps1" "$ROOT/windows/duedesk.ico" "$F/windows/"
(cd "$ROOT/android" && tar cf - --exclude=tools --exclude=signing --exclude=build --exclude=proj/assets --exclude=proj/build --exclude=proj/classes.dex --exclude='*.class' --exclude='*.p12' .) | (cd "$F/android-source" && tar xf -)
cp "$ROOT/LICENSES.txt" "$F/"
cd "$OUT" && rm -f "DueDesk-$V.zip" && zip -r -X -q "DueDesk-$V.zip" "DueDesk-$V" && unzip -tq "DueDesk-$V.zip"
unzip -Z1 "DueDesk-$V.zip" > "$OUT/zip-list.txt"
for f in 'CLAUDE.md' 'START HERE - DueDesk guide.pdf' 'Set up with Claude/START HERE.md' 'Set up with Claude/duedesk-page.html' 'Set up with Claude/duedesk-helper.js' 'Set up with Claude/database/app.json' 'Set up with Claude/database/procedure_duedesk.json' 'Set up with Claude/database/helper_duedesk.json' 'DueDesk for Android.apk' 'DueDesk Mail.mcpb' 'files/app/index.html'; do
  grep -qxF "DueDesk-$V/$f" "$OUT/zip-list.txt" || { echo "STOP: $f is not in the zip"; exit 1; }
done
python3 "$ROOT/tools/check-release.py" private "$OUT/DueDesk-$V.zip"
rm -rf "/tmp/unz test" && mkdir -p "/tmp/unz test" && (cd "/tmp/unz test" && unzip -q "$OUT/DueDesk-$V.zip")
step "The test of the unzipped package" "" env PKG_DIR="/tmp/unz test/DueDesk-$V/files" node "$ROOT/tests/pkg-test.mjs"
step "The test of the guide's buttons" "" env ZIP_LIST="$OUT/zip-list.txt" GUIDE="$ROOT/guide/DueDesk-guide.pdf" node "$ROOT/tests/t24-guide-buttons.mjs"
python3 "$ROOT/tools/check-mcpb.py" "$P/DueDesk Mail.mcpb"
# only now that all of it passed: what somebody gets who sends Claude the link of this repo, and the files for the release on GitHub
python3 "$ROOT/tools/pack.py" for-claude "$C"
python3 "$ROOT/tools/check-release.py" for-claude "$V" "$OUT/DueDesk-$V.zip"
step "The test of the setup from the link" "" env ZIP="$OUT/DueDesk-$V.zip" FOLDER="$ROOT/for-claude" node "$ROOT/tests/t44-from-link.mjs"
A="$OUT/attach-to-release"
python3 "$ROOT/tools/pack.py" attach "$V" "$P" "$OUT/DueDesk-$V.zip" "$A"
(cd "$A" && sha256sum *)
echo "DueDesk $V is built. Two things are left, and they belong together:"
[ -z "$(git -C "$ROOT" status --porcelain -- for-claude 2>&1)" ] && echo "1. for-claude/ is committed already. Get it on main." || echo "1. Commit the folder for-claude/ and get it on main. Until then the link of this repo sets up the version before."
echo "2. Publish the release v$V on GitHub, and attach every file in $A"
