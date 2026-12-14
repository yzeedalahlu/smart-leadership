# ضبط اتصال المنصة بـ Supabase

يحتاج الاتصال إلى قيمتين **عامتين** فقط:

| القيمة | من أين | مثال الشكل |
|---|---|---|
| `SUPABASE_URL` | Supabase ← مشروع `smart-leadership` ← **Project Settings ← Data API** ← Project URL | `https://abcdefghijklmnop.supabase.co` |
| `SUPABASE_PUBLISHABLE_KEY` | **Project Settings ← API Keys** ← المفتاح المنشور (**Publishable key**) الذي يبدأ بـ `sb_publishable_` — أو المفتاح العام القديم `anon` إن كان هو المتاح | `sb_publishable_…` |

هذا المفتاح مصمم ليكون علنيًا في المتصفح. حماية البيانات تأتي من سياسات RLS ودوال قاعدة البيانات، لا من إخفائه.

> **ممنوع إطلاقًا في الواجهة أو GitHub:**
> - **Secret key** (`sb_secret_…`).
> - المفتاح القديم `service_role`.
> - كلمة مرور قاعدة البيانات.
>
> المنصة وأداة البناء **ترفضان المفتاح السري تلقائيًا**، ولا تستخدمانه.

---

## 1. التجربة المحلية على جهازك

1. **ضعي القيمتين** في الملف `sl-project/unified/js/config.js`:
   ```js
   window.SL_CONFIG = {
     SUPABASE_URL: 'https://abcdefghijklmnop.supabase.co',
     SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_...'
   };
   ```
2. **شغّلي خادمًا محليًا** من مجلد `sl-project`، ثم افتحي `http://localhost:8765/unified/`:
   ```
   python3 -m http.server 8765
   ```
   - يعمل أيضًا فتح `index.html` مباشرة من الملف.
   - Supabase تسمح بطلبات `rpc` من أي مصدر بالمفتاح المنشور، فلا يلزم إعداد CORS.
3. **لا ترفعي `js/config.js` معبأ إلى GitHub.** المفتاح ليس سرًا، لكن إبقاء الملف في المستودع فارغًا يمنع ربط نسخ التطوير بقاعدة البيانات عن غير قصد. لتجاهل تعديلك المحلي على هذا الملف في Git:
   ```
   git update-index --skip-worktree sl-project/unified/js/config.js
   ```

---

## 2. التحقق من الاتصال الفعلي (بأسماء افتراضية فقط)

1. **ابدئي رحلة جديدة** باسم افتراضي، مثل «اختبار تجريبي أول»، وأكملي المسار حتى النتيجة.
2. **راجعي ما حُفظ** في SQL Editor:
   ```sql
   select status, track, display_name, pre_correct, post_correct, started_at, completed_at
     from public.participations order by started_at desc limit 5;
   ```
3. **حدّثي الصفحة** في أي مرحلة، فيجب أن تُستعاد الرحلة نفسها.
4. **افتحي أدوات المطور (F12) ← Network:**
   - تظهر طلبات `POST …/rest/v1/rpc/sl_…` فقط.
   - رمز الرحلة في جسم الطلب، لا في الرابط.

### حذف سجلات الاختبار بعد المراجعة (دون المساس بغيرها)

يُحذف كل سجل بأسماء الاختبار التي استخدمتِها فقط. نفّذي أولًا الاستعلام للعرض، وراجعي النتيجة، ثم الحذف:

```sql
-- 1) عرض ما سيُحذف
select id, display_name, status, started_at from public.participations
 where display_name in ('اختبار تجريبي أول', 'اختبار تجريبي ثان');

-- 2) الحذف (لا شهادات في هذه المرحلة، فلا يلزم حذف من جدول الشهادات)
begin;
delete from public.participations
 where display_name in ('اختبار تجريبي أول', 'اختبار تجريبي ثان')
   and not exists (select 1 from public.certificates c where c.participation_id = participations.id);
-- راجعي عدد الصفوف المحذوفة، ثم:
commit;   -- أو rollback; للتراجع
```

**قيود هذا الحذف:**
- لا يحذف إلا بالأسماء المحددة.
- يتجاهل أي مشاركة لها سجل شهادة.
- يُنفَّذ بحساب المالك في SQL Editor فقط. لا يستطيع ذلك أي دور من أدوار الواجهة.

---

## 3. النشر مستقبلًا على Netlify (لا يُنفَّذ الآن)

1. **في Netlify ← Site configuration ← Environment variables:** أضيفي `SUPABASE_URL` و`SUPABASE_PUBLISHABLE_KEY`.
2. **أمر البناء** (من مجلد `sl-project/unified`):
   ```
   python3 tools/build-public.py dist
   ```
   - مجلد النشر: `sl-project/unified/dist`.
   - تولّد الأداة `js/config.js` من المتغيرين.
   - تنسخ ما يحتاجه المتصفح فقط: `index.html` و`css/` و`js/` و`assets/`.
   - تستبعد: `supabase/` و`dev/` و`tools/` و`docs/` وكل ملفات `.md` و`.sql`.
   - تتوقف بخطأ إن وجدت مفتاح إجابات أو مفتاحًا سريًا أو ملفًا داخليًا.
3. **أضيفي عنوان الموقع النهائي** في Supabase ← Authentication ← URL Configuration، حين تُبنى لوحة المديرة. هذا لا يلزم لرحلة المستفيدات.

> لم تُعدَّل إعدادات Netlify ولم يُنشر شيء في هذه المرحلة.
