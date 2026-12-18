/* =====================================================================
   لوحة القيادة المدرسية · كاتب ملفات Excel (XLSX) حقيقية في المتصفح
   بلا مكتبات: ملف OOXML مضغوط (ZIP بطريقة التخزين مع CRC-32).
   - ورقة من اليمين إلى اليسار، ورأس منسّق ومجمَّد، وتصفية تلقائية، وعرض أعمدة.
   - الأرقام أرقام حقيقية، والتواريخ تواريخ حقيقية بصيغة yyyy-mm-dd.
   - النصوص نصوص مضمّنة (inlineStr) لا تُفسَّر صيغًا أبدًا، وما يبدأ منها
     بـ = + - @ أو مسافة جدولة يُعلَّم «نصًّا صريحًا» (quotePrefix) احتياطًا
     من حقن الصيغ عند النسخ أو الحفظ بصيغ أخرى.
   ===================================================================== */
(function (SL) {
 'use strict';
 const A = SL.admin = SL.admin || {};
 const enc = new TextEncoder();
 const X = s => String(s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
 const colName = i => { let s = ''; i++; while (i) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = (i - m - 1) / 26; } return s; };
 const RISKY = /^[=+\-@\t\r]/;

 // CRC-32 و ZIP (تخزين دون ضغط)
 const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
 const crc32 = b => { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
 function zip(files) {
  const parts = [], central = []; let off = 0;
  const d = new Date(), dt = ((d.getFullYear() - 1980) << 25) | ((d.getMonth() + 1) << 21) | (d.getDate() << 16) | (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
  for (const [name, data] of files) {
   const nb = enc.encode(name), crc = crc32(data);
   const h = new DataView(new ArrayBuffer(30));
   h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true);
   h.setUint32(10, dt, true); h.setUint32(14, crc, true); h.setUint32(18, data.length, true); h.setUint32(22, data.length, true);
   h.setUint16(26, nb.length, true); h.setUint16(28, 0, true);
   parts.push(new Uint8Array(h.buffer), nb, data);
   const c = new DataView(new ArrayBuffer(46));
   c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, 0, true);
   c.setUint32(12, dt, true); c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true);
   c.setUint16(28, nb.length, true); c.setUint32(42, off, true);
   central.push(new Uint8Array(c.buffer), nb);
   off += 30 + nb.length + data.length;
  }
  const cs = central.reduce((s, x) => s + x.length, 0);
  const e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, cs, true); e.setUint32(16, off, true);
  return new Blob([...parts, ...central, new Uint8Array(e.buffer)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
 }

 // الأنماط: 0 عادي · 1 رأس · 2 رقم · 3 تاريخ · 4 نص صريح · 5 عنوان · 6 ملاحظة · 7 رقم عشري
 const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<numFmts count="2"><numFmt numFmtId="164" formatCode="yyyy-mm-dd"/><numFmt numFmtId="165" formatCode="0.0"/></numFmts>
<fonts count="4"><font><sz val="11"/><name val="Tajawal"/><family val="2"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Tajawal"/><family val="2"/></font><font><b/><sz val="14"/><color rgb="FF0B3A42"/><name val="Tajawal"/><family val="2"/></font><font><sz val="10"/><color rgb="FF5C7478"/><name val="Tajawal"/><family val="2"/></font></fonts>
<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF14525C"/><bgColor indexed="64"/></patternFill></fill></fills>
<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left style="thin"><color rgb="FFD9EAE7"/></left><right style="thin"><color rgb="FFD9EAE7"/></right><top style="thin"><color rgb="FFD9EAE7"/></top><bottom style="thin"><color rgb="FFD9EAE7"/></bottom><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="8">
<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center" readingOrder="2" wrapText="1"/></xf>
<xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" readingOrder="2" wrapText="1"/></xf>
<xf numFmtId="1" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
<xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1" quotePrefix="1"><alignment horizontal="right" vertical="center" readingOrder="2" wrapText="1"/></xf>
<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="right" vertical="center" readingOrder="2"/></xf>
<xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="right" vertical="center" readingOrder="2"/></xf>
<xf numFmtId="165" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;

 // تاريخ ISO أو yyyy-mm-dd ← رقم تسلسلي في Excel (بتوقيت الرياض)
 const serial = v => { const d = /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : new Date(Date.parse(v) + 3 * 36e5).toISOString().slice(0, 10); return (Date.parse(d + 'T00:00:00Z') - Date.UTC(1899, 11, 30)) / 864e5; };

 /* columns: [{ t: 'عنوان', w: عرض, type: 'text'|'int'|'num'|'date' }]
    rows: مصفوفة قيم بترتيب الأعمدة · title و notes: أسطر فوق الجدول */
 function build({ sheet, title, notes = [], columns, rows }) {
  const head = 1 + (title ? 1 : 0) + notes.length + (title || notes.length ? 1 : 0);   // رقم صف الرأس
  const out = [];
  let r = 0;
  const cellStr = (ref, v, s) => `<c r="${ref}" t="inlineStr" s="${s}"><is><t xml:space="preserve">${X(v)}</t></is></c>`;
  if (title) { r++; out.push(`<row r="${r}" ht="26" customHeight="1">${cellStr('A' + r, title, 5)}</row>`); }
  notes.forEach(n => { r++; out.push(`<row r="${r}">${cellStr('A' + r, n, 6)}</row>`); });
  if (title || notes.length) { r++; out.push(`<row r="${r}"/>`); }
  r++;
  out.push(`<row r="${r}" ht="30" customHeight="1">${columns.map((c, k) => cellStr(colName(k) + r, c.t, 1)).join('')}</row>`);
  rows.forEach(row => {
   r++;
   out.push(`<row r="${r}">${columns.map((c, k) => {
    const v = row[k], ref = colName(k) + r;
    if (v === null || v === undefined || v === '') return `<c r="${ref}" s="0"/>`;
    if (c.type === 'int' || c.type === 'num') { const n = Number(v); return Number.isFinite(n) ? `<c r="${ref}" s="${c.type === 'num' ? 7 : 2}"><v>${n}</v></c>` : cellStr(ref, v, 0); }
    if (c.type === 'date') return `<c r="${ref}" s="3"><v>${serial(v)}</v></c>`;
    const s = String(v);
    return cellStr(ref, s, RISKY.test(s) ? 4 : 0);
   }).join('')}</row>`);
  });
  const last = colName(columns.length - 1);
  const ref = `A${head}:${last}${Math.max(head, r)}`;
  const xml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>
<dimension ref="A1:${last}${Math.max(1, r)}"/>
<sheetViews><sheetView rightToLeft="1" workbookViewId="0"><pane ySplit="${head}" topLeftCell="A${head + 1}" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A${head + 1}" sqref="A${head + 1}"/></sheetView></sheetViews>
<sheetFormatPr defaultRowHeight="20"/>
<cols>${columns.map((c, k) => `<col min="${k + 1}" max="${k + 1}" width="${c.w || 14}" customWidth="1"/>`).join('')}</cols>
<sheetData>${out.join('')}</sheetData>
<autoFilter ref="${ref}"/>
<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/>
<pageSetup orientation="landscape" paperSize="9" fitToWidth="1" fitToHeight="0"/>
</worksheet>`;
  const name = X(sheet).slice(0, 31);
  const files = [
   ['[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/><Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/></Types>`],
   ['_rels/.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/></Relationships>`],
   ['docProps/core.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${X(title || sheet)}</dc:title><dc:creator>مبادرة القيادة الذكية</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${new Date().toISOString().slice(0, 19)}Z</dcterms:created></cp:coreProperties>`],
   ['docProps/app.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>Smart Leadership</Application></Properties>`],
   ['xl/workbook.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView/></bookViews><sheets><sheet name="${name}" sheetId="1" r:id="rId1"/></sheets><definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">'${name.replace(/'/g, "''")}'!$A$${head}:$${last}$${Math.max(head, r)}</definedName></definedNames></workbook>`],
   ['xl/_rels/workbook.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`],
   ['xl/styles.xml', STYLES],
   ['xl/worksheets/sheet1.xml', xml]
  ].map(([n, s]) => [n, enc.encode(s)]);
  return zip(files);
 }
 A.xlsx = { build, crc32 };
})(window.SL = window.SL || {});
