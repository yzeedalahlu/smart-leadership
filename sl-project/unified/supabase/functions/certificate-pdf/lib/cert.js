// =====================================================================
// إنشاء شهادة الإتمام الرسمية PDF (A4 أفقي) من الأصول المعتمدة:
// الخلفية المعتمدة للمسار (مأخوذة من تصميم الشهادة نفسه) + الحقول المتغيرة
// نصًّا متجهيًّا بالخطوط المعتمدة: الاسم (El Messiri 700) والتاريخان (Tajawal)
// والرقم المرجعي (Courier)، ثم التوقيع المعتمد في موضعه.
// مواضع الحقول وأحجامها مقيسة من صفحة الشهادة في المتصفح (manifest.layout).
// =====================================================================
import { PDF, num } from './pdf.js';
import { shape, balancedSplit } from './arabic.js';
import { decodePNG, downscale } from './png.js';

const MM = 72 / 25.4;
const BIDI_CTRL = /[\u200E\u200F\u061C\u202A-\u202E\u2066-\u2069]/g;
const rgb = s => { const m = String(s).match(/\d+(\.\d+)?/g).map(Number); return m.slice(0, 3).map(v => num(v / 255)).join(' ') + ' rg'; };

export function certDates(iso) {
  const d = new Date(iso);
  const fmt = (loc, o) => { try { return new Intl.DateTimeFormat(loc, Object.assign({ timeZone: 'Asia/Riyadh' }, o)).format(d); } catch (e) { return ''; } };
  let hijri = fmt('ar-SA-u-ca-islamic-umalqura-nu-latn', { day: 'numeric', month: 'long', year: 'numeric' }).replace(BIDI_CTRL, '');
  hijri = hijri.replace(/\s*هـ$/, '').trim();
  const greg = fmt('ar-SA-u-ca-gregory-nu-latn', { day: 'numeric', month: 'long', year: 'numeric' }).replace(BIDI_CTRL, '');
  return { hijri: hijri ? hijri + ' هـ' : '', greg: greg ? greg + 'م' : d.toISOString().slice(0, 10) };
}

// ملاءمة الاسم كما في certificate.js: من 16 ملم حتى 10 في سطر واحد، ثم سطران متوازنان حتى 7.6
export function fitName(font, name, box) {
  const upm = font.unitsPerEm, tol = 0.27;
  const wmm = (t, s) => shape(font, t).width / upm * s;
  let s = 16;
  while (s > 10 && wmm(name, s) > box.w + tol) s -= 0.25;
  if (wmm(name, s) <= box.w + tol) return { size: s, lines: [name] };
  const lines = balancedSplit(font, name);
  s = 10;
  // كما يقيس المتصفح scrollHeight: أسطر بارتفاع 1.12 + ما يتجاوز به محتوى السطر الأخير أسفله
  const over = Math.max(0, ((font.ascent - font.descent) / upm - 1.12) / 2);
  const fits = v => (lines.length * 1.12 + over) * v <= box.h + tol && Math.max(...lines.map(l => wmm(l, v))) <= box.w + tol;
  while (s > 7.6 && !fits(s)) s -= 0.2;
  if (!fits(s)) {                       // احتياط لاسم بلا مسافات أو أطول من المعتاد: تصغير حتى يتسع دون قص
    const wmax = Math.max(...lines.map(l => wmm(l, s)));
    s = Math.min(s * (box.w / wmax), box.h / (lines.length * 1.12 + over));
  }
  return { size: +s.toFixed(3), lines };
}

