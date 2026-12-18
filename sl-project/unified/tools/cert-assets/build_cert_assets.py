#!/usr/bin/env python3
"""
أداة تطوير (لا تُنشر): توليد أصول الشهادة الرسمية من التصميم المعتمد نفسه.

1) خلفية لكل مسار (A4 أفقي، 300 نقطة/بوصة، JPEG) مأخوذة من صفحة الشهادة
   المعتمدة في المتصفح، مع إخفاء الحقول المتغيرة فقط: الاسم، والتاريخان،
   ونص الرقم المرجعي، وموضع التوقيع، ووسم «نموذج تجريبي».
2) خطوط ثابتة TTF للتضمين في PDF (El Messiri 700 من الخط المتغير، وTajawal).
3) ملف مواضع الحقول وأنماطها بالملّيمتر، مقيسة من المتصفح نفسه، مع بصمات
   SHA-256 لكل أصل (تتحقق منها دالة الخادم قبل الاستخدام).

التشغيل: python3 -m http.server 8765 --directory sl-project  ثم
          python3 unified/tools/cert-assets/build_cert_assets.py
"""
import base64, hashlib, io, json, os, sys
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer
from PIL import Image
from playwright.sync_api import sync_playwright

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.path.join(ROOT, 'assets', 'cert')
FONTS = os.path.join(ROOT, 'assets', 'fonts', 'pdf')
URL = os.environ.get('SL_RENDER_URL', 'http://localhost:8765/unified/tools/cert-assets/render.html')
DPI = 300
TRACKS = ['prin', 'teach', 'admin', 'stud']
PX_MM = 96 / 25.4

def sha(p):
    return hashlib.sha256(open(p, 'rb').read()).hexdigest()

def fonts():
    os.makedirs(FONTS, exist_ok=True)
    f = TTFont(os.path.join(ROOT, 'assets/fonts/ElMessiri-Variable.woff')); f.flavor = None
    g = instancer.instantiateVariableFont(f, {'wght': 700}); g.flavor = None
    g.save(os.path.join(FONTS, 'ElMessiri-Bold.ttf'))
    for w in ['Bold', 'Medium', 'Regular']:
        t = TTFont(os.path.join(ROOT, f'assets/fonts/Tajawal-{w}.woff')); t.flavor = None
        t.save(os.path.join(FONTS, f'Tajawal-{w}.ttf'))
    for n in ['OFL-ElMessiri.txt', 'OFL-Tajawal.txt']:
        open(os.path.join(FONTS, n), 'wb').write(open(os.path.join(ROOT, 'assets/fonts', n), 'rb').read())

def placeholder_sig():
    im = Image.new('RGBA', (300, 165), (0, 0, 0, 0)); b = io.BytesIO(); im.save(b, 'PNG')
    return 'data:image/png;base64,' + base64.b64encode(b.getvalue()).decode()

MEASURE = r"""
async ([track, sig]) => {
  const sheet = renderCert(track, 'نورة عبدالله', '2026-12-18T09:00:00Z', 'SL-2026-WWWW-WWWW', sig, true);
  await document.fonts.ready; SL_CERT.fit(sheet);
  await new Promise(r => setTimeout(r, 50));
  const R = sheet.getBoundingClientRect(), mm = v => +(v / %f).toFixed(3);
  const box = el => { const b = el.getBoundingClientRect(); return { x: mm(b.left - R.left), y: mm(b.top - R.top), w: mm(b.width), h: mm(b.height) }; };
  const base = el => { const s = document.createElement('span'); s.style.cssText = 'display:inline-block;width:0;height:0;vertical-align:baseline';
    el.appendChild(s); const y = s.getBoundingClientRect().top; s.remove(); return mm(y - R.top); };
  const style = el => { const c = getComputedStyle(el); return { size: +(parseFloat(c.fontSize) / %f * 72 / 25.4).toFixed(3), weight: c.fontWeight, family: c.fontFamily.split(',')[0].replace(/"/g, ''), color: c.color }; };
  const q = s => sheet.querySelector(s);
  const name = q('.cm-name'), v = q('.m-date .v'), v2 = q('.m-date .v2'), ref = q('.ref-v'), sigImg = q('.sig-img');
  const out = {
    sheet: { w: mm(R.width), h: mm(R.height) },
    nameBox: box(q('.cm-name-box')), name: Object.assign(style(name), { baseline16: base(name) }),
    dateHijri: Object.assign(box(v), style(v), { baseline: base(v) }),
    dateGreg: Object.assign(box(v2), style(v2), { baseline: base(v2) }),
    ref: Object.assign(box(ref), style(ref), { baseline: base(ref), letterSpacingEm: parseFloat(getComputedStyle(ref).letterSpacing) / parseFloat(getComputedStyle(ref).fontSize) }),
    signature: box(sigImg),
    refNote: q('.m-ref .v2').textContent
  };
  // ملاءمة الاسم في سطر واحد عند 10 ملم للتحقق من معادلة خط الأساس
  name.style.fontSize = '10mm'; out.name.baseline10 = base(name); name.style.fontSize = '';
  SL_CERT.fit(sheet);
  // إخفاء الحقول المتغيرة فقط (يبقى الإطار المنقط للرقم المرجعي وكل عناصر التصميم)
  const st = document.createElement('style');
  st.textContent = '.cert .draft{display:none!important}.cert .cm-name,.cert .m-date .v,.cert .m-date .v2,.cert .ref-v{color:transparent!important}.cert .sig-img{visibility:hidden!important}';
  document.head.appendChild(st);
  return out;
}
""" % (PX_MM, PX_MM)

