# أذان — رفيق الصلاة

تطبيق ويب (PWA) عربي بالكامل: مواقيت الصلاة محسوبة على الجهاز، أذان، أذكار بالقراءة والسماع، والقرآن الكريم بسبعة قرّاء.

- بدون إعلانات، بدون تسجيل، وبدون أي تتبّع.
- مواقيت الصلاة بتتحسب على الموبايل نفسه (معادلات فلكية) — مفيش API مدفوع ولا اشتراك.
- يشتغل بعد أول فتحة من غير نت (service worker).
- التثبيت: افتح الرابط في Chrome على أندرويد ← ⋮ ← «إضافة إلى الشاشة الرئيسية».

## التشغيل محليًا
أي سيرفر ملفات ساكن:

```bash
python3 -m http.server 8080
```

## الملفات
- `js/prayer.js` — حساب المواقيت (بدون مكتبات).
- `js/quran.js` — مشغل القرآن، القرّاء، التحميل للاستماع بدون نت.
- `js/adhkar.js` — الأذكار والعدّاد والتسجيلات.
- `sw.js` — الكاش والعمل بدون نت.

## العنوان
التطبيق بيشتغل على GitHub Pages: <https://aicompass-ar.github.io/athan/> — كل المسارات نسبية، فمفيش نطاق مكتوب جوّه الملفات.

## الحقوق والتراخيص
شوف [CREDITS.md](CREDITS.md).

## Publishing

Run `./scripts/bump-release.sh NUMBER` (next higher integer) before each web deploy. It updates the shell cache version, the HTML release marker, and its asset query strings together. Do not reset WebView storage for an ordinary update.

## ملاحظة
صفحة التطبيق على الويب اتشالت بناءً على طلب صاحب التطبيق. ملف الـAPK لسه متاح على نفس المسار: `athan.apk`.
