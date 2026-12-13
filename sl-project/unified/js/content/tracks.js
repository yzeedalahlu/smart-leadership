/* =====================================================================
   المنصة الموحدة · المسارات الأربعة (المصدر الوحيد لتعريف المسارات)
   المعرّفات prin/teach/admin/stud هي نفسها في الكتيب V3 ومنصة القياس
   وبنك الأسئلة، ولا تُغيَّر. أسماء المسارات معتمدة حرفيًا.
   role: اسم الفئة كما في الكتيب · roleFull: كما في «الفئات المستفيدة»
   d: وصف الفئة، يملؤه bridge.js حرفيًا من الكتيب V3 (about.roles)
   honorific: صفة المستفيدة في الشهادة (من منصة القياس المعتمدة)
   ===================================================================== */
(function (SL) {
 SL.content = SL.content || {};
 SL.content.tracks = {
  order: ['prin', 'teach', 'admin', 'stud'],      // ترتيب «الفئات المستفيدة» في الكتيب
  byId: {
   prin:  { id: 'prin',  role: 'المديرة',  roleFull: 'مديرة المدرسة', track: 'مسار القيادة المدرسية', icon: 'star8',   honorific: 'الأستاذة',
            apps: ['copilot', 'automate', 'lists'] },
   teach: { id: 'teach', role: 'المعلمة',  roleFull: 'المعلمة',      track: 'مسار المعلمة الذكية',   icon: 'teacher', honorific: 'الأستاذة',
            apps: ['reading', 'whiteboard', 'notebook'] },
   admin: { id: 'admin', role: 'الإدارية', roleFull: 'الإدارية',     track: 'مسار الإدارة الذكية',   icon: 'admin',   honorific: 'الأستاذة',
            apps: ['copilot', 'automate', 'lists'] },
   stud:  { id: 'stud',  role: 'الطالبة',  roleFull: 'الطالبة',      track: 'مسار الطالبة الذكية',   icon: 'student', honorific: 'الطالبة',
            apps: ['reading', 'whiteboard', 'notebook'] }
  }
 };
})(window.SL = window.SL || {});
