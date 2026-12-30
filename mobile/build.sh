#!/bin/bash
set -eu
cd "$(dirname "$0")"
SDK=${ANDROID_HOME:?Set ANDROID_HOME}
tools=$SDK/build-tools/35.0.0
jar=$SDK/platforms/android-35/android.jar
out=$(mktemp -d)
trap 'rm -rf "$out"' EXIT
mkdir "$out/classes"
if [ -n "${ECJ:-}" ]; then
 java -jar "$ECJ" -1.8 -proc:none -bootclasspath "$jar:$tools/core-lambda-stubs.jar" -d "$out/classes" Main.java
else
 javac -source 8 -target 8 -bootclasspath "$jar:$tools/core-lambda-stubs.jar" -d "$out/classes" Main.java
fi
"$tools/d8" --min-api 26 --lib "$jar" --output "$out" "$out"/classes/org/results/*.class
"$tools/aapt" package -f -I "$jar" -M AndroidManifest.xml -S res -A assets -F "$out/raw.apk"
(cd "$out"; "$tools/aapt" add raw.apk classes.dex)
"$tools/zipalign" -f 4 "$out/raw.apk" "$out/aligned.apk"
"$tools/apksigner" sign --ks "${KEYSTORE:?Set KEYSTORE}" --ks-pass env:KS_PASS --out NEC-Results-2.0.apk "$out/aligned.apk"
"$tools/apksigner" verify --verbose NEC-Results-2.0.apk
