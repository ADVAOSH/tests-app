#!/usr/bin/env bash
# עוצר בנייה לחנות אם הקנייה בה אינה קנייה אמיתית.  שימוש: check-store-pay.sh [תיקיית האפליקציה, ברירת מחדל app]
set -euo pipefail
F="${1:-app}/js/paycfg.js"
if [ "$(grep -c 'PAYCFG *=' "$F")" = 1 ] && grep -qE "^export const PAYCFG = \{ native: 'store', web: '(open|locked)' \};" "$F"; then exit 0; fi
echo "$F: הקנייה לא מוגדרת לחנות אמיתית. עוצר."; exit 1
