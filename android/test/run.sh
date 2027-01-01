#!/bin/bash
# Tests the parts of the Android app that are plain Java (Links, Updater, Google), without a phone and without downloads. LIVE=1 also asks the real GitHub.
set -e
cd "$(dirname "$0")"
# the checks of the build have to stop it: no Google file, no password, a file that is not in line
(T=$(mktemp -d); cp ../keys.py ../checkalign.py ../build.sh "$T"; cd "$T"; unset WITHOUT_GOOGLE DUEDESK_KEY_PASSWORD; N=0; no() { echo "FAIL $1"; exit 1; }
python3 keys.py out 2>said && no "without the Google file"; grep -q "^STOP" said && [ ! -e out ] || no "it says why"; WITHOUT_GOOGLE=1 python3 keys.py out | grep -q "left out" || no "without it on purpose"
bash build.sh 2>said && no "without the key"; grep -q "^STOP.*release key" said || no "it names the key"; mkdir signing; : > signing/cairn-release.p12; bash build.sh 2>said && no "without the password"; grep -q "^STOP.*password" said || no "it names the password"
python3 -c "
import zipfile
for n, k in (('good', 'abc'), ('bad', 'abcd')): zipfile.ZipFile(n, 'w').writestr(k[:3] + 'x' * (0 if n == 'good' else 1) + 'yyyyyyy', 'text')"
python3 checkalign.py good > said; python3 checkalign.py bad > said && no "a file that is not in line"; cd /; rm -rf "$T"; echo "the checks of the build stop it")
rm -rf ../build/test && mkdir -p ../build/test
javac --release 8 -Xlint:-options -d ../build/test ../src/app/cairn/tracker/Links.java ../src/app/cairn/tracker/Updater.java ../src/app/cairn/tracker/Google.java UpdaterTest.java GoogleTest.java
java -cp ../build/test app.cairn.tracker.UpdaterTest
java -cp ../build/test app.cairn.tracker.GoogleTest
