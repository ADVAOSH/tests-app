#!/usr/bin/env bash
# מכין את פרויקט האנדרואיד אחרי "npx cap add android": אייקון ומסך פתיחה של טסטי, מספר גרסה ומפתח חתימה קבוע לגרסאות בדיקה.
# מפתח קבוע = אפשר להתקין גרסת בדיקה חדשה מעל הקודמת בלי למחוק אותה. זה מפתח debug בלבד, לא המפתח של החנות.
set -euo pipefail
cd "$(dirname "$0")/.."
RES=android/app/src/main/res
SRC=android-res

# אייקון: מחליפים את אייקון ברירת המחדל של Capacitor באייקון של טסטי בכל הצפיפויות
rm -rf "$RES/mipmap-anydpi-v26"
for d in mdpi hdpi xhdpi xxhdpi xxxhdpi; do
  cp "$SRC/mipmap-$d-ic_launcher.png" "$RES/mipmap-$d/ic_launcher.png"
  cp "$SRC/mipmap-$d-ic_launcher.png" "$RES/mipmap-$d/ic_launcher_round.png"
  rm -f "$RES/mipmap-$d/ic_launcher_foreground.png"
done

# מסך פתיחה: רקע בצבע הנייר עם טסטי באמצע, בגודל של כל קובץ קיים
for f in "$RES"/drawable*/splash.png; do
  size=$(identify -format '%wx%h' "$f"); w=${size%x*}; h=${size#*x}; m=$(( (w < h ? w : h) * 45 / 100 ))
  convert -size "$size" 'xc:#F7F1E3' \( "$SRC/testi-mascot-happy.png" -resize "${m}x${m}" \) -gravity center -composite "$f"
done

# בלי גיבוי אוטומטי של נתוני האפליקציה לענן
sed -i 's/android:allowBackup="true"/android:allowBackup="false"/' android/app/src/main/AndroidManifest.xml

# מספר גרסה עולה בכל בנייה, כדי שעדכון יותקן מעל הקודם
N=${GITHUB_RUN_NUMBER:-1}
sed -i -E "s/versionCode [0-9]+/versionCode $((100 + N))/; s/versionName \"[^\"]*\"/versionName \"0.2.$N\"/" android/app/build.gradle
grep -nE 'versionCode|versionName' android/app/build.gradle

# מפתח debug קבוע
mkdir -p "$HOME/.android"
cp "$SRC/debug.keystore" "$HOME/.android/debug.keystore"
