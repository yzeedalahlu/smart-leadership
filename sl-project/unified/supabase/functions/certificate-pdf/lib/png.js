// =====================================================================
// ضغط zlib عبر واجهات الويب القياسية (CompressionStream) وقارئ PNG مصغّر
// يدعم: 8 بت، بلا تشابك، الأنواع 0 (رمادي) و2 (RGB) و4 (رمادي+شفافية)
// و6 (RGBA). يكفي لملف التوقيع الذي تُعدّه أداة prepare-signature.
// =====================================================================

async function pipe(bytes, stream) {
  const s = new Blob([bytes]).stream().pipeThrough(stream);
  return new Uint8Array(await new Response(s).arrayBuffer());
}
export const deflate = bytes => pipe(bytes, new CompressionStream('deflate'));   // صيغة zlib كما تتوقع FlateDecode
export const inflate = bytes => pipe(bytes, new DecompressionStream('deflate'));

export async function decodePNG(bytes) {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const SIG = [137, 80, 78, 71, 13, 10, 26, 10];
  if (u8.length < 33 || SIG.some((b, i) => u8[i] !== b)) throw new Error('png: not a PNG file');
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  let p = 8, w = 0, h = 0, depth = 0, type = 0, interlace = 0;
  const idat = [];
  while (p + 8 <= u8.length) {
    const len = dv.getUint32(p), t = String.fromCharCode(u8[p + 4], u8[p + 5], u8[p + 6], u8[p + 7]);
    const d = u8.subarray(p + 8, p + 8 + len);
    if (t === 'IHDR') { w = dv.getUint32(p + 8); h = dv.getUint32(p + 12); depth = d[8]; type = d[9]; interlace = d[12]; }
    else if (t === 'IDAT') idat.push(d);
    else if (t === 'IEND') break;
    p += 12 + len;
  }
  if (depth !== 8 || interlace !== 0 || ![0, 2, 4, 6].includes(type)) throw new Error('png: unsupported format (need 8-bit, non-interlaced)');
  if (!w || !h || w > 4000 || h > 4000) throw new Error('png: unsupported size');
  const ch = { 0: 1, 2: 3, 4: 2, 6: 4 }[type], stride = w * ch;
  const total = idat.reduce((s, a) => s + a.length, 0), all = new Uint8Array(total);
  let o = 0; for (const a of idat) { all.set(a, o); o += a.length; }
  const raw = await inflate(all);
  if (raw.length < (stride + 1) * h) throw new Error('png: truncated data');
  const px = new Uint8Array(stride * h);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)], src = y * (stride + 1) + 1, dst = y * stride;
    for (let x = 0; x < stride; x++) {
      const a = x >= ch ? px[dst + x - ch] : 0, b = y ? px[dst - stride + x] : 0, c = y && x >= ch ? px[dst - stride + x - ch] : 0;
      let v = raw[src + x];
      if (f === 1) v += a; else if (f === 2) v += b; else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) { const pp = a + b - c, pa = Math.abs(pp - a), pb = Math.abs(pp - b), pc = Math.abs(pp - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      px[dst + x] = v & 255;
    }
  }
  const rgba = new Uint8Array(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    const s = i * ch;
    if (ch === 1) { rgba[i * 4] = rgba[i * 4 + 1] = rgba[i * 4 + 2] = px[s]; rgba[i * 4 + 3] = 255; }
    else if (ch === 2) { rgba[i * 4] = rgba[i * 4 + 1] = rgba[i * 4 + 2] = px[s]; rgba[i * 4 + 3] = px[s + 1]; }
    else if (ch === 3) { rgba[i * 4] = px[s]; rgba[i * 4 + 1] = px[s + 1]; rgba[i * 4 + 2] = px[s + 2]; rgba[i * 4 + 3] = 255; }
    else rgba.set(px.subarray(s, s + 4), i * 4);
  }
  return { width: w, height: h, rgba };
}

// تصغير بمتوسط المساحة (للتوقيع: لا يُضمَّن بدقة أعلى من حاجة الطباعة)
export function downscale(img, maxW, maxH) {
  const k = Math.min(1, maxW / img.width, maxH / img.height);
  if (k >= 1) return img;
  const W = Math.max(1, Math.round(img.width * k)), H = Math.max(1, Math.round(img.height * k));
  const out = new Uint8Array(W * H * 4), sx = img.width / W, sy = img.height / H;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const x0 = Math.floor(x * sx), x1 = Math.max(x0 + 1, Math.floor((x + 1) * sx)), y0 = Math.floor(y * sy), y1 = Math.max(y0 + 1, Math.floor((y + 1) * sy));
    let r = 0, g = 0, b = 0, a = 0, n = 0;
    for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) {
      const i = (yy * img.width + xx) * 4, al = img.rgba[i + 3];
      r += img.rgba[i] * al; g += img.rgba[i + 1] * al; b += img.rgba[i + 2] * al; a += al; n++;
    }
    const o = (y * W + x) * 4;
    if (a) { out[o] = Math.round(r / a); out[o + 1] = Math.round(g / a); out[o + 2] = Math.round(b / a); }
    out[o + 3] = Math.round(a / n);
  }
  return { width: W, height: H, rgba: out };
}
