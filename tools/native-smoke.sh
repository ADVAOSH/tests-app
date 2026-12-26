#!/usr/bin/env bash
# מכניס את בדיקת העשן לעותק של האפליקציה בתוך פרויקט הטלפון (לא ל-app/).  שימוש: native-smoke.sh <תיקיית public>
set -euo pipefail
cp "$(dirname "$0")/native-smoke.js" "$1/js/native-smoke.js"
sed -i.bak 's#</body>#<script type="module" src="js/native-smoke.js"></script></body>#' "$1/index.html" && rm -f "$1/index.html.bak"
grep -q native-smoke "$1/index.html"
