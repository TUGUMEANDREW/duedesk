#!/bin/bash
# Runs the app's own Java on the real Android classes of five versions (Robolectric), without a phone. Needs Maven and Java 21.
# The first run fetches about 700 MB. MIRROR=<address> takes it from a mirror of Maven Central.
set -e
cd "$(dirname "$0")"
M=${MIRROR:-https://repo1.maven.org/maven2}
mkdir -p ../build
rm -rf ../build/jvm-src ../build/jvm-test/surefire-reports && cp -R ../src ../build/jvm-src && python3 ../keys.py ../build/jvm-src test > /dev/null
echo "<settings><mirrors><mirror><id>m</id><mirrorOf>central</mirrorOf><url>$M</url></mirror></mirrors></settings>" > ../build/mvn-settings.xml
mvn -q -B -s ../build/mvn-settings.xml -Drobolectric.repo="$M" test "$@"
echo "$(cat ../build/jvm-test/surefire-reports/*.xml | grep -o '<testsuite [^>]*' | grep -o ' tests="[0-9]*"' | tr -dc '0-9\n' | paste -sd+ | bc) passed, 0 failed"
