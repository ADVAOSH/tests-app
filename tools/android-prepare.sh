#!/usr/bin/env bash
# מכין את פרויקט האנדרואיד אחרי "npx cap add android": אייקון ומסך פתיחה של טסטי, מספר גרסה ומפתח חתימה קבוע לגרסאות בדיקה.
# מפתח קבוע = אפשר להתקין גרסת בדיקה חדשה מעל הקודמת בלי למחוק אותה. זה מפתח debug בלבד, לא המפתח של החנות.
set -euo pipefail
cd "$(dirname "$0")/.."
RES=android/app/src/main/res
SRC=android-res

# אייקון: אייקון מסתגל (רקע וקדמה נפרדים, אנדרואיד 8 ומעלה), ואייקון רגיל לכל הצפיפויות
rm -f "$RES"/drawable*/ic_launcher_foreground.xml "$RES"/drawable*/ic_launcher_background.xml "$RES"/values/ic_launcher_background.xml
for d in mdpi:108 hdpi:162 xhdpi:216 xxhdpi:324 xxxhdpi:432; do
  px=${d#*:}; d=${d%:*}
  cp "$SRC/mipmap-$d-ic_launcher.png" "$RES/mipmap-$d/ic_launcher.png"
  cp "$SRC/mipmap-$d-ic_launcher.png" "$RES/mipmap-$d/ic_launcher_round.png"
  convert "$SRC/adaptive-foreground.png" -resize "${px}x${px}" "$RES/mipmap-$d/ic_launcher_foreground.png"
  convert "$SRC/adaptive-background.png" -resize "${px}x${px}" "$RES/mipmap-$d/ic_launcher_background.png"
done
sed -i 's#@color/ic_launcher_background#@mipmap/ic_launcher_background#' "$RES"/mipmap-anydpi-v26/*.xml

# מסך מלא ומסך דולק בזמן נסיעה
MAIN=$(find android/app/src/main/java -name MainActivity.java)
PKG=$(sed -n 's/^package \(.*\);/\1/p' "$MAIN")
sed "s/__PACKAGE__/$PKG/" "$SRC/MainActivity.java" > "$MAIN"

# מסך פתיחה: רקע בצבע הנייר עם טסטי באמצע, בגודל של כל קובץ קיים
for f in "$RES"/drawable*/splash.png; do
  size=$(identify -format '%wx%h' "$f"); w=${size%x*}; h=${size#*x}; m=$(( (w < h ? w : h) * 45 / 100 ))
  convert -size "$size" 'xc:#F7F1E3' \( "$SRC/testi-mascot-happy.png" -resize "${m}x${m}" \) -gravity center -composite "$f"
done

# בלי גיבוי אוטומטי של נתוני האפליקציה לענן
sed -i 's/android:allowBackup="true"/android:allowBackup="false"/' android/app/src/main/AndroidManifest.xml
grep -q 'android:allowBackup="false"' android/app/src/main/AndroidManifest.xml

# צבע הרקע של מסך הפתיחה באנדרואיד 12 ומעלה
grep -q windowSplashScreenBackground "$RES/values/styles.xml" || \
  sed -i 's#<item name="android:background">@drawable/splash</item>#&\n        <item name="windowSplashScreenBackground">\#F7F1E3</item>#' "$RES/values/styles.xml"

# מספר גרסה עולה בכל בנייה, כדי שעדכון יותקן מעל הקודם. בניית חנות קובעת את שניהם בעצמה
N=${GITHUB_RUN_NUMBER:-1}
CODE=${TESTI_VERSION_CODE:-$((100 + N))}; NAME=${TESTI_VERSION_NAME:-0.2.$N}
sed -i -E "s/versionCode [0-9]+/versionCode $CODE/; s/versionName \"[^\"]*\"/versionName \"$NAME\"/" android/app/build.gradle
grep -nE 'versionCode|versionName' android/app/build.gradle

# מפתח debug קבוע
mkdir -p "$HOME/.android"
cp "$SRC/debug.keystore" "$HOME/.android/debug.keystore"
