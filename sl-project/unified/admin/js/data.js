/* =====================================================================
   لوحة القيادة المدرسية · طبقة البيانات
   الواجهة كلها تقرأ البيانات من هنا فقط: load() ← { rows, asOf, source }.
   في هذه المرحلة المصدر «demo» (بيانات افتراضية). عند الربط لاحقًا يُستبدل
   هذا الملف وحده، دون تغيير منطق التحليل أو العرض:
     rows ← select * from public.sl_admin_participations   (بجلسة المديرة؛ RLS)
   ملاحظات الربط (للمرحلة القادمة، لا تُنفذ الآن):
   - تحليل التطبيقات لكل مستفيدة يحتاج حقلي pre_by_app و post_by_app، وهما
     غير موجودين في العرض الحالي. البديل الجاهز: العرض sl_admin_impact_by_app
     (متوسطات لكل مسار وتطبيق للمكتملات، دون تصفية بالفترة).
   - تاريخ إصدار الشهادة (certificate_issued_at) غير موجود في العرض الحالي.
   - لا تُخزَّن أي إحصائيات: كل المؤشرات تُحسب عند العرض من الصفوف.
   ===================================================================== */
(function (SL) {
 'use strict';
 const A = SL.admin = SL.admin || {};
 const scenario = () => {
  const m = /[?&]demo=(full|few|empty)\b/.exec(location.search);
  return m ? m[1] : 'full';
 };
 A.data = {
  source: 'demo',
  scenario,
  async load() {
   const s = scenario();
   return { rows: A.demo.build(s), asOf: A.demo.AS_OF, source: 'demo', scenario: s };
  }
 };
})(window.SL = window.SL || {});
