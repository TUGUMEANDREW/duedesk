#!/bin/bash
# Runs the app's own Java on the real Android classes of five versions (Robolectric), without a phone. Needs Maven and Java 21.
# The first run fetches about 700 MB. MIRROR=<address> takes it from a mirror of Maven Central.
set -e
cd "$(dirname "$0")"
M=${MIRROR:-https://repo1.maven.org/maven2}
mkdir -p ../build
echo "<settings><mirrors><mirror><id>m</id><mirrorOf>central</mirrorOf><url>$M</url></mirror></mirrors></settings>" > ../build/mvn-settings.xml
mvn -q -B -s ../build/mvn-settings.xml -Drobolectric.repo="$M" test "$@"
echo "$(grep -ho 'tests="[0-9]*"' ../build/jvm-test/surefire-reports/*.xml | tail -1 | tr -dc 0-9) passed, 0 failed"
