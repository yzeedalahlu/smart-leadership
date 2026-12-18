// =====================================================================
// تشكيل النص العربي وترتيبه للعرض (بلا اعتماديات)
// - الوصل: صور الحرف (منفصل/أول/وسط/آخر) حسب أنواع الوصل في يونيكود،
//   مع تخطي الحركات، ثم استبدالها بميزات الخط isol/init/medi/fina،
//   ثم الربط الإلزامي والاختياري rlig/liga (مثل لام ألف).
// - الاتجاه: فقرة من اليمين إلى اليسار، والأرقام والحروف اللاتينية مقاطع
//   من اليسار إلى اليمين (تبسيط لخوارزمية يونيكود يكفي للأسماء والتواريخ).
// النتيجة: محارف بالترتيب المرئي من اليسار إلى اليمين مع العرض ونص كل محرف.
// =====================================================================

// أنواع الوصل: R يصل بما قبله فقط، U لا يصل، T شفاف (الحركات)، وغيرها D
const R_JOIN = new Set([0x0622, 0x0623, 0x0624, 0x0625, 0x0627, 0x0629, 0x062F, 0x0630, 0x0631, 0x0632, 0x0648,
  0x0671, 0x0672, 0x0673, 0x0675, 0x0676, 0x0677, 0x06C0, 0x06C3, 0x06C4, 0x06C5, 0x06C6, 0x06C7, 0x06C8, 0x06C9,
  0x06CA, 0x06CB, 0x06CD, 0x06CF, 0x06D2, 0x06D3, 0x06D5, 0x06EE, 0x06EF]);
for (let c = 0x0688; c <= 0x0699; c++) R_JOIN.add(c);
const U_JOIN = new Set([0x0621, 0x0674, 0x06DD]);
const isTransparent = c => (c >= 0x0610 && c <= 0x061A) || (c >= 0x064B && c <= 0x065F) || c === 0x0670 || (c >= 0x06D6 && c <= 0x06DC) || (c >= 0x06DF && c <= 0x06E4) || c === 0x06E7 || c === 0x06E8 || (c >= 0x06EA && c <= 0x06ED);
const isArabicLetter = c => (c >= 0x0620 && c <= 0x064A) || (c >= 0x066E && c <= 0x06D3) || c === 0x06D5 || (c >= 0x06EE && c <= 0x06FF) || (c >= 0x0750 && c <= 0x077F) || c === 0x0640;
function joinType(c) {
  if (isTransparent(c)) return 'T';
  if (!isArabicLetter(c)) return 'U';
  if (U_JOIN.has(c)) return 'U';
  if (R_JOIN.has(c)) return 'R';
  return 'D';   // يشمل التطويل (C) عمليًا
}

function forms(cps) {
  const t = cps.map(joinType), out = new Array(cps.length).fill(null);
  const prevJ = i => { for (let k = i - 1; k >= 0; k--) if (t[k] !== 'T') return t[k]; return 'U'; };
  const nextJ = i => { for (let k = i + 1; k < t.length; k++) if (t[k] !== 'T') return t[k]; return 'U'; };
  for (let i = 0; i < cps.length; i++) {
    if (t[i] === 'T' || t[i] === 'U') continue;
    const p = prevJ(i) === 'D', nx = t[i] === 'D' && (nextJ(i) === 'D' || nextJ(i) === 'R');
    out[i] = p && nx ? 'medi' : p ? 'fina' : nx ? 'init' : 'isol';
  }
  return out;
}

// الاتجاه: R عربي، L لاتيني، N رقم أو محايد
const MIRROR = { 0x28: 0x29, 0x29: 0x28, 0x5B: 0x5D, 0x5D: 0x5B, 0x7B: 0x7D, 0x7D: 0x7B, 0xAB: 0xBB, 0xBB: 0xAB };
function dirClass(c) {
  if ((c >= 0x0590 && c <= 0x08FF) || (c >= 0xFB1D && c <= 0xFDFF) || (c >= 0xFE70 && c <= 0xFEFF)) {
    if (c >= 0x0660 && c <= 0x0669) return 'EN';
    if (c === 0x060C || c === 0x061B || c === 0x061F || c === 0x066B || c === 0x066C) return 'N';   // الفاصلة والفاصلة المنقوطة وعلامة الاستفهام العربية محايدة
    return 'R';
  }
  if ((c >= 0x30 && c <= 0x39)) return 'EN';
  if ((c >= 0x41 && c <= 0x5A) || (c >= 0x61 && c <= 0x7A) || (c >= 0xC0 && c <= 0x24F)) return 'L';
  return 'N';
}

