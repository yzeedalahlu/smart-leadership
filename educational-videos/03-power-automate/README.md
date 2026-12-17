# 03 — Microsoft Power Automate (للمديرة والإدارية)

**الحالة:** معتمد (86.4 ث، 1920×1080، 30 إطارًا/ث، MP4).

- الفيديو: `video/SL_V03_PowerAutomate_final_1080p30.mp4`
- المحتوى من الكتيب فقط: التعريف، طريقة العمل (المشغّل والإجراء والتدفق)، المزايا الست، مثال لكل دور (المديرة: التذكير بمواعيد تقارير الأقسام، الإدارية: الإشعار بالطلبات الجديدة)، خطوات الاستخدام، الحالة التطبيقية «تذكير أسبوعي بالتكليفات»، الاستخدام الآمن.
- الواجهة الحقيقية: تدفق مجدول باسم «تذكير أسبوعي بالتكليفات» (كل أحد 7:00 صباحًا) وشاشة اختيار الإجراء. **لم يُحفظ التدفق ولم يُشغَّل ولم يُنشأ أي اتصال**؛ لذلك يظهر الاختبار وسجل التشغيل رسمًا توضيحيًا مكتوبًا عليه ذلك.
- الخصوصية: أُخفي اسم البيئة وبيانات الحساب وشعار الجهة في الصفحة قبل التسجيل.
- الصوت: منى (ElevenLabs، eleven_v4) `project/media/mona_vo_power_automate.mp3`، ونصه `project/vo_script.txt`، وتوقيته `project/vo_timing.json`.

## الملفات
| الملف | الوصف |
|---|---|
| `project/scenes.html` | مشاهد الحركة: المقدمة، كيف يعمل، المزايا، الأدوار، الاختبار، الحالة التطبيقية، الاستخدام الآمن، الختام |
| `project/assets.html` | الشريط الثابت والشعار وشريط الخطوات والعناوين |
| `project/compose_pa.py` | خط الزمن والمونتاج والصوت والتصدير |
| `project/clean_overlay_pa.py` | يزيل طبقة إضافة المتصفح من مواضع معروفة فقط (الحواف، الشارة العلوية، المؤشر) |
| `project/media/ui_recording_pa.mp4` | التسجيل الأصلي للواجهة |
| `project/media/ui_events_pa.json` | النقرات والتحويم وعلامات الخطوات |

## إعادة التصدير
```bash
cd project
python3 render_assets.py          # ثم انسخي L/uibg.png من مشروع Copilot (يُرسم بشريط داكن)
python3 render_scenes.py intro:12.2,how:9.4,feat:13.4,roles:7.6,test:4.6,case:8.0,safe:6.6,finale:8.2
python3 clean_overlay_pa.py media/ui_recording_pa.mp4 media/ui_events_pa.json media/ui_recording_pa_clean.mp4
mkdir -p out && python3 compose_pa.py
```
