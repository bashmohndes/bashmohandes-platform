# بناء APK — باشمهندس (com.bashmohandis.app)
المتطلبات: Node 20+، JDK 17 أو 21، Android SDK (platform + build-tools مطابقة
لـ android/variables.gradle)، وقبول تراخيص SDK.

```bash
npm install
npm run build          # ينسخ الواجهة إلى dist/
npx cap sync android
cd android && ./gradlew assembleDebug     # تجربة: app/build/outputs/apk/debug/
cd android && ./gradlew assembleRelease   # نشر موقّع: app/build/outputs/apk/release/
```
- توقيع الإصدار يقرأ android/keystore.properties ويشير إلى
  signing/bashmohandis-release.p12 — احفظ المفتاح وكلمة مروره بأمان ولا تنشرهما.
- قبل النشر: ضع قيم Supabase الحقيقية في src/config.js عند النشر
  (anon key فقط، لا service_role أبداً)، ثم أعد البناء والمزامنة.
- PWA كاملة أيضاً: manifest.webmanifest + sw.js + أيقونتا 192/512،
  وتُثبّت من المتصفح دون متجر.
