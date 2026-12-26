#!/usr/bin/env bash
# מכין את פרויקט האייפון אחרי "npx cap add ios": אייקון, מסך פתיחה, הרשאת תנועה, גרסה, אייפון בלבד.
set -euo pipefail
cd "$(dirname "$0")/.."
APP=ios/App/App; SRC=ios-res; PLIST="$APP/Info.plist"; PROJ=ios/App/App.xcodeproj/project.pbxproj

cp "$SRC/icon-1024.png" "$APP/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png"
for f in "$APP"/Assets.xcassets/Splash.imageset/*.png; do cp "$SRC/splash.png" "$f"; done
cp "$SRC/AppDelegate.swift" "$APP/AppDelegate.swift"

put() { /usr/libexec/PlistBuddy -c "Delete :$1" "$PLIST" 2>/dev/null || true; /usr/libexec/PlistBuddy -c "Add :$1 $2 $3" "$PLIST"; }
put CFBundleDevelopmentRegion string he
put NSMotionUsageDescription string "טסטי משתמשת בתנועת הטלפון כדי להזיז את המבט למראות בזמן הנסיעה. המידע לא נשמר ולא נשלח."
put ITSAppUsesNonExemptEncryption bool false
/usr/libexec/PlistBuddy -c "Set :UIRequiredDeviceCapabilities:0 arm64" "$PLIST"

NAME=${TESTI_VERSION_NAME:-1.0.0}; CODE=${TESTI_VERSION_CODE:-$(date -u +%y%m%d%H)}
sed -i.bak -E "s/MARKETING_VERSION = [^;]+;/MARKETING_VERSION = $NAME;/; s/CURRENT_PROJECT_VERSION = [^;]+;/CURRENT_PROJECT_VERSION = $CODE;/; s/TARGETED_DEVICE_FAMILY = \"1,2\";/TARGETED_DEVICE_FAMILY = 1;/" "$PROJ"
rm -f "$PROJ.bak"
grep -E "MARKETING_VERSION|CURRENT_PROJECT_VERSION|TARGETED_DEVICE|PRODUCT_BUNDLE_ID" "$PROJ" | sort -u
plutil -lint "$PLIST"
