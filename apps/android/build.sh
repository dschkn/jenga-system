#!/usr/bin/env bash
set -euo pipefail
bt=${BT:-$ANDROID_HOME/build-tools/35.0.0}
jar=${ANDROID_JAR:-$ANDROID_HOME/platforms/android-35/android.jar}
out=$PWD/artifacts
mkdir -p "$out"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
mkdir -p "$tmp"/{res/drawable,classes}
cp dist/jenga-icon.png "$tmp/res/drawable/icon.png"
if [ -n "${ECJ:-}" ];then
 java -jar "$ECJ" -1.8 -proc:none -bootclasspath "$jar:$bt/core-lambda-stubs.jar" -d "$tmp/classes" apps/android/MainActivity.java
else
 javac -source 8 -target 8 -bootclasspath "$jar:$bt/core-lambda-stubs.jar" -d "$tmp/classes" apps/android/MainActivity.java
fi
"$bt/aapt" package -f -M apps/android/AndroidManifest.xml -S "$tmp/res" -I "$jar" -F "$tmp/raw.apk"
"$bt/d8" --min-api 26 --lib "$jar" --output "$tmp" "$tmp"/classes/studio/dschkn/teacher/*.class
(cd "$tmp"; zip -q raw.apk classes.dex)
"$bt/zipalign" -f 4 "$tmp/raw.apk" "$tmp/aligned.apk"
keytool -genkeypair -keystore "$tmp/test.jks" -storepass android -alias debug -keyalg RSA -keysize 2048 -validity 365 -dname CN=JengaDemo
apk="$out/Jenga-Teacher-1.0-rc-debug.apk"
"$bt/apksigner" sign --ks "$tmp/test.jks" --ks-pass pass:android --out "$apk" "$tmp/aligned.apk"
"$bt/apksigner" verify --verbose "$apk"
"$bt/aapt" dump badging "$apk"
