# الفيديوهات التعليمية — مبادرة القيادة الذكية

**إعداد المبادرة وتنفيذها:** مديرة المدرسة أ. هيفاء خالد الثبيتي

ستة فيديوهات قصيرة لتطبيقات رقمية يمكن توظيفها في البيئة التعليمية لمنصة مدرستي، فيديو واحد لكل تطبيق يُستخدم في مساري الفئتين المستهدفتين. الكتيب الإلكتروني للمبادرة هو المرجع الوحيد للمحتوى.

**الحالة:** اكتمل إنتاج الفيديوهات الستة واعتُمدت، وراجعناها مراجعة نهائية في 18 ديسمبر 2026.

## الإصدارات المعتمدة (المرجع الوحيد)

| # | التطبيق | الفئتان | الملف المعتمد | الإصدار | المدة | الحجم | SHA-256 (أول 12 خانة) |
|---|---|---|---|---|---|---|---|
| 1 | Microsoft Copilot Studio | المديرة والإدارية | [`01-copilot-studio/video/SL_V01_CopilotStudio_final_1080p30.mp4`](01-copilot-studio/video/SL_V01_CopilotStudio_final_1080p30.mp4) | 1.1 | 1:29.6 | 28.0 م.ب | `298509c5f99d` |
| 2 | Microsoft Whiteboard | المعلمة والطالبة | [`02-whiteboard/video/SL_V02_Whiteboard_final_1080p30.mp4`](02-whiteboard/video/SL_V02_Whiteboard_final_1080p30.mp4) | 1.0 | 1:29.9 | 42.1 م.ب | `034fc46f50a9` |
| 3 | Microsoft Power Automate | المديرة والإدارية | [`03-power-automate/video/SL_V03_PowerAutomate_final_1080p30.mp4`](03-power-automate/video/SL_V03_PowerAutomate_final_1080p30.mp4) | 1.0 | 1:26.4 | 25.9 م.ب | `8b5d9fa91761` |
| 4 | Microsoft Lists | المديرة والإدارية | [`04-microsoft-lists/video/SL_V04_Lists_final_1080p30.mp4`](04-microsoft-lists/video/SL_V04_Lists_final_1080p30.mp4) | 1.0 | 1:26.4 | 22.0 م.ب | `fd05976ba7a0` |
| 5 | Reading Coach | المعلمة والطالبة | [`05-reading-coach/video/SL_V05_ReadingCoach_final_1080p30.mp4`](05-reading-coach/video/SL_V05_ReadingCoach_final_1080p30.mp4) | 1.0 | 1:25.5 | 29.0 م.ب | `0c73e9fc897c` |
| 6 | OneNote Class Notebook | المعلمة والطالبة | [`06-onenote-class-notebook/video/SL_V06_ClassNotebook_final_1080p30.mp4`](06-onenote-class-notebook/video/SL_V06_ClassNotebook_final_1080p30.mp4) | 1.0 | 1:28.0 | 14.4 م.ب | `b29dba646fa6` |

- **المواصفات الموحدة:** 1920×1080، و30 إطارًا/ث، وMP4 بترميز H.264 وAAC، وارتفاع صوت بين −16.3 و−15.9 LUFS.
- **التعليق:** بصوت منى من ElevenLabs.
- **ثابت في كل إطار من الإطارات الستة:** شعار وزارة التعليم، واسم المبادرة، واسم المديرة. تحققنا من ذلك آليًا في 15,774 إطارًا.
- **الإصدار 1.1 من Copilot Studio:** استبدلنا ثلاث عبارات بصيغة المسودات بعبارات نهائية (التفاصيل في [01-copilot-studio](01-copilot-studio/)).
- **ما لا يُستخدم:** المسودات والإصدارات السابقة محفوظة للرجوع إليها فقط في مجلد `archive/` داخل مجلد التطبيق، ولا يُستخدم أي منها.

## المراجعة النهائية (18 ديسمبر 2026)
- **المدة:** لا يتجاوز أي فيديو 90 ثانية، وأطولها 89.9 ث.
- **الهوية:** الشعار وشريط التوثيق ثابتان في جميع الإطارات.
- **المقدمة والخاتمة:** مقدمة «تطبيقات رقمية يمكن توظيفها في البيئة التعليمية لمنصة مدرستي» وخاتمة النشاط التطبيقي واختبار المعرفة متطابقتان في الستة.
- **الخصوصية:** راجعنا لوحات الإطارات، ولا تظهر أي بيانات حساب أو أسماء معلمات أو طالبات. الأسماء الظاهرة هي اسم المديرة المعتمد وبيانات تجريبية فقط.
- **صيغ المسودات:** لا مشاهد مؤقتة ولا عبارات خاصة بالمسودات في أي فيديو. ما لم يمكن تسجيله يظهر بوسم «رسم توضيحي — ليس تسجيلًا للواجهة».

## محتويات كل مجلد
- `video/`: الفيديو المعتمد فقط.
- `project/`: ملفات التصميم والحركة (HTML)، وأكواد التركيب (Python)، والخطوط، والوسائط (التسجيل الآمن، وأحداث النقر، والتعليق الصوتي، والشعار)، والنص الصوتي، وتعليمات إعادة التصدير.
- `archive/` (إن وُجد): إصدارات سابقة للرجوع إليها فقط.

## التخزين والاستضافة
- **النسخ الأصلية:** في هذا المجلد على فرع `educational-videos`. كل ملف أقل من 50 م.ب، أي دون حد GitHub البالغ 100 م.ب، فلا حاجة إلى Git LFS ولا إلى أي خدمة مدفوعة.
- **نسخ العرض في المنصة:** نسخ ويب مضغوطة من الملفات المعتمدة، بحجم 5.4 إلى 7.6 م.ب للفيديو، في فرع `videos-integration` داخل `sl-project/unified/assets/videos/`. تُنشر مع المنصة ولا تُحمَّل إلا عند ضغط التشغيل.

| التطبيق | نسخة العرض في المنصة |
|---|---|
| Microsoft Copilot Studio | `sl-project/unified/assets/videos/copilot-studio.mp4` |
| Microsoft Whiteboard | `sl-project/unified/assets/videos/whiteboard.mp4` |
| Microsoft Power Automate | `sl-project/unified/assets/videos/power-automate.mp4` |
| Microsoft Lists | `sl-project/unified/assets/videos/microsoft-lists.mp4` |
| Reading Coach | `sl-project/unified/assets/videos/reading-coach.mp4` |
| OneNote Class Notebook | `sl-project/unified/assets/videos/class-notebook.mp4` |

- **المستودع عام:** يمكن لأي زائر مشاهدة الفيديوهات وتنزيلها دون تسجيل الدخول إلى GitHub.
- **ما لا يُحفظ:** إطارات الرسم المؤقتة وملفات الذاكرة المؤقتة لا تُرفع، لأنها تُولَّد من الأكواد.
