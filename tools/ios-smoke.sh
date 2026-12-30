#!/usr/bin/env bash
# רץ בסימולטור של אייפון ב-CI: בונה, מתקין, פותח ומצלם נסיעה.
set -euo pipefail
mkdir -p shots; ID=app.testi.drive
bash tools/native-smoke.sh ios/App/App/public
xcodebuild -project ios/App/App.xcodeproj -scheme App -configuration Debug -sdk iphonesimulator -destination 'generic/platform=iOS Simulator' -derivedDataPath dd build CODE_SIGNING_ALLOWED=NO | tail -3
UDID=$(xcrun simctl list devices available -j | python3 -c "import json,sys; d=json.load(sys.stdin)['devices']; print([x['udid'] for k in sorted(d) if 'iOS' in k for x in d[k] if x['name'].startswith('iPhone 17')][-1])")
xcrun simctl bootstatus "$UDID" -b >/dev/null
xcrun simctl install "$UDID" dd/Build/Products/Debug-iphonesimulator/App.app
SIMCTL_CHILD_NSUnbufferedIO=YES xcrun simctl launch --stdout="$PWD/shots/out.txt" --stderr="$PWD/shots/err.txt" "$UDID" $ID
sleep 8; xcrun simctl io "$UDID" screenshot shots/2-home.png
for i in $(seq 1 40); do grep -qE 'step.*(done|failed)' shots/out.txt shots/err.txt && break; sleep 5; done
xcrun simctl io "$UDID" screenshot shots/3-drive.png
for i in $(seq 1 60); do grep -qE 'step.*(city|failed)' shots/out.txt shots/err.txt && break; sleep 5; done
xcrun simctl io "$UDID" screenshot shots/4-city.png
grep -h SMOKE shots/*.txt | tail -5 || true
grep -hqE 'step.*done' shots/out.txt shots/err.txt
grep -hqE 'step.*city' shots/out.txt shots/err.txt
