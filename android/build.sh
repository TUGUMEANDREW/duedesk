#!/bin/bash
# Rebuilds the DueDesk Android app from the web app folder. Needs: JDK 17+, python3, the four jars in tools/
# (see the README) and the release key in signing/ (kept out of the repository).
# The package id stays app.cairn.tracker and the key stays the 2.1 one, so every DueDesk installs over Cairn 2.1/2.2 and keeps its data.
set -e
cd "$(dirname "$0")"
V=${V:-3.8.1}
APP=${1:-../app}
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
java $X -cp tools/apksig-2.3.0.jar:signer Sign signing/cairn-release.p12 cairn-release cairn build/aligned.apk build/DueDesk-$V.apk
python3 checkalign.py build/DueDesk-$V.apk
