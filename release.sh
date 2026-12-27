#!/bin/bash
# Builds everything that ships, from this folder: artifact copy, Android app, guide PDF, one zip.
# Needs: node 22 with Playwright + Chrome, python3 with reportlab and Pillow, Java 17, zip.
# Android also needs android/tools/ (apktool, android.jar stubs, dx, apksig) and android/signing/cairn-release.p12.
# Neither is in the repo: see README.md.
set -e
V=3.0
ROOT="$(cd "$(dirname "$0")" && pwd)"
OUT="$ROOT/dist"; P="$OUT/DueDesk-$V"; F="$P/files"
cd "$ROOT/app" && for f in js/*.js; do node --check "$f"; done
python3 "$ROOT/tools/build-artifact.py" "DueDesk: Email and Task Tracker $V" | tail -1
(cd "$ROOT/android" && ./build.sh 2>&1 | grep -E "verified|stored entries")
# the guide prints the APK checksum, so it is built after the APK. Shots need the app served on 127.0.0.1:8765.
(cd "$ROOT/guide" && node readme-shots.mjs | tail -1 && python3 build.py >/dev/null)
rm -rf "$P" && mkdir -p "$F/windows" "$F/android-source" "$P/Claude setup (optional)"
cp "$ROOT/guide/DueDesk-guide.pdf" "$P/START HERE - DueDesk guide.pdf"
cp "$ROOT/windows/Install DueDesk on Windows.cmd" "$ROOT/windows/Uninstall DueDesk from Windows.cmd" "$P/"
cp "$ROOT/android/build/DueDesk-$V.0.apk" "$P/DueDesk for Android.apk"
cp "$ROOT/claude-setup/"* "$P/Claude setup (optional)/"
cp -R "$ROOT/app" "$F/app"
cp "$ROOT/windows/install.ps1" "$ROOT/windows/uninstall.ps1" "$ROOT/windows/duedesk.ico" "$F/windows/"
(cd "$ROOT/android" && tar cf - --exclude=tools --exclude=signing --exclude=build --exclude=proj/assets --exclude=proj/build --exclude=proj/classes.dex --exclude='*.class' --exclude='*.p12' .) | (cd "$F/android-source" && tar xf -)
cp "$ROOT/LICENSES.txt" "$F/"
cd "$OUT" && rm -f "DueDesk-$V.zip" && zip -r -X -q "DueDesk-$V.zip" "DueDesk-$V" && unzip -tq "DueDesk-$V.zip"
unzip -Z1 "DueDesk-$V.zip" > "$OUT/zip-list.txt"
if grep -qiE '\.p12$|signing/|mock-real' "$OUT/zip-list.txt"; then echo "STOP: a key or private test file is in the zip"; exit 1; fi
rm -rf "/tmp/unz test" && mkdir -p "/tmp/unz test" && (cd "/tmp/unz test" && unzip -q "$OUT/DueDesk-$V.zip")
(cd "$ROOT/tests" && PKG_DIR="/tmp/unz test/DueDesk-$V/files" node pkg-test.mjs | tail -3)
(cd "$ROOT/tests" && ZIP_LIST="$OUT/zip-list.txt" node t24-guide-buttons.mjs | tail -1)
sha256sum "$OUT/DueDesk-$V.zip" "$P/DueDesk for Android.apk"
