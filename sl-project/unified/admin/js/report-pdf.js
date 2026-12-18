/* =====================================================================
   لوحة القيادة المدرسية · محرك تقارير PDF في المتصفح (وحدة ES)
   يولّد ملف PDF حقيقيًا (A4 عمودي) بنص عربي متجهي قابل للنسخ والبحث، بالخطوط
   المعتمدة (El Messiri وTajawal) والمكتبة نفسها التي تولّد الشهادات في الخادم
   (js/pdf: تشكيل عربي، وتضمين الخطوط، وكاتب PDF). لا خدمات خارجية، ولا يُحفظ
   الملف في أي مكان: يُنشأ عند الطلب ويُنزَّل مباشرة.
   التخطيط: كتل تتدفق من أعلى الصفحة إلى أسفلها مع ترقيم تلقائي للصفحات،
   والجداول تنقسم بين الصفحات مع تكرار رأس الجدول، ولا صفحات فارغة.
   ===================================================================== */
import { parseTTF } from '../../js/pdf/ttf.js';
import { shape } from '../../js/pdf/arabic.js';
import { PDF, num } from '../../js/pdf/pdf.js';

const MM = 72 / 25.4;
const PAGE = { w: 210, h: 297 }, M = { top: 20, bottom: 20, side: 16 };
const C = {
 petrol: '#14525C', petrolD: '#0B3A42', teal: '#2A9D95', tealD: '#17716B', gold: '#C9A45C', goldD: '#8A6A2A', goldL: '#FBF4E3',
 ink: '#0F3C44', ink2: '#44656B', ink3: '#5C7478', line: '#D9EAE7', bg: '#F5FAF9', mint: '#E4F4F1', white: '#FFFFFF', err: '#A23B22', ok: '#17714B'
};
const rgb = hex => [1, 3, 5].map(i => num(parseInt(hex.slice(i, i + 2), 16) / 255)).join(' ');

let FONTS = null;
async function fonts(base) {
 if (FONTS) return FONTS;
 const get = async p => { const r = await fetch(base + p, { cache: 'force-cache' }); if (!r.ok) throw new Error('font ' + p); return parseTTF(new Uint8Array(await r.arrayBuffer())); };
 const [head, bold, medium, regular] = await Promise.all(['ElMessiri-Bold.ttf', 'Tajawal-Bold.ttf', 'Tajawal-Medium.ttf', 'Tajawal-Regular.ttf'].map(get));
 FONTS = { head, bold, medium, regular };
 return FONTS;
}

export class Report {
 constructor(F, opt) {
  this.F = F; this.opt = opt; this.doc = new PDF(); this.pages = []; this.y = 0; this.cur = null;
  this.contentW = PAGE.w - 2 * M.side; this.right = PAGE.w - M.side; this.left = M.side;
 }
 // ---------- أدوات الرسم ----------
 width(font, text, pt) { return shape(font, text).width / font.unitsPerEm * pt / MM; }
 text(font, str, pt, x, yBase, color = C.ink, align = 'right') {
  str = String(str == null ? '' : str); if (!str) return 0;
  const f = this.doc.font(font), sh = shape(font, str), w = sh.width / font.unitsPerEm * pt / MM;
  const x0 = align === 'right' ? x - w : align === 'center' ? x - w / 2 : x;
  this.cur.ops.push(`BT ${rgb(color)} rg /${f.name} ${num(pt)} Tf 1 0 0 1 ${num(x0 * MM)} ${num((PAGE.h - yBase) * MM)} Tm ${this.doc.glyphRun(f, sh.glyphs)} ET`);
  return w;
 }
 rect(x, y, w, h, fill, stroke, lw = .25) {
  const r = `${num(x * MM)} ${num((PAGE.h - y - h) * MM)} ${num(w * MM)} ${num(h * MM)} re`;
  if (fill && stroke) this.cur.ops.push(`q ${rgb(fill)} rg ${rgb(stroke)} RG ${num(lw * MM)} w ${r} B Q`);
  else if (fill) this.cur.ops.push(`q ${rgb(fill)} rg ${r} f Q`);
  else this.cur.ops.push(`q ${rgb(stroke)} RG ${num(lw * MM)} w ${r} S Q`);
 }
 line(x1, y1, x2, y2, color = C.line, lw = .3) { this.cur.ops.push(`q ${rgb(color)} RG ${num(lw * MM)} w ${num(x1 * MM)} ${num((PAGE.h - y1) * MM)} m ${num(x2 * MM)} ${num((PAGE.h - y2) * MM)} l S Q`); }
 // تقسيم نص عربي على أسطر بعرض محدد (بالكلمات؛ والكلمة الأطول من السطر تبقى وحدها)
 wrap(font, text, pt, maxW) {
  const words = String(text).split(/\s+/).filter(Boolean), lines = [];
  let cur = '';
  for (const w of words) {
   const t = cur ? cur + ' ' + w : w;
   if (!cur || this.width(font, t, pt) <= maxW) cur = t; else { lines.push(cur); cur = w; }
  }
  if (cur) lines.push(cur);
  return lines.length ? lines : [''];
 }
 // ---------- الصفحات ----------
 newPage(kind = 'body') { this.cur = { ops: [], kind }; this.pages.push(this.cur); this.y = kind === 'cover' ? 0 : M.top + 6; }
 room(h) { if (!this.cur || this.y + h > PAGE.h - M.bottom - 4) { this.newPage(); return true; } return false; }
 gap(h) { if (this.cur && this.y > M.top + 6) this.y += h; }

