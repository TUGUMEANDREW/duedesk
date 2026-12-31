#!/bin/bash
# Tests the parts of the Android app that are plain Java (Links, Updater, Google), without a phone and without downloads. LIVE=1 also asks the real GitHub.
set -e
cd "$(dirname "$0")"
rm -rf ../build/test && mkdir -p ../build/test
javac --release 8 -Xlint:-options -d ../build/test ../src/app/cairn/tracker/Links.java ../src/app/cairn/tracker/Updater.java ../src/app/cairn/tracker/Google.java UpdaterTest.java GoogleTest.java
java -cp ../build/test app.cairn.tracker.UpdaterTest
java -cp ../build/test app.cairn.tracker.GoogleTest
