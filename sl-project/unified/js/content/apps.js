/* =====================================================================
   المنصة الموحدة · التطبيقات الستة (مصدر واحد)
   المفاتيح نفسها المستخدمة في بنك أسئلة القياس (platform/js/questions.js)،
   والأوصاف حرفيًا من الصفحة التعريفية للكتيب V3 (about.apps)،
   والأيقونات من مجموعة أيقونات الكتيب. ترتيبها ترتيب الكتيب.
   ===================================================================== */
(function (SL) {
 SL.content = SL.content || {};
 SL.content.apps = [
  { key: 'copilot',    v3: 0, name: 'Copilot Studio',         full: 'Microsoft Copilot Studio', icon: 'copilot',  d: 'بناء مساعد ذكي يجيب عن الأسئلة من مصادر تحددينها.' },
  { key: 'automate',   v3: 1, name: 'Power Automate',         full: 'Microsoft Power Automate', icon: 'flow',     d: 'أتمتة المهام المتكررة كالتذكيرات والإشعارات.' },
  { key: 'lists',      v3: 2, name: 'Microsoft Lists',        full: 'Microsoft Lists',          icon: 'list',     d: 'قوائم منظمة لمتابعة المهام والتكليفات مع الفريق.' },
  { key: 'reading',    v3: 3, name: 'Reading Coach',          full: 'Microsoft Reading Coach',  icon: 'book',     d: 'تدريب على القراءة بصوت مسموع مع ملاحظات فورية.' },
  { key: 'whiteboard', v3: 4, name: 'Microsoft Whiteboard',   full: 'Microsoft Whiteboard',     icon: 'board',    d: 'سبورة رقمية تشاركية للعصف الذهني وتنظيم الأفكار.' },
  { key: 'notebook',   v3: 5, name: 'OneNote Class Notebook', full: 'OneNote Class Notebook',   icon: 'notebook', d: 'دفتر صف رقمي ينظم الدروس وأعمال الطالبات.' }
 ];
 SL.content.appsNote = 'تختلف إتاحة بعض التطبيقات وخصائصها بحسب الحساب المدرسي والترخيص وإعدادات الجهة التعليمية.';
})(window.SL = window.SL || {});