 // ---------- الكتل ----------
 heading(t, lvl = 1, keep = 45) {
  const pt = lvl === 1 ? 15 : 12, lh = pt * .55;
  this.gap(lvl === 1 ? 3 : 2);
  this.room(lh + keep);                      // لا عنوان يتيم في أسفل الصفحة: يبقى معه جزء من محتواه
  this.y += lh;
  this.text(this.F.head, t, pt, this.right, this.y, lvl === 1 ? C.petrolD : C.petrol);
  if (lvl === 1) { const w = this.width(this.F.head, t, pt); this.rect(this.right - Math.min(w, 22), this.y + 2.2, Math.min(w, 22), .7, C.gold); this.y += 6; }
  else this.y += 4;
 }
 para(t, o = {}) {
  const font = o.font || this.F.regular, pt = o.size || 10.5, lh = pt * .3528 * (o.lh || 1.75), w = (o.width || this.contentW) - (o.indent || 0);
  const lines = this.wrap(font, t, pt, w);
  lines.forEach(ln => { this.room(lh); this.y += lh; this.text(font, ln, pt, this.right - (o.indent || 0), this.y - lh * .28, o.color || C.ink); });
  this.y += o.after == null ? 2 : o.after;
 }
 bullets(items, o = {}) {
  items.forEach((t, i) => {
   const pt = o.size || 10.5, lh = pt * .3528 * 1.75, marker = o.numbered ? `${i + 1}.` : '•';
   const lines = this.wrap(o.font || this.F.regular, t, pt, this.contentW - 7);
   this.room(lh * Math.min(lines.length, 2));
   lines.forEach((ln, k) => {
    this.room(lh); this.y += lh;
    if (!k) this.text(this.F.bold, marker, pt, this.right, this.y - lh * .28, C.goldD);
    this.text(o.font || this.F.regular, ln, pt, this.right - 6, this.y - lh * .28, C.ink);
   });
   this.y += 1;
  });
  this.y += 1.5;
 }
 // بطاقات أرقام (حتى 4 في الصف)
 kpis(list) {
  const n = Math.min(4, list.length), g = 3, w = (this.contentW - g * (n - 1)) / n, h = 19;
  for (let i = 0; i < list.length; i += n) {
   this.room(h + 3);
   list.slice(i, i + n).forEach((k, j) => {
    const x = this.right - (j + 1) * w - j * g;
    this.rect(x, this.y, w, h, C.bg, C.line);
    this.rect(x + w - 1.2, this.y, 1.2, h, k.accent || C.teal);
    this.text(this.F.bold, k.v, 17, x + w / 2, this.y + 9.5, C.petrolD, 'center');
    this.text(this.F.medium, k.t, 8.5, x + w / 2, this.y + 15.5, C.ink2, 'center');
   });
   this.y += h + 3;
  }
  this.y += 1;
 }
 // جدول: الأعمدة من اليمين إلى اليسار، والعرض نسب من عرض المحتوى
 table(head, rows, o = {}) {
  const pt = o.size || 9, lh = pt * .3528 * 1.45, pad = 1.8;
  const ws = (o.widths || head.map(() => 1)), sum = ws.reduce((s, x) => s + x, 0);
  const W = ws.map(x => x / sum * this.contentW);
  const cellLines = (row, font) => row.map((c, k) => this.wrap(font, String(c == null ? '' : c), pt, W[k] - 2 * pad));
  const drawRow = (lines, font, fill, color) => {
   const h = Math.max(...lines.map(l => l.length)) * lh + 2 * pad;
   let x = this.right;
   if (fill) this.rect(this.left, this.y, this.contentW, h, fill);
   lines.forEach((ls, k) => {
    x -= W[k];
    const al = (o.align && o.align[k]) || 'right';
    ls.forEach((ln, i) => {
     const yy = this.y + pad + (i + 1) * lh - lh * .3;
     this.text(font, ln, pt, al === 'right' ? x + W[k] - pad : al === 'left' ? x + pad : x + W[k] / 2, yy, color, al);
    });
   });
   this.line(this.left, this.y + h, this.right, this.y + h, C.line, .25);
   this.y += h;
  };
  const headLines = cellLines(head, this.F.bold), hh = Math.max(...headLines.map(l => l.length)) * lh + 2 * pad;
  const header = () => drawRow(headLines, this.F.bold, C.petrol, C.white);
  const first = rows.length ? cellLines(rows[0], this.F.regular) : [[o.empty || 'لا توجد بيانات.']];
  this.room(hh + Math.max(...first.map(l => l.length)) * lh + 2 * pad + 1);
  header();
  if (!rows.length) { this.para(o.empty || 'لا توجد بيانات في المسار والفترة المحددين.', { size: 9.5, color: C.ink2 }); return; }
  rows.forEach((r, i) => {
   const ls = cellLines(r, this.F.regular), h = Math.max(...ls.map(l => l.length)) * lh + 2 * pad;
   if (this.room(h)) header();
   drawRow(ls, this.F.regular, i % 2 ? C.bg : null, C.ink);
  });
  this.y += 3;
 }
 // مقارنة القياسين: أعمدة أفقية مزدوجة (قبلي ذهبي، بعدي فيروزي) لكل بند
 bars(items, o = {}) {
  const labW = o.labelW || 46, barW = this.contentW - labW - 14, rowH = 11;
  this.room(10 + Math.min(items.length, 3) * rowH);
  // مفتاح الألوان
  const ky = this.y + 3.5;
  this.rect(this.right - 3, ky - 2.6, 3, 3, C.gold); this.text(this.F.medium, 'القياس القبلي', 8.5, this.right - 4.5, ky, C.ink2);
  this.rect(this.right - 33, ky - 2.6, 3, 3, C.teal); this.text(this.F.medium, 'القياس البعدي', 8.5, this.right - 34.5, ky, C.ink2);
  this.y += 7;
  items.forEach(it => {
   this.room(rowH);
   const y0 = this.y, x0 = this.left + 12;
   this.text(this.F.bold, it.label, 9, this.right, y0 + 4.2, C.ink);
   if (it.sub) this.text(this.F.regular, it.sub, 7.5, this.right, y0 + 8.4, C.ink3);
   const bx = x0, bw = barW;
   [[it.pre, C.gold, 1], [it.post, C.teal, 5.6]].forEach(([v, col, dy]) => {
    this.rect(bx, y0 + dy, bw, 3.6, C.bg);
    if (v != null) {
     const w = Math.max(.4, bw * Math.min(100, v) / 100);
     // الأعمدة تبدأ من اليمين (اتجاه القراءة)
     this.rect(bx + bw - w, y0 + dy, w, 3.6, col);
    }
    this.text(this.F.bold, v == null ? '—' : v + '%', 8, x0 - 1.2, y0 + dy + 3, C.ink, 'right');
   });
   this.y += rowH;
  });
  this.y += 2;
 }
 // أعمدة أعداد (مثل التوزيع حسب المسارات): الإجمالي والمكتمل
 counts(items) {
  const max = Math.max(1, ...items.map(i => i.total)), labW = 46, barW = this.contentW - labW - 12, rowH = 8.5;
  this.room(8 + rowH * Math.min(items.length, 3));
  const ky = this.y + 3.5;
  this.rect(this.right - 3, ky - 2.6, 3, 3, C.mint); this.text(this.F.medium, 'كل المشاركات', 8.5, this.right - 4.5, ky, C.ink2);
  this.rect(this.right - 30, ky - 2.6, 3, 3, C.petrol); this.text(this.F.medium, 'المكتملة', 8.5, this.right - 31.5, ky, C.ink2);
  this.y += 7;
  items.forEach(it => {
   this.room(rowH);
   const y0 = this.y, x0 = this.left + 10;
   this.text(this.F.bold, it.label, 9, this.right, y0 + 4.6, C.ink);
   const wt = barW * it.total / max, wc = barW * it.completed / max;
   this.rect(x0 + barW - wt, y0 + 1, Math.max(wt, .3), 5, C.mint);
   this.rect(x0 + barW - wc, y0 + 1, Math.max(wc, it.completed ? .3 : 0), 5, C.petrol);
   this.text(this.F.bold, `${it.completed}/${it.total}`, 8, x0 - 1, y0 + 4.8, C.ink, 'right');
   this.y += rowH;
  });
  this.y += 2;
 }
 note(t) {
  const pt = 9, lh = pt * .3528 * 1.7, lines = this.wrap(this.F.regular, t, pt, this.contentW - 8), h = lines.length * lh + 4;
  this.room(h + 2);
  this.rect(this.left, this.y, this.contentW, h, C.goldL);
  this.rect(this.right - 1, this.y, 1, h, C.gold);
  lines.forEach((ln, i) => this.text(this.F.regular, ln, pt, this.right - 4, this.y + 2 + (i + 1) * lh - lh * .3, C.ink2));
  this.y += h + 3;
 }