export async function renderCertificate({ manifest, background, fonts, signature, data, sampleLabel }) {
  const L = manifest.layout, P = manifest.page, H = P.h;
  const doc = new PDF();
  const W = P.w * MM, Hpt = P.h * MM;
  const ops = [];
  const y = mm => num((H - mm) * MM), x = mm => num(mm * MM);

  // الخلفية المعتمدة
  const bgW = Math.round(P.w / 25.4 * manifest.dpi), bgH = Math.round(P.h / 25.4 * manifest.dpi);
  const bg = doc.jpeg(background, bgW, bgH);
  ops.push(`q ${num(W)} 0 0 ${num(Hpt)} 0 0 cm /${bg} Do Q`);

  const text = (font, str, sizeMm, cx, baseMm, color) => {
    const f = doc.font(font), sh = shape(font, str);
    const wmm = sh.width / font.unitsPerEm * sizeMm;
    ops.push(`BT ${color} /${f.name} ${num(sizeMm * MM)} Tf 1 0 0 1 ${x(cx - wmm / 2)} ${y(baseMm)} Tm ${doc.glyphRun(f, sh.glyphs)} ET`);
    return wmm;
  };

  // الاسم
  const nb = L.nameBox, fit = fitName(fonts.name, data.name, nb);
  const cx = nb.x + nb.w / 2;
  if (fit.lines.length === 1) {
    const slope = (L.name.baseline16 - L.name.baseline10) / 6, base = L.name.baseline10 + (fit.size - 10) * slope;
    text(fonts.name, fit.lines[0], fit.size, cx, base, rgb(L.name.color));
  } else {
    const F = fonts.name, asc = F.ascent / F.unitsPerEm, desc = -F.descent / F.unitsPerEm, lh = 1.12 * fit.size;
    const top = nb.y + (nb.h - lh * fit.lines.length) / 2, inLine = (lh - (asc + desc) * fit.size) / 2 + asc * fit.size;
    fit.lines.forEach((ln, i) => text(F, ln, fit.size, cx, top + i * lh + inLine, rgb(L.name.color)));
  }

  // تاريخ الإتمام (هجري وميلادي) كما في الشهادة المعتمدة
  const dt = certDates(data.completedAt);
  const pt2mm = v => v * 25.4 / 72;
  const dh = L.dateHijri, dg = L.dateGreg;
  text(fonts[dh.weight >= 600 ? 'bold' : 'regular'], dt.hijri, pt2mm(dh.size), dh.x + dh.w / 2, dh.baseline, rgb(dh.color));
  text(fonts[dg.weight >= 600 ? 'bold' : 'regular'], dt.greg, pt2mm(dg.size), dg.x + dg.w / 2, dg.baseline, rgb(dg.color));

  // الرقم المرجعي (Courier بتباعد الأحرف نفسه)
  const R = L.ref, ref = String(data.ref).replace(/[^A-Z0-9-]/g, '');
  const tc = R.letterSpacingEm * R.size, refW = ref.length * (0.6 * R.size + tc);
  doc.courier();
  ops.push(`BT 0.078 0.322 0.361 rg /FC ${num(R.size)} Tf ${num(tc)} Tc 1 0 0 1 ${num((R.x + R.w / 2) * MM - refW / 2)} ${y(R.baseline)} Tm (${ref}) Tj ET`);

  // التوقيع المعتمد (object-fit: contain داخل موضعه)
  if (signature) {
    const S = L.signature;
    const img = downscale(await decodePNG(signature), 420, 240);
    const a = img.width / img.height;
    let dw = S.w, dh2 = S.w / a;
    if (dh2 > S.h) { dh2 = S.h; dw = S.h * a; }
    const im = await doc.rgba(img);
    ops.push(`q ${num(dw * MM)} 0 0 ${num(dh2 * MM)} ${x(S.x + (S.w - dw) / 2)} ${y(S.y + (S.h + dh2) / 2)} cm /${im} Do Q`);
  }

  // وسم العينات (لا يظهر في الشهادات الفعلية)
  if (sampleLabel) text(fonts.bold, sampleLabel, pt2mm(9), 70, 16, '0.604 0.231 0.133 rg');

  doc.page(W, Hpt, ops.join('\n'));
  return doc.save({
    title: 'شهادة إتمام — مبادرة القيادة الذكية',
    subject: 'الرقم المرجعي ' + ref,
    author: 'مدرسة وج للطفولة المبكرة والروضة الملحقة والابتدائية 47',
    date: new Date(data.issuedAt || Date.now())
  });
}
