#!/bin/bash
# Builds everything that ships, from this folder: the page and helper for Claude, the add-on DueDesk Mail, the Android app, the guide PDF, one zip.
# Needs: node 22 with Playwright + Chrome, python3 with reportlab and Pillow, Java 17, zip.
# Android also needs android/tools/ (apktool, android.jar stubs, dx, apksig) and android/signing/cairn-release.p12.
# Neither is in the repo: see README.md.
set -e -o pipefail
V=3.8.1
ROOT="$(cd "$(dirname "$0")" && pwd)"
# One number in every place. A phone refuses an update whose code is not higher, and a hosted copy keeps its old files while sw.js names the old one
IFS=. read -r a b c <<< "$V"; CODE=$((a * 10000 + b * 100 + c))
for x in "app/js/00-util.js|D.VERSION = '$V'" "app/js/05-merge.js|M.VERSION = '$V'" "app/sw.js|'duedesk-$V'" "android/proj/apktool.yml|versionCode: '$CODE'" "android/proj/apktool.yml|versionName: $V" "android/build.sh|V:-$V" "guide/lib.py|VER = '$V'" "README.md|DueDesk-$V.zip"; do
  grep -qF -- "${x#*|}" "$ROOT/${x%%|*}" || { echo "STOP: ${x%%|*} does not say ${x#*|}"; exit 1; }
done
OUT="$ROOT/dist"; P="$OUT/DueDesk-$V"; F="$P/files"
cd "$ROOT/app" && for f in js/*.js; do node --check "$f"; done
node "$ROOT/tools/build-helper.mjs" | tail -1
python3 "$ROOT/tools/build-page.py" | tail -1
(cd "$ROOT/mail-tool" && { [ -d node_modules ] || npm ci --silent; } && node build.mjs | tail -1)
"$ROOT/android/test/run.sh" 2>/dev/null | tail -1
(cd "$ROOT/android" && ./build.sh 2>&1 | grep -E "verified|stored entries")
# the guide prints the APK checksum, so it is built after the APK. Shots need the app served on 127.0.0.1:8765.
(cd "$ROOT/guide" && node readme-shots.mjs | tail -1 && python3 build.py >/dev/null)
rm -rf "$P" && mkdir -p "$F/windows" "$F/android-source" "$P/Set up with Claude"
cp "$ROOT/guide/DueDesk-guide.pdf" "$P/START HERE - DueDesk guide.pdf"
cp "$ROOT/windows/Install DueDesk on Windows.cmd" "$ROOT/windows/Uninstall DueDesk from Windows.cmd" "$P/"
cp "$ROOT/mail-tool/build/DueDesk Mail.mcpb" "$P/"
cp "$ROOT/android/build/DueDesk-$V.apk" "$P/DueDesk for Android.apk"
C="$P/Set up with Claude"
cp "$ROOT/claude-setup/CLAUDE.md" "$P/CLAUDE.md"
cp "$ROOT/claude-setup/START HERE.md" "$ROOT/claude-setup/refresh-procedure.md" "$ROOT/claude-setup/by-hand.md" "$ROOT/claude-setup/example-update.json" "$C/"
cp "$OUT/claude/duedesk-page.html" "$OUT/claude/duedesk-helper.js" "$C/"
cp -R "$OUT/claude/database" "$C/database"
cp -R "$ROOT/app" "$F/app"
cp "$ROOT/windows/install.ps1" "$ROOT/windows/uninstall.ps1" "$ROOT/windows/duedesk.ico" "$F/windows/"
(cd "$ROOT/android" && tar cf - --exclude=tools --exclude=signing --exclude=build --exclude=proj/assets --exclude=proj/build --exclude=proj/classes.dex --exclude='*.class' --exclude='*.p12' .) | (cd "$F/android-source" && tar xf -)
cp "$ROOT/LICENSES.txt" "$F/"
cd "$OUT" && rm -f "DueDesk-$V.zip" && zip -r -X -q "DueDesk-$V.zip" "DueDesk-$V" && unzip -tq "DueDesk-$V.zip"
unzip -Z1 "DueDesk-$V.zip" > "$OUT/zip-list.txt"
for f in 'CLAUDE.md' 'START HERE - DueDesk guide.pdf' 'Set up with Claude/START HERE.md' 'Set up with Claude/duedesk-page.html' 'Set up with Claude/duedesk-helper.js' 'Set up with Claude/database/app.json' 'Set up with Claude/database/procedure_duedesk.json' 'Set up with Claude/database/helper_duedesk.json' 'DueDesk for Android.apk' 'DueDesk Mail.mcpb' 'files/app/index.html'; do
  grep -qxF "DueDesk-$V/$f" "$OUT/zip-list.txt" || { echo "STOP: $f is not in the zip"; exit 1; }
done
if grep -qiE '\.p12$|signing/|mock-real' "$OUT/zip-list.txt"; then echo "STOP: a key or private test file is in the zip"; exit 1; fi
rm -rf "/tmp/unz test" && mkdir -p "/tmp/unz test" && (cd "/tmp/unz test" && unzip -q "$OUT/DueDesk-$V.zip")
(cd "$ROOT/tests" && PKG_DIR="/tmp/unz test/DueDesk-$V/files" node pkg-test.mjs | tail -3)
(cd "$ROOT/tests" && ZIP_LIST="$OUT/zip-list.txt" node t24-guide-buttons.mjs | tail -1)
python3 "$ROOT/tools/check-mcpb.py" "$P/DueDesk Mail.mcpb"
sha256sum "$OUT/DueDesk-$V.zip" "$P/DueDesk for Android.apk" "$P/DueDesk Mail.mcpb"
