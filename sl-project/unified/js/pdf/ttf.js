// =====================================================================
// قارئ خطوط TrueType مصغّر (بلا اعتماديات): الجداول اللازمة لتضمين الخط في PDF
// وتشكيل النص العربي: head و hhea و maxp و hmtx و cmap (4 و12) و OS/2 و post
// و name، و GSUB (الاستبدال المفرد 1، والربط 4، والامتداد 7).
// يعمل في Deno (دالة الخادم) وفي Node 22 (الاختبار المحلي).
// =====================================================================

export function parseTTF(bytes) {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  const U16 = o => dv.getUint16(o), I16 = o => dv.getInt16(o), U32 = o => dv.getUint32(o);
  const tag = o => String.fromCharCode(u8[o], u8[o + 1], u8[o + 2], u8[o + 3]);
  const n = U16(4), tables = {};
  for (let i = 0; i < n; i++) {
    const r = 12 + i * 16;
    tables[tag(r)] = { off: U32(r + 8), len: U32(r + 12) };
  }
  const need = t => { if (!tables[t]) throw new Error('font: missing table ' + t); return tables[t].off; };

  const head = need('head');
  const unitsPerEm = U16(head + 18);
  const bbox = [I16(head + 36), I16(head + 38), I16(head + 40), I16(head + 42)];
  const hhea = need('hhea');
  const ascent = I16(hhea + 4), descent = I16(hhea + 6), numHMetrics = U16(hhea + 34);
  const numGlyphs = U16(need('maxp') + 4);

  const hmtx = need('hmtx'), adv = new Uint16Array(numGlyphs);
  let last = 0;
  for (let g = 0; g < numGlyphs; g++) {
    if (g < numHMetrics) last = U16(hmtx + g * 4);
    adv[g] = last;
  }

  // cmap: نفضّل الصيغة 12 ثم 4 (يونيكود)
  const cmapOff = need('cmap'), cmap = new Map();
  const subs = [];
  for (let i = 0, k = U16(cmapOff + 2); i < k; i++) {
    const p = U16(cmapOff + 4 + i * 8), e = U16(cmapOff + 6 + i * 8), o = cmapOff + U32(cmapOff + 8 + i * 8);
    if ((p === 3 && (e === 1 || e === 10)) || p === 0) subs.push({ fmt: U16(o), o });
  }
  subs.sort((a, b) => (b.fmt === 12) - (a.fmt === 12));
  const sub = subs[0];
  if (!sub) throw new Error('font: no unicode cmap');
  if (sub.fmt === 12) {
    const groups = U32(sub.o + 12);
    for (let i = 0; i < groups; i++) {
      const r = sub.o + 16 + i * 12, s = U32(r), e = U32(r + 4), g0 = U32(r + 8);
      for (let c = s; c <= e; c++) cmap.set(c, g0 + c - s);
    }
  } else if (sub.fmt === 4) {
    const segX2 = U16(sub.o + 6), ends = sub.o + 14, starts = ends + segX2 + 2, deltas = starts + segX2, ranges = deltas + segX2;
    for (let i = 0; i < segX2 / 2; i++) {
      const e = U16(ends + i * 2), s = U16(starts + i * 2), d = I16(deltas + i * 2), ro = U16(ranges + i * 2);
      for (let c = s; c <= e && c !== 0xFFFF; c++) {
        let g;
        if (ro === 0) g = (c + d) & 0xFFFF;
        else {
          const gi = U16(ranges + i * 2 + ro + (c - s) * 2);
          g = gi === 0 ? 0 : (gi + d) & 0xFFFF;
        }
        if (g) cmap.set(c, g);
      }
    }
  } else throw new Error('font: unsupported cmap format ' + sub.fmt);

  let capHeight = Math.round(ascent * 0.7), weight = 400, flags = 4;
  if (tables['OS/2']) {
    const o = tables['OS/2'].off, ver = U16(o);
    weight = U16(o + 4);
    if (ver >= 2) capHeight = I16(o + 88);
  }
  let italicAngle = 0;
  if (tables.post) italicAngle = I16(tables.post.off + 4) + U16(tables.post.off + 6) / 65536;

  // الاسم البرمجي (PostScript) من جدول name
  let psName = 'SLFont';
  if (tables.name) {
    const o = tables.name.off, count = U16(o + 2), so = o + U16(o + 4);
    for (let i = 0; i < count; i++) {
      const r = o + 6 + i * 12;
      if (U16(r + 6) !== 6) continue;
      const pid = U16(r), len = U16(r + 8), off = so + U16(r + 10);
      let s = '';
      if (pid === 3 || pid === 0) for (let j = 0; j < len; j += 2) s += String.fromCharCode(U16(off + j));
      else for (let j = 0; j < len; j++) s += String.fromCharCode(u8[off + j]);
      if (s) { psName = s.replace(/[^A-Za-z0-9-]/g, ''); break; }
    }
  }

  return {
    bytes: u8, unitsPerEm, bbox, ascent, descent, numGlyphs, adv, cmap, capHeight, weight, italicAngle, flags, psName,
    gsub: tables.GSUB ? parseGSUB(dv, tables.GSUB.off) : null,
    glyph: cp => cmap.get(cp) || 0,
    advance: g => adv[g] || 0
  };
}

