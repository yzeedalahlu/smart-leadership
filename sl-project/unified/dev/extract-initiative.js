/* يولّد js/content/initiative.js من محتوى الكتيب V3 حرفيًا (قراءة فقط).
   التشغيل من مجلد sl-project:  node unified/dev/extract-initiative.js
   التعديل الوحيد: العبارة التعريفية المعتمدة الجديدة.
   الفئات والتطبيقات لا تُستخرج هنا؛ مصدرها الوحيد tracks.js وapps.js. */
const fs = require('fs'), vm = require('vm'), path = require('path');
const SRC = path.join(__dirname, '../../v3/js/content.js');
const OUT = path.join(__dirname, '../js/content/initiative.js');
const ctx = {}; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(SRC, 'utf8') + ';globalThis.__c={cover,about};', ctx);
const { cover, about } = JSON.parse(JSON.stringify(ctx.__c));
const TAGLINE = 'مبادرة للتمكين القيادي باستخدام أدوات الذكاء الاصطناعي وتطبيقات منصة مدرستي';
const out = {
  cover: { school: cover.school, logoAlt: cover.logoAlt, title: cover.title, titleEn: cover.titleEn, desc: cover.desc, lead: cover.lead,
           tagline: TAGLINE, creditLabel: cover.creditLabel, creditRole: cover.creditRole, creditName: cover.creditName },
  about: { title: about.title, titleEn: about.titleEn, intro: about.intro, introIcons: about.introIcons, introTags: about.introTags,
           vision: about.vision, goals: about.goals, appsTitle: about.appsTitle, appsNote: about.appsNote,
           rolesTitle: about.rolesTitle, rolesLead: about.rolesLead, guideTitle: about.guideTitle, guide: about.guide, guideNote: about.guideNote }
};
const body = `/* =====================================================================
   المنصة الموحدة · نصوص الغلاف والصفحة التعريفية
   مُولَّد آليًا من sl-project/v3/js/content.js (cover و about) حرفيًا
   بواسطة dev/extract-initiative.js، مع العبارة التعريفية المعتمدة الجديدة.
   أوصاف التطبيقات الستة في apps.js، والفئات والمسارات في tracks.js.
   لا تعدّليه يدويًا إلا لاعتماد نص جديد؛ وإلا فأعيدي توليده.
   ===================================================================== */
(function (SL) {
 SL.content = SL.content || {};
 SL.content.initiative = ${JSON.stringify(out, null, 1)};
})(window.SL = window.SL || {});
`;
fs.writeFileSync(OUT, body);
console.log('initiative.js written', Object.keys(out.about).length, 'about keys');