 // ---------- الغلاف ----------
 async cover(o) {
  this.newPage('cover');
  const cx = PAGE.w / 2;
  this.rect(0, 0, PAGE.w, PAGE.h, '#FFFDF8');
  this.rect(8, 8, PAGE.w - 16, PAGE.h - 16, null, C.gold, .45);
  this.rect(10, 10, PAGE.w - 20, PAGE.h - 20, null, C.line, .25);
  if (o.logo) {
   const im = await this.doc.rgba(o.logo), lw = 34, lh = lw * o.logo.height / o.logo.width;
   this.cur.ops.push(`q ${num(lw * MM)} 0 0 ${num(lh * MM)} ${num((cx - lw / 2) * MM)} ${num((PAGE.h - 30 - lh) * MM)} cm /${im} Do Q`);
  }
  this.text(this.F.bold, o.school, 11.5, cx, 72, C.petrolD, 'center');
  this.line(cx - 25, 80, cx + 25, 80, C.gold, .5);
  this.text(this.F.head, 'مبادرة القيادة الذكية', 15, cx, 100, C.goldD, 'center');
  const tl = this.wrap(this.F.head, o.title, 26, 160);
  tl.forEach((ln, i) => this.text(this.F.head, ln, 26, cx, 122 + i * 13, C.petrolD, 'center'));
  let y = 122 + tl.length * 13 + 4;
  if (o.subtitle) this.wrap(this.F.regular, o.subtitle, 11, 150).forEach(ln => { this.text(this.F.regular, ln, 11, cx, y, C.ink2, 'center'); y += 6; });
  // بيانات التقرير
  const rows = o.meta, bw = 130, bx = cx - bw / 2;
  let by = 196;
  this.rect(bx, by - 6, bw, rows.length * 11 + 6, C.bg, C.line);
  rows.forEach(([k, v]) => {
   by += 4;
   this.text(this.F.medium, k, 9, bx + bw - 6, by, C.ink3);
   this.wrap(this.F.bold, v, 10.5, bw - 50).slice(0, 2).forEach((ln, i) => this.text(this.F.bold, ln, 10.5, bx + bw - 48, by + i * 4.6, C.petrolD));
   by += 7;
  });
  this.text(this.F.bold, o.credit, 11, cx, 268, C.petrol, 'center');
  if (o.watermark) this.text(this.F.bold, o.watermark, 10, cx, 20, C.err, 'center');
 }

