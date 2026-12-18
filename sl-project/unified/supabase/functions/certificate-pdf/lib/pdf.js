// =====================================================================
// كاتب PDF مصغّر (بلا اعتماديات)
// - خطوط TrueType مضمّنة كاملة (Type0 / CIDFontType2 / Identity-H) مع
//   جدول ToUnicode، فيبقى النص العربي قابلًا للنسخ والبحث.
// - صور JPEG كما هي (DCTDecode)، وصور RGBA مضغوطة مع قناع شفافية (SMask).
// - خط Courier-Bold القياسي للأرقام المرجعية اللاتينية.
// =====================================================================
import { deflate } from './png.js';

const enc = new TextEncoder();
const hex4 = n => n.toString(16).padStart(4, '0').toUpperCase();
const utf16hex = s => { let o = ''; for (let i = 0; i < s.length; i++) o += hex4(s.charCodeAt(i)); return o; };
const pdfStr = s => '(' + String(s).replace(/[\\()]/g, m => '\\' + m) + ')';
const pdfText = s => '<FEFF' + utf16hex(String(s)) + '>';   // نص معلومات المستند بترميز UTF-16BE
export const num = v => (Math.round(v * 1000) / 1000).toString();

export class PDF {
  constructor() { this.objs = []; this.pages = []; this.fonts = []; this.images = []; }
  ref(i) { return i + ' 0 R'; }
  alloc() { this.objs.push(null); return this.objs.length; }
  set(i, body) { this.objs[i - 1] = body; return i; }
  add(body) { const i = this.alloc(); return this.set(i, body); }
  stream(dict, data) {
    const bytes = typeof data === 'string' ? enc.encode(data) : data;
    return { dict: dict + ' /Length ' + bytes.length, bytes };
  }

  // خط TrueType: يُسجَّل ويُستعمل، ثم يُكتب عند الحفظ بعرض المحارف المستعملة فقط
  font(ttf) {
    let f = this.fonts.find(x => x.ttf === ttf);
    if (!f) { f = { ttf, name: 'F' + (this.fonts.length + 1), used: new Map() }; this.fonts.push(f); }
    return f;
  }
  // سلسلة محارف بالترتيب المرئي ← أمر Tj سداسي، مع تسجيل النص لجدول ToUnicode
  glyphRun(f, glyphs) {
    for (const g of glyphs) if (!f.used.has(g.gid)) f.used.set(g.gid, g.text);
    return '<' + glyphs.map(g => hex4(g.gid)).join('') + '> Tj';
  }
  courier() {
    if (!this.courierRef) this.courierRef = this.add('<< /Type /Font /Subtype /Type1 /BaseFont /Courier-Bold /Encoding /WinAnsiEncoding >>');
    return 'FC';
  }

  jpeg(bytes, w, h) {
    const name = 'Im' + (this.images.length + 1);
    const i = this.add(this.stream(`<< /Type /XObject /Subtype /Image /Width ${w} /Height ${h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Interpolate true`, bytes));
    this.images.push({ name, ref: i }); return name;
  }
  async rgba(img) {
    const n = img.width * img.height, rgb = new Uint8Array(n * 3), a = new Uint8Array(n);
    for (let i = 0; i < n; i++) { rgb[i * 3] = img.rgba[i * 4]; rgb[i * 3 + 1] = img.rgba[i * 4 + 1]; rgb[i * 3 + 2] = img.rgba[i * 4 + 2]; a[i] = img.rgba[i * 4 + 3]; }
    const sm = this.add(this.stream(`<< /Type /XObject /Subtype /Image /Width ${img.width} /Height ${img.height} /ColorSpace /DeviceGray /BitsPerComponent 8 /Filter /FlateDecode /Interpolate true`, await deflate(a)));
    const name = 'Im' + (this.images.length + 1);
    const i = this.add(this.stream(`<< /Type /XObject /Subtype /Image /Width ${img.width} /Height ${img.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /FlateDecode /Interpolate true /SMask ${this.ref(sm)}`, await deflate(rgb)));
    this.images.push({ name, ref: i }); return name;
  }

  page(wPt, hPt, content) { this.pages.push({ wPt, hPt, content }); }