// تقسيم إلى مقاطع: LTR للحروف اللاتينية والأرقام (ومعها الفواصل الداخلية بينها)، والباقي RTL
function runs(cps) {
  const cls = cps.map(dirClass), n = cps.length, ltr = new Array(n).fill(false);
  for (let i = 0; i < n; i++) if (cls[i] === 'L' || cls[i] === 'EN') ltr[i] = true;
  // الإشارات الملاصقة للأرقام جزء منها (+5، −3.3، 52%)، كما في قاعدتي ES/ET في يونيكود
  const SIGN = new Set([0x2B, 0x2D, 0x2212, 0x25, 0x066A, 0xB1]);
  for (let i = 0; i < n; i++) {
    if (!SIGN.has(cps[i])) continue;
    if ((i + 1 < n && cls[i + 1] === 'EN') || (i > 0 && cls[i - 1] === 'EN' && (cps[i] === 0x25 || cps[i] === 0x066A))) ltr[i] = true;
  }
  // المحايد بين مقطعين يساريين يتبعهما (مثل 2026-12-18 أو Ali Ahmed)
  for (let i = 0; i < n; i++) {
    if (cls[i] !== 'N') continue;
    let a = i - 1; while (a >= 0 && cls[a] === 'N') a--;
    let b = i + 1; while (b < n && cls[b] === 'N') b++;
    if (a >= 0 && b < n && ltr[a] && ltr[b]) ltr[i] = true;
  }
  const out = [];
  for (let i = 0; i < n;) {
    let j = i; while (j < n && ltr[j] === ltr[i]) j++;
    out.push({ ltr: ltr[i], start: i, end: j });
    i = j;
  }
  return out;
}

function applySingle(lookups, g) {
  for (const l of lookups) for (const s of l.subs) {
    if (s.type !== 1) continue;
    const r = s.map(g);
    if (r != null) return r;
  }
  return g;
}

function applyLigatures(lookups, seq) {
  for (const l of lookups) {
    for (let i = 0; i < seq.length; i++) {
      for (const s of l.subs) {
        if (s.type !== 4) continue;
        const set = s.lig(seq[i].gid);
        if (!set) continue;
        const hit = set.find(L => L.comp.length && L.comp.every((c, k) => seq[i + 1 + k] && seq[i + 1 + k].gid === c));
        if (!hit) continue;
        const parts = seq.splice(i, 1 + hit.comp.length, null);
        // نص المحرف المركّب (مثل لام ألف) يُخزَّن بترتيب العرض المرئي من اليمين إلى اليسار، فتعيد برامج القراءة
        // (Chrome/pdfium وAcrobat) ترتيبه عند النسخ والبحث كما تفعل بباقي النص العربي
        seq[i] = { gid: hit.glyph, text: parts.map(p => p.text).reverse().join('') };
        break;
      }
    }
  }
  return seq;
}

// تشكيل نص كامل للعرض: يعيد { glyphs: [{gid, text, adv}], width } بوحدات الخط
export function shape(font, text) {
  // محارف التحكم في الاتجاه (LRI/PDI/LRM…) لا تُرسم؛ الأرقام وإشاراتها تُعزل تلقائيًا أعلاه
  const cps = Array.from(String(text).normalize('NFC')).map(c => c.codePointAt(0)).filter(c => !(c === 0x200E || c === 0x200F || c === 0x061C || (c >= 0x202A && c <= 0x202E) || (c >= 0x2066 && c <= 0x2069)));
  const f = forms(cps);
  const G = font.gsub;
  const look = G ? { isol: G.lookupsFor('isol'), init: G.lookupsFor('init'), medi: G.lookupsFor('medi'), fina: G.lookupsFor('fina'),
    lig: [...G.lookupsFor('ccmp'), ...G.lookupsFor('rlig'), ...G.lookupsFor('liga')] } : null;
  const visual = [];
  for (const r of runs(cps)) {
    let seq = [];
    for (let i = r.start; i < r.end; i++) {
      let cp = cps[i];
      if (!r.ltr && MIRROR[cp]) cp = MIRROR[cp];
      let gid = font.glyph(cp);
      if (look && f[i] && look[f[i]].length) gid = applySingle(look[f[i]], gid);
      seq.push({ gid, text: String.fromCodePoint(cps[i]) });
    }
    if (look && !r.ltr) seq = applyLigatures(look.lig, seq);
    if (!r.ltr) seq.reverse();
    visual.push(seq);
  }
  visual.reverse();                    // فقرة RTL: المقطع الأول منطقيًا في أقصى اليمين
  const glyphs = visual.flat().map(g => Object.assign(g, { adv: font.advance(g.gid) }));
  return { glyphs, width: glyphs.reduce((s, g) => s + g.adv, 0) };
}

// أماكن الفصل الممكنة (المسافات) لتقسيم الاسم الطويل على سطرين متوازنين
export function balancedSplit(font, text) {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length < 2) return [text];
  let best = null;
  for (let i = 1; i < words.length; i++) {
    const a = words.slice(0, i).join(' '), b = words.slice(i).join(' ');
    const w = Math.max(shape(font, a).width, shape(font, b).width);
    if (!best || w < best.w) best = { w, lines: [a, b] };
  }
  return best.lines;
}
