/* =====================================================================
   المنصة الموحدة · عزل أنماط المصدرين دون تعديل قواعدها
   يقرأ أنماط الكتيب V3 ومنصة القياس (قراءة فقط) ويولّد نسخًا معزولة:
   - كل محدِّد يُسبق بنطاق الجزء: .v3 للكتيب، و.pm للقياس والشهادة.
   - :root و body يصبحان النطاق نفسه؛ و html في الكتيب يصبح html.sl-zoom
     (ليعمل التحكم بحجم الخط كما في V3 أثناء عرض الكتيب فقط).
   - أسماء الحركات (@keyframes) تُسبق ببادئة النطاق لمنع التصادم.
   - صفحة الطباعة الأفقية للشهادة تصبح صفحة مسماة (@page sl-cert)
     حتى لا تؤثر في طباعة الكتيب.
   القيم والتصريحات نفسها لا تتغير. التشغيل من مجلد sl-project:
     node unified/dev/scope-css.js
   ===================================================================== */
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', '..');
const JOBS = [
  { src: ['v3/css/style.css'], out: 'unified/css/booklet.scoped.css', scope: '.v3', kf: 'v3-', html: 'html.sl-zoom' },
  { src: ['platform/css/platform.css', 'platform/css/certificate.css'], out: 'unified/css/measure.scoped.css', scope: '.pm', kf: 'pm-', html: '.pm', namedPage: 'sl-cert' }
];

function splitTop(s, ch) { // تقسيم على الفاصلة خارج الأقواس
  const out = []; let d = 0, cur = '';
  for (const c of s) { if (c === '(' || c === '[') d++; if (c === ')' || c === ']') d--; if (c === ch && d === 0) { out.push(cur); cur = ''; } else cur += c; }
  out.push(cur); return out;
}
function scopeSel(sel, job) {
  return splitTop(sel, ',').map(x => {
    x = x.trim(); if (!x) return x;
    let m;
    if ((m = x.match(/^:root\b(.*)$/))) return job.scope + m[1];
    if ((m = x.match(/^html\b(.*)$/))) return job.html + m[1];
    if ((m = x.match(/^body\b(.*)$/))) return job.scope + m[1];
    if (/^(from|to|\d+%)$/.test(x)) return x;
    return job.scope + ' ' + x;
  }).join(',');
}
// محلل بسيط للكتل: يعيد كتابة المحددات والحركات مع الإبقاء على التصريحات حرفيًا
function transform(css, job, kfNames) {
  css = css.replace(/\/\*[\s\S]*?\*\//g, '');
  let i = 0, out = '';
  function block(depth, inKeyframes) {
    let res = '';
    while (i < css.length) {
      const open = css.indexOf('{', i), close = css.indexOf('}', i);
      if (close !== -1 && (open === -1 || close < open)) { res += css.slice(i, close).trim() ? css.slice(i, close) : ''; i = close + 1; return res; }
      if (open === -1) { res += css.slice(i); i = css.length; return res; }
      const head = css.slice(i, open).trim(); i = open + 1;
      if (/^@media|^@supports/.test(head)) { res += head + '{' + block(depth + 1, false) + '}'; continue; }
      if (/^@keyframes/.test(head)) { const n = head.split(/\s+/)[1]; res += '@keyframes ' + job.kf + n + '{' + block(depth + 1, true) + '}'; continue; }
      if (/^@page/.test(head)) { res += (job.namedPage ? '@page ' + job.namedPage : head) + '{' + rawBody() + '}'; continue; }
      const sel = inKeyframes ? head : scopeSel(head, job);
      let body = rawBody();
      body = body.replace(/(animation(?:-name)?\s*:\s*)([^;}]+)/g, (a, p, v) => p + v.replace(/[A-Za-z][\w-]*/g, w => kfNames.has(w) ? job.kf + w : w));
      res += sel + '{' + body + '}';
    }
    return res;
  }
  function rawBody() { const close = css.indexOf('}', i); const b = css.slice(i, close); i = close + 1; return b; }
  out = block(0, false);
  return out;
}
for (const job of JOBS) {
  const raw = job.src.map(f => fs.readFileSync(path.join(ROOT, f), 'utf8')).join('\n');
  const kfNames = new Set([...raw.matchAll(/@keyframes\s+([\w-]+)/g)].map(m => m[1]));
  let out = transform(raw, job, kfNames);
  if (job.namedPage) out += `\n${job.scope} .cert{page:${job.namedPage}}`;
  const head = `/* مولَّد آليًا بواسطة dev/scope-css.js من: ${job.src.join(' و ')} (لا يُعدَّل يدويًا).\n   نطاق العزل: ${job.scope} · بادئة الحركات: ${job.kf} */\n`;
  fs.writeFileSync(path.join(ROOT, job.out), head + out.replace(/\n\s*\n/g, '\n') + '\n');
  console.log(job.out, (out.length / 1024).toFixed(1) + 'KB', 'keyframes:', [...kfNames].join(','));
}
