# 02 — Microsoft Whiteboard (مسار الطالبة)

**الحالة:** المسودة الأولى بانتظار اعتماد المديرة (77 ث، 1920×1080، 30 إطارًا/ث، MP4).

- الفيديو: `video/SL_V02_Whiteboard_draft1_1080p30.mp4`
- الحالة التطبيقية: «أعرف، أريد أن أعرف، تعلمت – دورة الماء» على لوحة حقيقية غير مشاركة مع أي جهة.
- المحتوى من الكتيب فقط: التعريف، كيف تعمل، المزايا السبع، الوصول، خطوات الاستخدام، الحالة التطبيقية، الخصوصية والاستخدام الآمن.
- الصوت: منى (ElevenLabs، eleven_v4)، اللقطة الأولى `project/media/mona_vo_whiteboard.mp3`، ونصّها في `project/vo_script.txt` وتوقيت كلماتها في `project/vo_transcript_take1.json`.

## الملفات
| الملف | الوصف |
|---|---|
| `project/scenes.html` | مشاهد الحركة (المقدمة، كيف تعمل، المزايا، الاستخدام الآمن، الختام) |
| `project/assets.html` | الشريط الثابت والشعار والعناوين والوسوم |
| `project/compose_wb.py` | خط الزمن والمونتاج والصوت والتصدير |
| `project/clean_overlay.py` | يزيل مؤشر إضافة المتصفح ووسومها من التسجيل دون تغيير الواجهة |
| `project/media/ui_recording_whiteboard.mp4` | التسجيل الأصلي للواجهة (بيانات الحساب مخفية أثناء التسجيل نفسه) |
| `project/media/ui_click_events_whiteboard.json` | توقيت النقرات وإحداثياتها |

## إعادة التصدير
```bash
cd project
python3 render_assets.py                 # طبقات L/  (ثم انسخي L/uibg.png من مشروع Copilot إن لزم)
python3 render_scenes.py intro:10.4,how:12.2,feat:13.0,safe:7.3,finale:8.2
python3 clean_overlay.py media/ui_recording_whiteboard.mp4 media/ui_recording_whiteboard_clean.mp4
mkdir -p out && python3 compose_wb.py    # out/SL_V02_Whiteboard_draft1_1080p30.mp4
```
الملف المنظّف لا يُرفع لكبر حجمه (≈790 م.ب)، ويُعاد إنتاجه بالأمر أعلاه.
