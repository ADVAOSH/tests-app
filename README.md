# טסטי

אפליקציה לתרגול הטסט המעשי בתלת מימד. המשחק עצמו נמצא בתיקייה `sketch/` (three.js, בלי שלב בנייה).

- גרסת דפדפן: https://advaosh.github.io/tests-app/sketch/
- אפליקציית אנדרואיד: כל דחיפה לענף בונה קובץ APK לבדיקה (GitHub Actions, "Android build", תחת Artifacts).
- בנייה מקומית: `npm install && npx cap add android && npx cap sync android`, ואז לפתוח את `android/` ב-Android Studio. ל-iOS: `npx cap add ios` על מק עם Xcode.
