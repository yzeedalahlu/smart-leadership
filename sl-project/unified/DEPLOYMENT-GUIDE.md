# دليل النشر — مبادرة «القيادة الذكية» (الإصدار النهائي)

> لا يُنفَّذ شيء من هذا الدليل على Supabase أو Netlify الفعليتين، ولا يُنشر على الموقع الرسمي، إلا بعد اعتماد المديرة.
> القيم بين `<…>` أمثلة تُستبدل. لا تُكتب كلمات مرور ولا مفاتيح سرية في أي ملف أو رسالة.

## 0. المكونات والمسارات

| المسار | الوصف | الاستضافة |
|---|---|---|
| `/` (`index.html`) | الغلاف، والكتيب، والرحلة المعرفية، والشهادة | Netlify |
| `/watch.html?v=…` | صفحة مشاهدة الفيديو (رموز QR) | Netlify |
| `/verify.html` | صفحة التحقق من الشهادة (عامة) | Netlify |
| `/privacy.html` | إشعار الخصوصية | Netlify |
| `/admin/` | لوحة القيادة المدرسية (المديرة فقط) | Netlify |
| `<SUPABASE_URL>/rest/v1/rpc/*` | دوال قاعدة البيانات | Supabase |
| `<SUPABASE_URL>/auth/v1/*` | دخول المديرة | Supabase Auth |
| `<SUPABASE_URL>/functions/v1/certificate-pdf` | إصدار الشهادة الموقّعة | Supabase Edge Functions |
| `sl-private/signature.png` | ملف التوقيع الخاص | Supabase Storage (خاص) |

## 1. قبل البدء

- [ ] نسخة احتياطية من قاعدة البيانات: من Database → Backups في الخطة المجانية لا توجد نسخ تلقائية. صدّري البيانات (`pg_dump`) أو جدولي `participations` و`certificates` بصيغة CSV.
- [ ] تأكدي أن 001 و003 منفذان: `select to_regprocedure('public.sl_admin_dashboard(integer, timestamp with time zone, uuid)');` تعيد قيمة غير فارغة.
- [ ] اعرفي الموقع الحالي في Netlify (اسم الموقع ورابطه) ونوع الخطة (قديمة أو بالأرصدة).

## 2. تحديث قاعدة البيانات (الترحيل 005)

1. في Supabase → SQL Editor، الصقي محتوى `supabase/005_certificates_official.sql` كاملًا ثم نفّذي. النتيجة المتوقعة: `COMMIT` دون أخطاء. الملف يتوقف وحده إن نُفّذ مرتين.
2. نفّذي اختبارات الحماية بالترتيب، ولكل منها النتيجة المتوقعة. كلها تنتهي بخطأ مقصود يتراجع عن بيانات الاختبار، فلا يُحفظ شيء:
   - `supabase/006_certificates_security_tests.sql` ← `SL-CERT-TESTS PASSED 55/55`
   - `supabase/004_admin_security_tests.sql` ← `SL-ADMIN-TESTS PASSED 59/59`
   - `supabase/002_security_tests.sql` ← `SL-TESTS PASSED 124/124`

   إن ظهر `FAILED` فتوقفي، وأرسلي اسم الاختبار الفاشل دون أي بيانات.
3. **التراجع عند الحاجة فقط:** نفّذي `supabase/005_certificates_official_ROLLBACK.sql`. يعيد الحالة كما بعد 003، ويحذف الشهادات «قيد الإصدار» فقط، وتبقى السارية والملغاة.

## 3. حساب المديرة والصلاحية واستعادة كلمة المرور

1. إنشاء الحساب وتعيين الدور: اتبعي `supabase/PRINCIPAL-ACCOUNT-SETUP.md`. الدور في `app_metadata` (`sl_role = principal`) بالـ SQL، لا من الواجهة.
2. Authentication → URL Configuration:
   - **Site URL** = `https://<الموقع>/admin/`
   - **Redirect URLs** = `https://<الموقع>/admin/` (وأي رابط معاينة Netlify عند الاختبار).
