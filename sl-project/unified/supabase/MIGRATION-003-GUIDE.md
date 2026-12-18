# دليل تنفيذ تحديث قاعدة البيانات الفعلية (الترحيل 003)

**متى يُنفَّذ:** بعد اعتماد المديرة فقط.

**المدة:** دقائق، دون توقف للمنصة. الترحيل لا يحذف جداول ولا بيانات، ولا يغيّر دوال الرحلة.

## قبل التنفيذ

1. **النسخة الاحتياطية:** تحققي من وجود نسخة حديثة من Database ← Backups. وإن لم تتح في الخطة، صدّري الجدولين `participations` و`certificates` (CSV) من Table Editor.
2. **التأكد من حالة القاعدة:** شغّلي `002_security_tests.sql` في SQL Editor، وتوقعي في آخر سطر: `SL-TESTS PASSED 124/124` (الخطأ هنا مقصود).

## التنفيذ

3. افتحي SQL Editor ← New query.
4. الصقي محتوى `003_admin_dashboard.sql` كاملًا، ثم **Run**.
   - **المتوقع:** «Success. No rows returned».
   - **إذا ظهرت «الترحيل 003 مُنفَّذ بالفعل»:** لا حاجة لشيء، فقد نُفّذ من قبل.
5. شغّلي `004_admin_security_tests.sql`، وتوقعي في آخر سطر: `SL-ADMIN-TESTS PASSED 59/59`. الخطأ مقصود، ولا يُحفظ أي سجل اختبار.
6. شغّلي `002_security_tests.sql` مرة أخرى، وتوقعي: `SL-TESTS PASSED 124/124`.

## التحقق اليدوي السريع

```sql
-- الدالة موجودة وللدور authenticated فقط
select has_function_privilege('anon', 'public.sl_admin_dashboard(integer, timestamptz, uuid)', 'execute') as anon_can,       -- false
       has_function_privilege('authenticated', 'public.sl_admin_dashboard(integer, timestamptz, uuid)', 'execute') as auth_can; -- true
-- البيانات كما هي
select count(*) from public.participations;   -- العدد نفسه قبل التنفيذ
```

## بعد التنفيذ

7. أكملي `PRINCIPAL-ACCOUNT-SETUP.md`: إيقاف التسجيل العام، وروابط التوجيه، والبريد، والحساب، والصلاحية.
8. **تجربة المنصة الحالية:** ابدئي رحلة تجريبية واحدة باسم تجريبي ثم احذفيها لاحقًا، أو اكتفي بالتأكد أن الغلاف والكتيب والقياس تعمل كما هي.

## التراجع (عند أي مشكلة)

شغّلي `003_admin_dashboard_ROLLBACK.sql`. يعيد الحالة كما كانت بعد 001 تمامًا، دون المساس بالبيانات. ثم شغّلي `002` للتأكد (124/124).

## ما لا تفعليه

- لا تشغّلي `001_initial_schema.sql` مرة أخرى. هو للإنشاء الأول فقط، ويرفض التنفيذ إن وجد البنية.
- لا تشغّلي الملفات التي تبدأ بـ `LOCAL-ONLY`؛ هي للاختبار المحلي فقط.
- لا تضعي مفتاح `service_role` في أي ملف من ملفات الموقع.