def write_function_manifest(manifest):
    fn = os.path.join(ROOT, 'supabase', 'functions', 'certificate-pdf', 'manifest.js')
    open(fn, 'w', encoding='utf-8').write(
        '// مولَّد آليًا بواسطة tools/cert-assets/build_cert_assets.py — لا يُعدَّل يدويًا.\n'
        '// مواضع حقول الشهادة المقيسة من التصميم المعتمد، وبصمات SHA-256 للأصول المنشورة.\n'
        'export const MANIFEST = ' + json.dumps(manifest, ensure_ascii=False, indent=1) + ';\n')

def main():
    fonts()
    os.makedirs(OUT, exist_ok=True)
    sig = placeholder_sig()
    layout = None
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path='/usr/bin/google-chrome')
        ctx = b.new_context(device_scale_factor=DPI / 96, viewport={'width': 1200, 'height': 900})
        for t in TRACKS:
            pg = ctx.new_page(); errs = []
            pg.on('pageerror', lambda e: errs.append(str(e)))
            pg.on('requestfailed', lambda r: errs.append('failed ' + r.url))
            pg.goto(URL); pg.wait_for_load_state('networkidle')
            m = pg.evaluate(MEASURE, [t, sig])
            if errs: sys.exit('errors: %s' % errs)
            png = pg.locator('.cert').screenshot(type='png')
            im = Image.open(io.BytesIO(png)).convert('RGB')
            target = (round(297 / 25.4 * DPI), round(210 / 25.4 * DPI))
            if im.size != target: im = im.resize(target, Image.LANCZOS)
            path = os.path.join(OUT, f'{t}.jpg')
            im.save(path, 'JPEG', quality=88, optimize=True, progressive=False, subsampling=0, dpi=(DPI, DPI))
            m.pop('refNote', None)
            if layout is None: layout = m
            else:
                for k in ('nameBox', 'dateHijri', 'dateGreg', 'ref', 'signature'):
                    a, c = layout[k], m[k]
                    if abs(a['y'] - c['y']) > .05: print('warn: %s y differs in %s: %s vs %s' % (k, t, a['y'], c['y']))
            pg.close()
        b.close()
    files = {f'cert/{t}.jpg': sha(os.path.join(OUT, f'{t}.jpg')) for t in TRACKS}
    for n in ['ElMessiri-Bold.ttf', 'Tajawal-Bold.ttf', 'Tajawal-Medium.ttf', 'Tajawal-Regular.ttf']:
        files['fonts/pdf/' + n] = sha(os.path.join(FONTS, n))
    manifest = {'version': 1, 'dpi': DPI, 'page': {'w': 297, 'h': 210}, 'layout': layout, 'files': files}
    json.dump(manifest, open(os.path.join(OUT, 'manifest.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    write_function_manifest(manifest)
    print(json.dumps(manifest, ensure_ascii=False, indent=1))
    for t in TRACKS: print(t, os.path.getsize(os.path.join(OUT, f'{t}.jpg')))

if __name__ == '__main__':
    if sys.argv[1:] == ['--manifest-only']:
        write_function_manifest(json.load(open(os.path.join(OUT, 'manifest.json'), encoding='utf-8')))
    else:
        main()