 async save() {
  const N = this.pages.length;
  this.pages.forEach((p, i) => {
   this.cur = p;
   if (p.kind !== 'cover') {
    // ترويسة وتذييل كل صفحة
    this.text(this.F.bold, this.opt.title, 8.5, this.right, M.top - 6, C.petrol);
    this.text(this.F.regular, this.opt.dateLine, 8, this.left, M.top - 6, C.ink3, 'left');
    this.line(this.left, M.top - 3.5, this.right, M.top - 3.5, C.gold, .35);
    this.line(this.left, PAGE.h - M.bottom + 4, this.right, PAGE.h - M.bottom + 4, C.line, .3);
    this.text(this.F.regular, 'مبادرة القيادة الذكية · إعداد المبادرة وتنفيذها: أ. هيفاء خالد الثبيتي', 8, this.right, PAGE.h - M.bottom + 9, C.ink2);
    this.text(this.F.medium, `صفحة ${i + 1} من ${N}`, 8, this.left, PAGE.h - M.bottom + 9, C.ink2, 'left');
    if (this.opt.watermark) this.text(this.F.bold, this.opt.watermark, 8.5, PAGE.w / 2, M.top - 11, C.err, 'center');
   }
  });
  this.pages.filter(p => p.ops.length).forEach(p => this.doc.page(PAGE.w * MM, PAGE.h * MM, p.ops.join('\n')));
  return this.doc.save({ title: this.opt.title, author: 'أ. هيفاء خالد الثبيتي', subject: 'مبادرة القيادة الذكية' });
 }
}

export async function create(opt) {
 const F = await fonts(opt.fontBase);
 return new Report(F, opt);
}
