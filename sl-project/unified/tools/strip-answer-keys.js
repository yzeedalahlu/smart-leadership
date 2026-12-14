/* =====================================================================
   أداة تطوير (لا تُنشر): تولّد نسخة بنك أسئلة القياس العامة للواجهة
   من المصدر المعتمد sl-project/platform/js/questions.js بعد حذف:
     answer  رقم الخيار الصحيح (مفتاح الإجابة، صار في قاعدة البيانات فقط)
     basis   النص الداعم للإجابة الصحيحة من الكتيب (يكشف الإجابة)
   ويبقى كل ما عداهما حرفيًا: المعرّفات والتطبيقات والمهارات والأنواع
   ونصوص الأسئلة والخيارات وترتيبها والمرجع ref.
   التشغيل من مجلد unified:  node tools/strip-answer-keys.js   (أو --check للتحقق دون كتابة)
   تتحقق الأداة بعد التوليد من تطابق كل الحقول الباقية مع المصدر.
   ===================================================================== */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const SRC = path.join(__dirname, '../../platform/js/questions.js');
const OUT = path.join(__dirname, '../js/content/source/questions.js');
const load = code => { const w = {}; vm.runInNewContext(code, { window: w }); return w.SL_QUESTIONS; };

const src = fs.readFileSync(SRC, 'utf8');
let lines = src.split('\n'), out = [], removedA = 0, removedB = 0;
for (let i = 0; i < lines.length; i++) {
  const l = lines[i];
  if (/^\s+answer: [0-2],$/.test(l)) { removedA++; continue; }
  const m = l.match(/^(\s+)basis: ".*" \}(,?)$/);
  if (m) {                         // نُقل إغلاق الكائن إلى سطر ref السابق
    const prev = out.pop();
    if (!/^\s+ref: ".*",$/.test(prev)) throw new Error('بنية غير متوقعة قبل basis في السطر ' + (i + 1));
    out.push(prev.replace(/,$/, ' }' + m[2])); removedB++; continue;
  }
  out.push(l);
}
let text = out.join('\n')
  .replace('     answer   رقم الخيار الصحيح: 0 الأول، 1 الثاني، 2 الثالث\n', '')
  .replace('     basis    النص الذي يستند إليه السؤال من الكتيب\n', '')
  .replace('   ضوابط: سؤالان', '   نسخة الواجهة العامة: حُذف منها مفتاح الإجابة (answer) والنص الداعم لها (basis).\n   التصحيح في قاعدة البيانات وحدها (supabase/001_initial_schema.sql).\n   المصدر: sl-project/platform/js/questions.js، والتوليد: unified/tools/strip-answer-keys.js\n\n   ضوابط: سؤالان');
if (removedA !== 48 || removedB !== 48) throw new Error(`المتوقع حذف 48+48، والمحذوف ${removedA}+${removedB}`);

// التحقق: كل حقل باقٍ مطابق للمصدر، ولا أثر لـ answer أو basis
const a = load(src), b = load(text);
const strip = q => { const { answer, basis, ...rest } = q; return rest; };
for (const t of Object.keys(a.sets)) for (const p of ['pre', 'post']) {
  if (JSON.stringify(a.sets[t][p].map(strip)) !== JSON.stringify(b.sets[t][p])) throw new Error('اختلاف في ' + t + '/' + p);
}
for (const k of Object.keys(a)) if (k !== 'sets' && JSON.stringify(a[k]) !== JSON.stringify(b[k])) throw new Error('اختلاف في ' + k);
if (/\banswer\s*:|\bbasis\s*:/.test(text)) throw new Error('بقي أثر لمفتاح الإجابة');
if (process.argv.includes('--check')) {      // للتحقق في الاختبارات: الملف الحالي = التوليد من المصدر
  if (fs.readFileSync(OUT, 'utf8') !== text) { console.error('questions.js لا يطابق التوليد من المصدر'); process.exit(1); }
  console.log('مطابق'); process.exit(0);
}
fs.writeFileSync(OUT, text);
console.log(`تم: حُذف answer من 48 سؤالًا وbasis من 48، وبقية الحقول مطابقة للمصدر → ${path.relative(process.cwd(), OUT)}`);
