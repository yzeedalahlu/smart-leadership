# 02 — Microsoft Whiteboard (للمعلمة والطالبة)

**الحالة:** معتمد (89.9 ث، 1920×1080، 30 إطارًا/ث، MP4).

- الفيديو المعتمد: `video/SL_V02_Whiteboard_final_1080p30.mp4`
- المسودة الأولى (مسار الطالبة فقط) محفوظة للرجوع إليها فقط في `archive/` وملفاتها في `project/previous_draft1/`.
- المحتوى من الكتيب فقط: التعريف، كيف تعمل، المزايا السبع، دور المعلمة (الفوائد وخطوات الإعداد والمشاركة)، دور الطالبة (الفوائد وخطوات المشاركة)، الحالة التطبيقية «أعرف، أريد أن أعرف، تعلمت – دورة الماء» التي تربط الدورين، الاستخدام الآمن.
- الواجهة حقيقية على لوحة غير مشاركة مع أي جهة؛ بيانات الحساب مخفية أثناء التسجيل نفسه.
- الصوت: منى (ElevenLabs، eleven_v4) `project/media/mona_vo_whiteboard_v2.mp3`، ونصّه في `project/vo_script_v2.txt`، وتقسيمه على المشاهد في `VO_PARTS` داخل `compose_wb.py`.

## الملفات
| الملف | الوصف |
|---|---|
| `project/scenes.html` | مشاهد الحركة (المقدمة، كيف تعمل، المزايا، الاستخدام الآمن، الختام) |
| `project/assets.html` | الشريط الثابت والشعار، شريطا خطوات المعلمة والطالبة، العناوين، بطاقتا الدورين، الوسوم |
| `project/compose_wb.py` | خط الزمن والمونتاج والصوت والتصدير |
| `project/clean_overlay.py` | يزيل مؤشر إضافة المتصفح ووسومها من التسجيل دون تغيير الواجهة |
| `project/media/ui_recording_whiteboard.mp4` | التسجيل الأصلي للواجهة |
| `project/media/ui_click_events_whiteboard.json` | توقيت النقرات وإحداثياتها |

## إعادة التصدير
```bash
cd project
python3 render_assets.py                 # طبقات L/ (ثم انسخي L/uibg.png من مشروع Copilot إن ظهر فيها شريط داكن)
python3 render_scenes.py intro:10.4,how:12.2,feat:10.6,safe:7.3,finale:8.2
python3 clean_overlay.py media/ui_recording_whiteboard.mp4 media/ui_recording_whiteboard_clean.mp4
mkdir -p out && python3 compose_wb.py    # out/SL_V02_Whiteboard_draft2_1080p30.mp4
```
الملف المنظّف لا يُرفع لكبر حجمه (≈790 م.ب)، ويُعاد إنتاجه بالأمر أعلاه.
