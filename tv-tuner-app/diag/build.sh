#!/usr/bin/env bash
# Android SDK olmadan derleme: Ubuntu paketleri aapt, dalvik-exchange (dx), zipalign, apksigner, android-sdk-platform-23.
# apt-get install -y aapt dalvik-exchange zipalign apksigner android-sdk-platform-23
set -euo pipefail
cd "$(dirname "$0")"
JAR=/usr/lib/android-sdk/platforms/android-23/android.jar   # aapt kaynak bağlama için
# javac için API 30 sınıfları: Maven Central'dan Robolectric android-all (Google SDK sunucusu erişilemediğinde)
CJAR=${CJAR:-/tmp/claude-0/sdk/android-all-11-robolectric-6757853.jar}
if [ ! -f "$CJAR" ]; then mkdir -p "$(dirname "$CJAR")"; curl -sSfL -o "$CJAR" \
  https://repo1.maven.org/maven2/org/robolectric/android-all/11-robolectric-6757853/android-all-11-robolectric-6757853.jar; fi
OUT=build; rm -rf $OUT; mkdir -p $OUT/gen $OUT/obj
aapt package -f -m -M AndroidManifest.xml -S res -I $JAR -J $OUT/gen -F $OUT/res.apk
javac -Xlint:-options --release 8 -encoding UTF-8 -classpath $CJAR -d $OUT/obj $(find src $OUT/gen -name '*.java')
dalvik-exchange --dex --min-sdk-version=26 --output=$OUT/classes.dex $OUT/obj
cp $OUT/res.apk $OUT/unsigned.apk
(cd $OUT && aapt add unsigned.apk classes.dex >/dev/null)
zipalign -f 4 $OUT/unsigned.apk $OUT/aligned.apk
[ -f debug.keystore ] || keytool -genkeypair -keystore debug.keystore -storepass android -keypass android \
  -alias tvdiag -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=TV Diag Debug" >/dev/null
mkdir -p ../dist
apksigner sign --ks debug.keystore --ks-pass pass:android --key-pass pass:android \
  --min-sdk-version 28 --v1-signing-enabled true --v2-signing-enabled true --v4-signing-enabled false --out ../dist/tvdiag.apk $OUT/aligned.apk
apksigner verify -v ../dist/tvdiag.apk | head -4
ls -la ../dist/tvdiag.apk
