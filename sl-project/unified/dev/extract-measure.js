/* يولّد js/content/measure.js من نصوص منصة القياس المعتمدة حرفيًا
   (platform/js/content.js: intro و review و result و cert و principal و school).
   الفئات والمسارات لا تُستخرج؛ مصدرها الوحيد tracks.js.
   التشغيل من مجلد sl-project:  node unified/dev/extract-measure.js */
const fs = require('fs'), vm = require('vm'), path = require('path');
const ctx = { window: {} }; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, '../../platform/js/content.js'), 'utf8'), ctx);
const C = JSON.parse(JSON.stringify(ctx.window.SL_CONTENT));
const out = { school: C.school, principal: C.principal, initiative: { ar: C.initiative.ar, en: C.initiative.en }, stages: C.stages, intro: C.intro, review: C.review, result: C.result, cert: C.cert };
fs.writeFileSync(path.join(__dirname, '../js/content/measure.js'), `/* =====================================================================
   المنصة الموحدة · نصوص القياس والنتيجة والشهادة
   مُولَّد آليًا من sl-project/platform/js/content.js حرفيًا بواسطة
   dev/extract-measure.js. العبارة التعريفية من initiative (bridge.js)،
   والمسارات من tracks.js. لا يُعدَّل يدويًا؛ أعيدي توليده عند الحاجة.
   ===================================================================== */
(function (SL) {
 SL.content = SL.content || {};
 SL.content.measure = ${JSON.stringify(out, null, 1)};
})(window.SL = window.SL || {});
`);
console.log('measure.js written:', Object.keys(out).join(','));
