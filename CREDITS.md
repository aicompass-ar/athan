# المصادر والحقوق

## أصوات الأذان المدمجة جوّه التطبيق (نسخة 2.13)

الست ملفات دي هي الملفات الصوتية الوحيدة اللي جوّه الـAPK، وكل واحد منها مصدره وترخيصه مكتوبين هنا.

| الملف | التسجيل | المصدر | الترخيص |
|---|---|---|---|
| `audio/adhan/abdulbasit.mp3` | أذان القاهرة — الشيخ عبد الباسط عبد الصمد | [أذان مساجد العالم](https://archive.org/details/azaan-of-world-mosques_202608) (ملف `Cairo Abdul Baset.mp3`) | Creative Commons Public Domain Mark 1.0 كما هو معلن على صفحة المصدر |
| `audio/adhan/makkah.mp3` | أذان الحرم المكي — الشيخ علي أحمد ملا | نفس المصدر (ملف `4th Haram Makkah by Mulla.mp3`) | Creative Commons Public Domain Mark 1.0 كما هو معلن على صفحة المصدر |
| `audio/adhan/madinah.mp3` | أذان المسجد النبوي | [ويكيميديا كومنز](https://commons.wikimedia.org/wiki/File:33937_ejaz215_call-to-prayer-from-the-prophet-s-mo.ogg) — تسجيل ejaz215 عبر freesound.org | CC BY 3.0، بذكر المؤلف ejaz215 |
| `audio/adhan/aqsa.mp3` | أذان المسجد الأقصى — الشيخ ناجي قزاز | [أذان مساجد العالم](https://archive.org/details/azaan-of-world-mosques_202608) (ملف `Al-Aqsa Masjid Naaji Qazzaaz.mp3`) | Creative Commons Public Domain Mark 1.0 كما هو معلن على صفحة المصدر |
| `audio/adhan/azeez.mp3` | أذان بصوت عاقب عزيز | [ويكيميديا كومنز](https://commons.wikimedia.org/wiki/File:The_Adhan_-_Muslim_Call_to_Prayer_-_Aaqib_Azeez.mp3) — رفعه Atcovi، عمل أصلي | CC0 1.0 (إهداء للملك العام) |
| `audio/adhan/masjid.mp3` | أذان مسجد (تسجيل منشور باسم «Beautiful adhan») | [ويكيميديا كومنز](https://commons.wikimedia.org/wiki/File:Beautiful_adhan.ogg) — رفعه Adam-synagda، عمل أصلي | CC0 1.0 (إهداء للملك العام) |

كل الملفات اتحوّلت لمونو 80 kbps من التسجيلات الأصلية، والملفات الأصلية زي ما هي من غير أي تعديل في الصوت نفسه.
الملفان `refaat.mp3` و`qatami.mp3` كانوا في نسخة 2.12 واتشالوا في 2.13 لأن مفيش ترخيص معلن لمصدرهم.

## أيقونات التطبيق
من تصميمنا داخل المشروع (`athan-apk/app/src/main/res/mipmap-*`)، مفيش أي مصدر خارجي.

## الخطوط
Cairo و Noto Naskh Arabic — Google Fonts، رخصة SIL Open Font License.

## القرآن الكريم
- البث من `cdn.mp3quran.net` (مشروع mp3quran) — سور كاملة بصوت: محمد صديق المنشاوي (مرتل)، محمود خليل الحصري (مرتل)، عبد الباسط عبد الصمد (مرتل)، مشاري راشد العفاسي، ماهر المعيقلي، ياسر الدوسري، ناصر القطامي، مصطفى إسماعيل. الملفات مش مستضافة عندنا، التطبيق بيشغّلها من سيرفر mp3quran.
- قائمة السور وعدد الآيات من `everyayah.com`.

## الأذكار
- النصوص: «حصن المسلم» للشيخ سعيد بن علي بن وهف القحطاني.
- بيانات أذكار الصباح والمساء: [Seen-Arabic/Morning-And-Evening-Adhkar-DB](https://github.com/Seen-Arabic/Morning-And-Evening-Adhkar-DB) — رخصة MIT.
- أذكار النوم والاستيقاظ وبعد الصلاة وتسجيلاتها الصوتية: [YousefAsalya/Islamic-Pro-azkar-API](https://github.com/YousefAsalya/Islamic-Pro-azkar-API) — رخصة MIT، التلاوة بصوت حمد الدريهم.
- التسجيلات الصوتية المستضافة عندنا (`audio/adhkar/`): 47 ملف، كلها من المصدر ده بحجم مطابق للملفات الأصلية في المستودع (رخصة MIT). مفيش زرار في التطبيق بيشغّلها لسه، والملفات مش جوّه الـAPK.
- اتشالت يوم 15 ديسمبر 2026 سبعة تسجيلات مكنش ليها ترخيص إعادة نشر صريح: ملفان بصوت المنشاوي من mp3quran (`surah113`, `surah114`) وخمسة بصوت العفاسي من islamhouse (`ev6`, `ev7`, `ev10`, `ev18`, `ev19`). الأذكار اللي كانت مربوطة بيها بقت نص وعدّاد بس.

## التلاوات النادرة
- ١٣ تلاوة في `data/rare.json` بتتبثّ من سيرفر خارجي (`eu2.contabostorage.com`). مش مستضافة عندنا ومفيش ترخيص معلن ليها، واحنا بنشغّلها بس.
- اتشال الملفان اللي كانوا مستضافين عندنا (`abdulbasit-duha-sharh-tin.mp3` و`takwir-farida.mp3`) لأن مفيش دليل على حقنا في استضافتهم. دلوقتي مفيش تلاوة نادرة مستضافة عندنا.

## حساب المواقيت
المعادلات مكتوبة داخل المشروع (`js/prayer.js`) من الصيغ الفلكية القياسية، بدون أي مكتبة خارجية. طرق الحساب المتاحة: الهيئة المصرية العامة للمسح (الافتراضي)، رابطة العالم الإسلامي، أم القرى، ISNA، كراتشي، دبي، الكويت، قطر، سنغافورة، تركيا، وأوروبا ١٢°.