  async writeFont(f) {
    const t = f.ttf, k = 1000 / t.unitsPerEm, s = v => Math.round(v * k);
    const file = this.add(this.stream(`<< /Filter /FlateDecode /Length1 ${t.bytes.length}`, await deflate(t.bytes)));
    const base = 'SLAAAA+' + t.psName;
    const desc = this.add(`<< /Type /FontDescriptor /FontName /${base} /Flags 4 /FontBBox [${t.bbox.map(s).join(' ')}] /ItalicAngle ${t.italicAngle} /Ascent ${s(t.ascent)} /Descent ${s(t.descent)} /CapHeight ${s(t.capHeight)} /StemV ${t.weight >= 600 ? 120 : 80} /FontFile2 ${this.ref(file)} >>`);
    const gids = [...f.used.keys()].sort((a, b) => a - b);
    const W = gids.map(g => `${g} [${s(t.advance(g))}]`).join(' ');
    const cid = this.add(`<< /Type /Font /Subtype /CIDFontType2 /BaseFont /${base} /CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> /FontDescriptor ${this.ref(desc)} /DW 0 /W [${W}] /CIDToGIDMap /Identity >>`);
    const lines = gids.map(g => `<${hex4(g)}> <${utf16hex(f.used.get(g) || '')}>`);
    let cmap = '/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def\n/CMapName /Adobe-Identity-UCS def\n/CMapType 2 def\n1 begincodespacerange\n<0000> <FFFF>\nendcodespacerange\n';
    for (let i = 0; i < lines.length; i += 100) {
      const chunk = lines.slice(i, i + 100);
      cmap += `${chunk.length} beginbfchar\n${chunk.join('\n')}\nendbfchar\n`;
    }
    cmap += 'endcmap\nCMapName currentdict /CMap defineresource pop\nend\nend';
    const tu = this.add(this.stream('<<', cmap));
    return this.add(`<< /Type /Font /Subtype /Type0 /BaseFont /${base} /Encoding /Identity-H /DescendantFonts [${this.ref(cid)}] /ToUnicode ${this.ref(tu)} >>`);
  }

  async save(info = {}) {
    const fontRefs = [];
    for (const f of this.fonts) fontRefs.push(`/${f.name} ${this.ref(await this.writeFont(f))}`);
    if (this.courierRef) fontRefs.push(`/FC ${this.ref(this.courierRef)}`);
    const res = `<< /Font << ${fontRefs.join(' ')} >> /XObject << ${this.images.map(i => `/${i.name} ${this.ref(i.ref)}`).join(' ')} >> /ProcSet [/PDF /Text /ImageC /ImageB] >>`;
    const pagesRef = this.alloc(), kids = [];
    for (const p of this.pages) {
      const c = this.add(this.stream('<< /Filter /FlateDecode', await deflate(enc.encode(p.content))));
      kids.push(this.add(`<< /Type /Page /Parent ${this.ref(pagesRef)} /MediaBox [0 0 ${num(p.wPt)} ${num(p.hPt)}] /Resources ${res} /Contents ${this.ref(c)} >>`));
    }
    this.set(pagesRef, `<< /Type /Pages /Kids [${kids.map(k => this.ref(k)).join(' ')}] /Count ${kids.length} >>`);
    const lang = info.lang || 'ar';
    const catalog = this.add(`<< /Type /Catalog /Pages ${this.ref(pagesRef)} /Lang ${pdfStr(lang)} /ViewerPreferences << /Direction /R2L /DisplayDocTitle true >> >>`);
    const d = info.date || new Date();
    const pd = 'D:' + d.toISOString().replace(/[-:T]/g, '').slice(0, 14) + 'Z';
    const infoRef = this.add(`<< /Title ${pdfText(info.title || '')} /Author ${pdfText(info.author || '')} /Subject ${pdfText(info.subject || '')} /Creator ${pdfText(info.creator || 'Smart Leadership')} /Producer ${pdfText('Smart Leadership PDF')} /CreationDate (${pd}) >>`);

    const parts = [enc.encode('%PDF-1.7\n%\xE2\xE3\xCF\xD3\n')];
    let off = parts[0].length;
    const xref = [];
    this.objs.forEach((o, idx) => {
      xref.push(off);
      let chunk;
      if (o && o.bytes) {
        const head = enc.encode(`${idx + 1} 0 obj\n${o.dict} >>\nstream\n`), tail = enc.encode('\nendstream\nendobj\n');
        chunk = [head, o.bytes, tail];
      } else chunk = [enc.encode(`${idx + 1} 0 obj\n${o}\nendobj\n`)];
      for (const c of chunk) { parts.push(c); off += c.length; }
    });
    const xrefStart = off;
    let x = `xref\n0 ${this.objs.length + 1}\n0000000000 65535 f \n`;
    for (const o of xref) x += String(o).padStart(10, '0') + ' 00000 n \n';
    x += `trailer\n<< /Size ${this.objs.length + 1} /Root ${this.ref(catalog)} /Info ${this.ref(infoRef)} >>\nstartxref\n${xrefStart}\n%%EOF\n`;
    parts.push(enc.encode(x));
    const total = parts.reduce((s, p) => s + p.length, 0), out = new Uint8Array(total);
    let p = 0; for (const c of parts) { out.set(c, p); p += c.length; }
    return out;
  }
}
