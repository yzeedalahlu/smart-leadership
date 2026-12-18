/* =====================================================================
   المنصة الموحدة · تذييل الكتيب الموحد (مكوّن واحد قابل لإعادة الاستخدام)
   يُلحق بآخر كل صفحة من صفحات الكتيب في جميع المسارات والتصفح الحر.
   غير ثابت (ليس sticky) ولا علامة مائية؛ يأتي بعد المحتوى في مجرى الصفحة،
   والمساحة السفلية للكتيب تمنع تداخله مع شريط التنقل.
   لا يُضاف إلى غلاف المنصة لأنه يتضمن الإسناد نفسه.
   النصوص من SL.content.ui.footer، والزخرفة من SL.geo.
   ===================================================================== */
(function (SL) {
 'use strict';
 function render(extra) {
  const F = SL.content.ui.footer;
  const orn = SL.geo.divider(220, '#C9A45C');
  return `<footer class="sl-foot${extra ? ' ' + extra : ''}">
  <span class="sl-foot-orn" aria-hidden="true">${orn}</span>
  <p class="sl-foot-name">${F.name}</p>
  <p class="sl-foot-credit">${F.credit}</p>
  <p class="sl-foot-rights">${F.rights}</p>
 </footer>`;
 }
 SL.footer = { render };
})(window.SL = window.SL || {});
