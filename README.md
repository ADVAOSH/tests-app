# טסטי

אפליקציה לתרגול הטסט המעשי בתלת מימד. המשחק עצמו נמצא בתיקייה `sketch/` (three.js, בלי שלב בנייה).

- גרסת דפדפן: https://advaosh.github.io/tests-app/sketch/
- אפליקציית אנדרואיד: כל דחיפה לענף בונה קובץ APK לבדיקה (GitHub Actions, "Android build", תחת Artifacts).
- בנייה מקומית: `npm install && npx cap add android && npx cap sync android`, ואז לפתוח את `android/` ב-Android Studio. ל-iOS: `npx cap add ios` על מק עם Xcode.

## האפליקציה המלאה (`app/`)

- העיר נבנית מזרע קבוע ב-`app/js/map.js` (351 צמתים, 535 מקטעים). אחרי שינוי במפה או בדרישות השיעורים מריצים `node tools/plan-lessons.mjs`, שכותב מחדש את `app/js/routes.js`.
- קול מוקלט: `GEMINI_API_KEY=... node tools/tts.mjs` מקליט ב-Gemini TTS את כל המשפטים של המורה ושל הבוחן לתוך `app/audio/`. המפתח נקרא רק ממשתנה הסביבה ולא נשמר בריפו. `node tools/tts.mjs --list` מציג את המשפטים בלי להקליט. משפט בלי הקלטה נאמר בקול המובנה של המכשיר.
- בדיקות נסיעה אוטומטיות: `python3 -m http.server 8765` ואז `node tools/bot-run.cjs lessons` או `node tools/bot-run.cjs tests`.