// ---------------------------------------------------------------------
// GSUB: الميزات لكل نص ولغة، والبحث بأنواعه 1 و4 و7
// ---------------------------------------------------------------------
function parseGSUB(dv, base) {
  const U16 = o => dv.getUint16(o), I16 = o => dv.getInt16(o), U32 = o => dv.getUint32(o);
  const tag = o => String.fromCharCode(dv.getUint8(o), dv.getUint8(o + 1), dv.getUint8(o + 2), dv.getUint8(o + 3));
  const scriptList = base + U16(base + 4), featureList = base + U16(base + 6), lookupList = base + U16(base + 8);

  const features = [];
  for (let i = 0, n = U16(featureList); i < n; i++) {
    const r = featureList + 2 + i * 6, f = featureList + U16(r + 4), idx = [];
    for (let j = 0, k = U16(f + 2); j < k; j++) idx.push(U16(f + 4 + j * 2));
    features.push({ tag: tag(r), lookups: idx });
  }
  const scripts = {};
  for (let i = 0, n = U16(scriptList); i < n; i++) {
    const r = scriptList + 2 + i * 6, s = scriptList + U16(r + 4), dl = U16(s);
    const sys = [];
    if (dl) {
      const ls = s + dl;
      const req = U16(ls + 2);
      if (req !== 0xFFFF) sys.push(req);
      for (let j = 0, k = U16(ls + 4); j < k; j++) sys.push(U16(ls + 6 + j * 2));
    }
    scripts[tag(r)] = sys;
  }

  const coverage = o => {
    const fmt = U16(o), map = new Map();
    if (fmt === 1) for (let i = 0, n = U16(o + 2); i < n; i++) map.set(U16(o + 4 + i * 2), i);
    else for (let i = 0, n = U16(o + 2); i < n; i++) {
      const r = o + 4 + i * 6, s = U16(r), e = U16(r + 2), si = U16(r + 4);
      for (let g = s; g <= e; g++) map.set(g, si + g - s);
    }
    return map;
  };
  const subtable = (type, o) => {
    if (type === 7) return subtable(U16(o + 2), o + U32(o + 4));
    if (type === 1) {
      const fmt = U16(o), cov = coverage(o + U16(o + 2));
      if (fmt === 1) { const d = I16(o + 4); return { type: 1, map: g => cov.has(g) ? (g + d) & 0xFFFF : null }; }
      const subs = []; for (let i = 0, n = U16(o + 4); i < n; i++) subs.push(U16(o + 6 + i * 2));
      return { type: 1, map: g => cov.has(g) ? subs[cov.get(g)] : null };
    }
    if (type === 4) {
      const cov = coverage(o + U16(o + 2)), sets = [];
      for (let i = 0, n = U16(o + 4); i < n; i++) {
        const so = o + U16(o + 6 + i * 2), ligs = [];
        for (let j = 0, k = U16(so); j < k; j++) {
          const lo = so + U16(so + 2 + j * 2), comp = [];
          for (let c = 1, m = U16(lo + 2); c < m; c++) comp.push(U16(lo + 4 + (c - 1) * 2));
          ligs.push({ glyph: U16(lo), comp });
        }
        sets.push(ligs);
      }
      return { type: 4, lig: g => cov.has(g) ? sets[cov.get(g)] : null };
    }
    return { type, unsupported: true };
  };
  const lookups = [];
  for (let i = 0, n = U16(lookupList); i < n; i++) {
    const l = lookupList + U16(lookupList + 2 + i * 2), type = U16(l), flag = U16(l + 2), subs = [];
    for (let j = 0, k = U16(l + 4); j < k; j++) subs.push(subtable(type, l + U16(l + 6 + j * 2)));
    lookups.push({ type: type === 7 && subs[0] ? subs[0].type : type, flag, subs });
  }
  return {
    // فهارس البحث لميزة في نص (arab ثم DFLT)
    lookupsFor(feature, script = 'arab') {
      const sys = scripts[script] || scripts.DFLT || scripts.latn || [];
      const out = [];
      for (const fi of sys) if (features[fi] && features[fi].tag === feature) out.push(...features[fi].lookups);
      return [...new Set(out)].sort((a, b) => a - b).map(i => lookups[i]).filter(Boolean);
    }
  };
}
