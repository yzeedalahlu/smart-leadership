/* =====================================================================
   صفحة «التحقق من الشهادة» (عامة)
   تستدعي sl_verify_certificate بالرقم المرجعي فقط، وتعرض: الحالة، واسم
   المبادرة، والمسار، وتاريخ الإصدار. لا اسم ولا نتائج ولا بيانات شخصية.
   الحماية من الاستعلامات العشوائية والمتكررة في القاعدة نفسها (حد لكل عنوان
   وحد إجمالي)، وهنا: تحقق من الصيغة قبل الإرسال، ومهلة بين الطلبات.
   ===================================================================== */
(function (SL) {
 'use strict';
 const RE = /^SL-[0-9]{4}-[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/;
 const $ = s => document.querySelector(s);
 const form = $('#vf-form'), input = $('#vf-ref'), err = $('#vf-err'), out = $('#vf-out'), btn = $('#vf-go');
 const norm = v => String(v || '').toUpperCase().replace(/[\u0660-\u0669]/g, d => String(d.charCodeAt(0) - 0x660)).replace(/[\s\u200e\u200f]/g, '').replace(/[–—_]/g, '-');
 const fmt = (iso, cal) => {
  try {
   const d = new Date(iso + 'T12:00:00+03:00');
   const s = new Intl.DateTimeFormat(`ar-SA-u-ca-${cal}-nu-latn`, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Riyadh' }).format(d);
   return cal === 'gregory' ? s + 'م' : s.replace(/\s*هـ$/, '') + ' هـ';
  } catch (e) { return iso; }
 };
 let last = 0, busy = false;
 function show(kind, rows, note) {
  out.hidden = false; out.className = 'vf-out is-' + kind;
  out.innerHTML = '';
  const h = document.createElement('p'); h.className = 'vf-status';
  h.textContent = kind === 'valid' ? 'شهادة سارية' : kind === 'revoked' ? 'شهادة ملغاة' : 'لم يُعثر على شهادة بهذا الرقم';
  out.appendChild(h);
  if (rows) {
   const dl = document.createElement('dl');
   rows.forEach(([k, v]) => {
    const d = document.createElement('div'), t = document.createElement('dt'), dd = document.createElement('dd'); t.textContent = k;
    [].concat(v).forEach(x => { const sp = document.createElement('span'); sp.textContent = x; dd.appendChild(sp); });
    d.append(t, dd); dl.appendChild(d);
   });
   out.appendChild(dl);
  }
  if (note) { const p = document.createElement('p'); p.className = 'vf-note'; p.textContent = note; out.appendChild(p); }
 }
 async function check(ref) {
  err.textContent = '';
  if (!RE.test(ref)) { out.hidden = true; err.textContent = 'تحققي من الرقم المرجعي: يبدأ بـ SL ثم السنة ثم مجموعتين من أربعة أحرف أو أرقام.'; input.setAttribute('aria-invalid', 'true'); return; }
  input.removeAttribute('aria-invalid');
  if (busy) return;
  const wait = 1500 - (Date.now() - last);
  if (wait > 0) await new Promise(r => setTimeout(r, wait));
  busy = true; btn.disabled = true; btn.setAttribute('aria-busy', 'true'); last = Date.now();
  try {
   const r = await SL.api.verify(ref);
   if (!r || !r.found) { show('none', null, 'تأكدي من كتابة الرقم كما هو مطبوع على الشهادة.'); return; }
   const t = SL.content.tracks.byId[r.track];
   const rows = [['المبادرة', 'مبادرة القيادة الذكية'], ['المسار', t ? t.track : '—'], ['تاريخ الإصدار', [fmt(r.issued_on, 'islamic-umalqura'), fmt(r.issued_on, 'gregory')]], ['الرقم المرجعي', ref]];
   show(r.status === 'valid' ? 'valid' : 'revoked', rows, r.status === 'valid' ? 'صدرت هذه الشهادة من منصة مبادرة القيادة الذكية، وهي سارية.' : 'أُلغيت هذه الشهادة ولم تعد سارية.');
  } catch (e) {
   out.hidden = true;
   err.textContent = e && e.kind === 'rule' && e.code === 'busy' ? 'محاولات كثيرة خلال وقت قصير. انتظري دقيقة ثم أعيدي المحاولة.'
    : e && e.kind === 'config' ? 'خدمة التحقق غير مفعّلة في هذه النسخة.'
    : 'تعذّر الاتصال بخدمة التحقق الآن. تحققي من الإنترنت ثم أعيدي المحاولة.';
  } finally { busy = false; btn.disabled = false; btn.removeAttribute('aria-busy'); }
 }
 form.addEventListener('submit', e => { e.preventDefault(); const v = norm(input.value); input.value = v; check(v); });
 const q = new URLSearchParams(location.search).get('ref');
 if (q) { input.value = norm(q).slice(0, 24); check(input.value); }
})(window.SL = window.SL || {});