3. **رسائل الاستعادة:** خادم البريد الافتراضي في Supabase يرسل إلى أعضاء فريق المشروع فقط، وبحد منخفض جدًا. لذلك اختاري أحد الطريقين:
   - **(أ) SMTP مجاني:** مثل حساب Brevo المجاني، وهو محدود يوميًا. يُضبط في Authentication → Emails → SMTP Settings. البريد المرسل منه يجب أن يكون موثقًا.
   - **(ب) الاستعادة عبر المسؤول دون بريد:** في Authentication → Users، اختاري الحساب ← **Send password recovery**، أو عيّني كلمة مرور مؤقتة يدويًا، ثم تغيّرها المديرة بعد الدخول. لا تُرسل كلمة المرور المؤقتة في رسالة نصية عامة.
4. **مدة الجلسة:** الافتراضي ساعة للرمز مع تجديد تلقائي. للأجهزة المشتركة يُنصح بتسجيل الخروج دائمًا.

## 4. ملف التوقيع الخاص

1. على جهاز موثوق، وخارج مجلد المشروع:
   ```
   python3 tools/prepare-signature.py <صورة-التوقيع-الأصلية>.png <مجلد-خاص>/signature.png
   ```
   الأداة تجعل الخلفية شفافة، وتقص الفراغ، وتصغّر الصورة إلى 420×240 بكسل على الأكثر، وترفض الحفظ داخل المشروع.
2. في Supabase → Storage ← **New bucket** باسم `sl-private`، و**Public bucket: OFF**. لا تُضاف أي سياسة (Policy) لهذا المستودع: الوصول يبقى لمفتاح الخادم فقط.
3. ارفعي الملف باسم `signature.png` في جذر المستودع.
4. **تحقق:** يجب أن يفشل هذا الأمر (400 أو 404)، أي لا وصول دون مفتاح الخادم:
   ```
   curl -i "<SUPABASE_URL>/storage/v1/object/public/sl-private/signature.png"
   ```
5. احذفي ملف التوقيع المجهّز من الجهاز بعد الرفع إن لم تحتاجي إليه.

## 5. دالة الخادم `certificate-pdf`

1. ثبّتي Supabase CLI على جهاز المسؤول، ثم من مجلد `sl-project/unified`:
   ```
   supabase login
   supabase link --project-ref <PROJECT_REF>
   supabase functions deploy certificate-pdf --no-verify-jwt
   ```
   الدالة لا تحتاج إلى JWT: الإذن يأتي من رمز الرحلة الذي تتحقق منه القاعدة. حجمها صغير، ولا اعتماديات خارجية.
2. الأسرار، من Edge Functions → Secrets أو بالأمر `supabase secrets set …`:

   | الاسم | القيمة |
   |---|---|
   | `SITE_URL` | `https://<الموقع>` دون شرطة أخيرة. منه تُجلب الخلفيات والخطوط وتُطابق بصماتها |
   | `ALLOWED_ORIGINS` | `https://<الموقع>`، ويضاف رابط معاينة Netlify عند الاختبار، مفصولًا بفاصلة |
   | `SL_SERVICE_KEY` | **فقط** إن لم يكن `SUPABASE_SERVICE_ROLE_KEY` متاحًا تلقائيًا (مفتاح `sb_secret_…`). لا يوضع في أي ملف |
   | `SIGNATURE_OBJECT` | اختياري. الافتراضي `sl-private/signature.png` |

3. **تحقق سريع** بعد النشر:
   ```
   curl -i -X OPTIONS "<SUPABASE_URL>/functions/v1/certificate-pdf" -H "Origin: https://<الموقع>" -H "Access-Control-Request-Method: POST"
   ```
   المتوقع `204` وترويسة `Access-Control-Allow-Origin` بالموقع. ثم:
   ```
   curl -i -X POST "<SUPABASE_URL>/functions/v1/certificate-pdf" -H "Content-Type: application/json" -d '{"token":"AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA"}'
   ```
   المتوقع `404` و`{"error":"session"}`.
4. **حد التحقق لكل عنوان:** بعد أول استخدام لصفحة التحقق، نفّذي:
   ```
   select count(*), count(distinct client) from sl_private.verify_hits;
   ```
   إن كان عدد البصمات المميزة 1 دائمًا مع مستخدمين مختلفين، فالعنوان لا يصل، ويعمل الحد الإجمالي وحده. هذا آمن، لكنه أقل دقة.

## 6. البناء والنشر على Netlify

