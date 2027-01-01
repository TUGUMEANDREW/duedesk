#!/bin/bash
# Rebuilds the DueDesk Android app from the web app folder. Needs: JDK 17+, python3, the four jars in tools/
# (see the README) and, in signing/ (kept out of the repository): the release key, its password (key-password.txt, one line; or in DUEDESK_KEY_PASSWORD)
# and google-client.json (or WITHOUT_GOOGLE=1, see keys.py).
# The package id stays app.cairn.tracker and the key stays the 2.1 one, so every DueDesk installs over Cairn 2.1/2.2 and keeps its data.
set -e
cd "$(dirname "$0")"
V=${V:-3.9.0}
APP=${1:-../app}
PASS=${DUEDESK_KEY_PASSWORD:-$(cat signing/key-password.txt 2>/dev/null | tr -d '\r\n' || true)}
[ -f signing/cairn-release.p12 ] || { echo "STOP: the release key is not there. Put cairn-release.p12 in android/signing/." >&2; exit 1; }
[ -n "$PASS" ] || { echo "STOP: the password of the release key is not there. Put it in android/signing/key-password.txt, or in DUEDESK_KEY_PASSWORD." >&2; exit 1; }
X="--add-exports java.base/sun.security.x509=ALL-UNNAMED --add-exports java.base/sun.security.pkcs=ALL-UNNAMED"
rm -rf build/classes proj/assets/app proj/build build/*.apk proj/classes.dex
mkdir -p build/classes build/stub proj/assets
rm -rf build/gen && python3 keys.py build/gen
javac --release 8 -Xlint:-options -d build/stub stubsrc/android/webkit/JavascriptInterface.java
javac --release 8 -Xlint:-options -cp tools/android-stubs.jar:build/stub -d build/classes src/app/cairn/tracker/*.java build/gen/app/cairn/tracker/Keys.java
java -cp tools/dx.jar com.android.dx.command.Main --dex --min-sdk-version=24 --output=proj/classes.dex build/classes
cp -R "$APP" proj/assets/app && rm -f proj/assets/app/sw.js
java -jar tools/apktool.jar b proj -o build/unsigned.apk
python3 align.py build/unsigned.apk build/aligned.apk
[ -f signer/Sign.class ] || javac $X -cp tools/apksig-2.3.0.jar -d signer signer/Sign.java
java $X -cp tools/apksig-2.3.0.jar:signer Sign signing/cairn-release.p12 "$PASS" cairn build/aligned.apk build/DueDesk-$V.apk
python3 checkalign.py build/DueDesk-$V.apk
