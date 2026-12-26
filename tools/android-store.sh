#!/usr/bin/env bash
# בונה את קובץ ההעלאה ל-Google Play (AAB חתום).
# מפתח ההעלאה לא נמצא בריפו, כי הריפו ציבורי. נותנים אותו דרך משתני סביבה:
#   TESTI_KEYSTORE=/path/upload.p12  TESTI_KEYSTORE_PASS_FILE=/path/pass.txt  bash tools/android-store.sh 1.0.0
# צריך: Node 24 ומעלה, JDK 21, Android SDK (ANDROID_HOME), ImageMagick.
set -euo pipefail
cd "$(dirname "$0")/.."
: "${TESTI_KEYSTORE:?חסר מפתח העלאה}" "${TESTI_KEYSTORE_PASS_FILE:?חסר קובץ סיסמה}"
export TESTI_VERSION_NAME=${1:?חסר מספר גרסה, למשל 1.0.0}
# גדל בכל שעה, ולכן כל העלאה חדשה גבוהה מהקודמת
export TESTI_VERSION_CODE=${TESTI_VERSION_CODE:-$(date -u +%y%m%d%H)}
OUT=${TESTI_OUT:-dist}; mkdir -p "$OUT"

# בניית בדיקה עם רכישות מדומות אסורה בחנות
if grep -qE "native: *'sim'" app/js/paycfg.js 2>/dev/null; then echo "paycfg.js במצב רכישות מדומות. עוצר."; exit 1; fi

rm -rf android
npx cap add android
bash tools/android-prepare.sh
npx cap sync android
(cd android && ./gradlew bundleRelease --no-daemon)

AAB="$OUT/testi-$TESTI_VERSION_NAME-$TESTI_VERSION_CODE.aab"
jarsigner -keystore "$TESTI_KEYSTORE" -storepass:file "$TESTI_KEYSTORE_PASS_FILE" -sigalg SHA256withRSA -digestalg SHA-256 \
  -signedjar "$AAB" android/app/build/outputs/bundle/release/app-release.aab upload >/dev/null
jarsigner -verify "$AAB" | grep -q 'jar verified' && echo "OK $AAB"
