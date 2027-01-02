#!/usr/bin/env bash
# רץ בתוך אמולטור ב-CI: מתקין, פותח, מצלם ובודק שהנסיעה עלתה.
set -uo pipefail
mkdir -p shots; PKG=app.testi.drive
# טלפון מדומה שקפא לא עונה ל-adb. בלי הגבלת זמן הבדיקה כולה נתקעת ולא רואים למה, ולכן גם היומן נכתב בזמן אמת
ADB=$(command -v adb); adb() { timeout 90 "$ADB" "$@"; }
adb install -r android/app/build/outputs/apk/release/app-release.apk || exit 1
adb shell settings put secure immersive_mode_confirmations confirmed
adb logcat -c
"$ADB" logcat > shots/live.txt 2>/dev/null & LIVE=$!; trap 'kill $LIVE $HOST 2>/dev/null; grep -E "SMOKE|FATAL|ANR in|GL_|chromium" shots/live.txt | cut -c1-300 | tail -40' EXIT
(while sleep 3; do echo "$(date +%T) $(free -m | awk 'NR==2{print "host free", $7}') $(ps -C qemu-system-x86_64-headless,qemu-system-x86_64 -o rss=,pcpu= | head -1)"; done > shots/host.txt) & HOST=$!
frozen() { timeout 30 "$ADB" shell true || { echo "the simulated phone froze"; "$ADB" devices; pgrep -af "qemu-system" | cut -c1-120; sudo dmesg 2>/dev/null | grep -i "segfault\|killed process" | tail -4; free -m; tail -5 shots/host.txt; exit 1; }; }
adb shell monkey -p $PKG -c android.intent.category.LAUNCHER 1 >/dev/null
for i in 1 2 3 4; do adb exec-out screencap -p > shots/1-start-$i.png; sleep 1; done
sleep 6; adb exec-out screencap -p > shots/2-home.png
for i in $(seq 1 40); do grep -q '"step":"\(done\|failed\)"' shots/live.txt && break; frozen; sleep 5; done
adb exec-out screencap -p > shots/3-drive.png
# כפתור החזרה של הטלפון בנסיעה פותח הפסקה, ולחיצה נוספת חוזרת לנסיעה. האפליקציה נשארת פתוחה
said() { for _ in $(seq 1 15); do frozen; adb logcat -d | grep "\"step\":\"$1\"" >/dev/null && return 0; sleep 2; done; echo "missing step $1"; return 1; }
adb shell input keyevent BACK; said back || BAD=1; adb exec-out screencap -p > shots/4-back.png
adb shell input keyevent BACK; said back2 || BAD=1
# עיר אמיתית: עמוד נפרד, ולכן בודקים גם בו שהנסיעה עולה ושכפתור החזרה עוצר
for _ in 1 2 3 4 5 6; do said city && break; done; adb exec-out screencap -p > shots/5-city.png
adb shell input keyevent BACK; said cityback || BAD=1
adb shell pidof $PKG >/dev/null || { echo "back closed the app"; exit 1; }
adb shell dumpsys window | grep -iE 'KEEP_SCREEN_ON|mCurrentFocus' | head -3 | tee shots/window.txt
adb shell dumpsys package $PKG | grep -E 'versionCode|targetSdk|permission' | tee shots/package.txt
adb logcat -d > shots/logcat.txt
grep -E 'SMOKE|FATAL|Capacitor/Console' shots/logcat.txt | tail -20
! grep -q 'FATAL EXCEPTION' shots/logcat.txt && grep -q '"step":"done"' shots/logcat.txt && [ -z "${BAD:-}" ]
