/* =====================================================================
   المنصة الموحدة · التطبيقات الستة (مصدر واحد)
   المفاتيح نفسها المستخدمة في بنك أسئلة القياس، والأيقونات من الكتيب.
   v3: موضع التطبيق في مصفوفة apps بالكتيب؛ ومنه يملأ bridge.js الاسم
   الكامل (full) والوصف (d) من الصفحة التعريفية للكتيب حرفيًا.
   ===================================================================== */
(function (SL) {
 SL.content = SL.content || {};
 SL.content.apps = [
  { key: 'copilot',    v3: 0, name: 'Copilot Studio',         icon: 'copilot' },
  { key: 'automate',   v3: 1, name: 'Power Automate',         icon: 'flow' },
  { key: 'lists',      v3: 2, name: 'Microsoft Lists',        icon: 'list' },
  { key: 'reading',    v3: 3, name: 'Reading Coach',          icon: 'book' },
  { key: 'whiteboard', v3: 4, name: 'Microsoft Whiteboard',   icon: 'board' },
  { key: 'notebook',   v3: 5, name: 'OneNote Class Notebook', icon: 'notebook' }
 ];
})(window.SL = window.SL || {});