1. **البناء محليًا**، أو في Netlify وفق `netlify.toml.example`:
   ```
   SUPABASE_URL=<SUPABASE_URL> SUPABASE_PUBLISHABLE_KEY=<المفتاح المنشور> python3 tools/build-public.py dist
   ```
   الأداة ترفض المفتاح السري، وتستبعد SQL والاختبارات والأدوات والتقارير والتوقيع والنموذج التجريبي، وتكتب `dist/_headers`.
2. **انشري أولًا نشر معاينة (Deploy Preview)** لا الإنتاج:
   - بالسحب والإفلات، أو `netlify deploy --dir=dist` دون `--prod`.
   - أضيفي رابط المعاينة إلى `ALLOWED_ORIGINS` وإلى Redirect URLs مؤقتًا.
3. نفّذي الاختبار الحي (القسم 7) على رابط المعاينة.
4. بعد اعتماد المديرة فقط: انشري للإنتاج (`--prod` أو Publish deploy)، ثم احذفي رابط المعاينة من القوائم.

## 7. الاختبار الحي بعد النشر (بحسابات وبيانات تجريبية)

- [ ] **الصفحات والترويسات:**
  - [ ] `/` و`/verify.html` و`/privacy.html` و`/admin/` تفتح دون أخطاء في Console.
  - [ ] `curl -I https://<الموقع>/` يُظهر `Content-Security-Policy`.
  - [ ] `curl -I https://<الموقع>/admin/` يُظهر `Cache-Control: no-store`.
  - [ ] مخالفات CSP في Console = صفر.
- [ ] **رحلة كاملة باسم تجريبي:**
  - [ ] قبلي ← كتيب وفيديو ← بعدي ← نتيجة ← تأكيد الاسم ← إصدار.
  - [ ] ينزل PDF فيه الاسم والرقم والتاريخ والتوقيع.
  - [ ] أعيدي التنزيل: الرقم نفسه.
- [ ] **صفحة التحقق:** الرقم المرجعي يعطي «شهادة سارية» والمسار والتاريخ، دون الاسم.
- [ ] **اللوحة:**
  - [ ] الدخول، والأرقام، والسجل، وحالة الشهادة.
  - [ ] تنزيل التقارير الخمسة وفتحها.
  - [ ] الخروج.
  - [ ] الدخول بحساب غير مصرح له يُرفض.
- [ ] **استعادة كلمة المرور** بالطريق المختار في القسم 3.
- [ ] **تنظيف البيانات التجريبية** (بالـ SQL، بعد التأكد من الأسماء التجريبية):
  ```
  delete from certificates where participation_id in (select id from participations where display_name like '%تجريبي%');
  delete from participations where display_name like '%تجريبي%';
  ```

## 8. التراجع

| المكوّن | التراجع |
|---|---|
| الموقع | Netlify → Deploys → اختاري النشر السابق ← **Publish deploy**. التراجع لا يستهلك أرصدة |
| دالة الخادم | `supabase functions delete certificate-pdf`، أو أعيدي نشر نسخة سابقة. بدونها لا تصدر شهادات، وتعرض المنصة رسالة واضحة |
| قاعدة البيانات | `005_certificates_official_ROLLBACK.sql` (القسم 2.3). ملاحظة: الواجهة الجديدة لا تُصدر شهادات بعد التراجع، فتراجعي عن الموقع معه |
| التوقيع | احذفي `sl-private/signature.png` لإيقاف الإصدار فورًا. لا تصدر شهادات غير موقّعة |

## 9. الحدود المجانية (ملخص؛ التفاصيل في `FINAL-RELEASE-REPORT.md`)

- **Supabase (الخطة المجانية):**
  - 500 ميغابايت قاعدة بيانات، و5 غيغابايت نقل بيانات، و1 غيغابايت تخزين ملفات، و500 ألف استدعاء للدوال شهريًا.
  - ثانيتا معالج لكل طلب. توليد الشهادة يستغرق نحو 0.1–0.3 ثانية.
  - **يتوقف المشروع بعد أسبوع دون نشاط**، ويُستأنف يدويًا من لوحة Supabase.
- **Netlify:**
  - في خطة الأرصدة المجانية (للحسابات الجديدة منذ 4 سبتمبر 2025): 300 رصيد شهريًا. النقل 20 رصيدًا لكل غيغابايت، والنشر للإنتاج 15 رصيدًا.
  - عند نفاد الأرصدة **تتوقف المواقع حتى الشهر التالي**.
  - الخطط القديمة لها حدود مختلفة؛ راجعيها في لوحة Netlify.
