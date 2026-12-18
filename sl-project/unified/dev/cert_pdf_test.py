"""
اختبار الشهادة الرسمية PDF ودالة الخادم certificate-pdf (أداة تطوير، لا تُنشر).
يتطلب: خادم الملفات 8765، والمحاكي 8799 بتوقيع اصطناعي (SL_MOCK_SIGNATURE)، ودالة الخادم محليًا 8798.
  1) جودة PDF: A4 أفقي، الخطوط مضمّنة (TrueType كاملة + ToUnicode)، الخلفية 300 نقطة/بوصة،
     التوقيع صورة بقناع شفافية ومصغّرة، النص العربي مستخرَج بترتيبه، والاسم في موضعه.
  2) مطابقة التصميم: موضع الاسم والتاريخين مقارنةً بصفحة الشهادة المعتمدة في المتصفح
     (أسماء قصيرة وطويلة وسطران وأقواس وهمزات ولام ألف).
  3) دالة الخادم: CORS والأصل، والرمز غير الصالح، وقبل الإتمام، وفشل التوليد (لا اعتماد)،
     وإعادة المحاولة بالرقم نفسه، والطلبات المتزامنة، والإلغاء، والتلاعب بالأصول (رفض البصمة).
لا توقيع حقيقي ولا بيانات حقيقية؛ وتُحذف بيانات الاختبار من القاعدة المحلية في النهاية.
"""
import asyncio, base64, concurrent.futures, io, json, os, re, subprocess, sys, tempfile, urllib.request
import pikepdf, pypdfium2 as pdfium
from PIL import Image, ImageChops
from playwright.async_api import async_playwright
sys.path.insert(0, os.path.dirname(__file__)); import sltest

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.normpath(os.path.join(HERE, '..'))
FN = os.environ.get('SL_CERT_URL', 'http://127.0.0.1:8798/')
ORIGIN = 'http://localhost:8765'
results = []
def check(ok, name, detail=''):
    results.append((bool(ok), name)); print(('✓ ' if ok else '✗ ') + name + ('' if ok or not detail else ' — ' + str(detail)[:300]), flush=True)

def post(token, origin=ORIGIN, raw=None):
    req = urllib.request.Request(FN, data=raw if raw is not None else json.dumps({'token': token}).encode(), method='POST', headers={'Content-Type': 'application/json', **({'Origin': origin} if origin else {})})
    try:
        with urllib.request.urlopen(req, timeout=60) as r: return r.status, r.headers, r.read()
    except urllib.error.HTTPError as e: return e.code, e.headers, e.read()

def node_render(names, out_dir):
    js = f"""
import {{ readFileSync, writeFileSync }} from 'node:fs';
import {{ parseTTF }} from '{ROOT}/supabase/functions/certificate-pdf/lib/ttf.js';
import {{ renderCertificate }} from '{ROOT}/supabase/functions/certificate-pdf/lib/cert.js';
import {{ MANIFEST }} from '{ROOT}/supabase/functions/certificate-pdf/manifest.js';
const A = '{ROOT}/assets/';
const fonts = {{ name: parseTTF(readFileSync(A + 'fonts/pdf/ElMessiri-Bold.ttf')), bold: parseTTF(readFileSync(A + 'fonts/pdf/Tajawal-Bold.ttf')), regular: parseTTF(readFileSync(A + 'fonts/pdf/Tajawal-Regular.ttf')) }};
const names = JSON.parse(process.argv[2]);
for (let i = 0; i < names.length; i++) {{
  const tr = ['prin', 'teach', 'admin', 'stud'][i % 4];
  const pdf = await renderCertificate({{ manifest: MANIFEST, background: readFileSync(A + 'cert/' + tr + '.jpg'), fonts, signature: readFileSync(process.env.SIG),
    data: {{ name: names[i], ref: 'SL-2026-7K3Q-M9XA', completedAt: '2026-12-18T09:00:00Z', issuedAt: '2026-12-18T09:05:00Z' }} }});
  writeFileSync('{out_dir}/n' + i + '.pdf', pdf);
}}
"""
    p = os.path.join(out_dir, 'r.mjs'); open(p, 'w').write(js)
    return subprocess.run(['node', p, json.dumps(names, ensure_ascii=False)], capture_output=True, text=True, env={**os.environ, 'SIG': os.environ['SL_MOCK_SIGNATURE']})

NAMES = ['نورة عبدالله القحطاني', 'لمى', 'هيفاء خالد الثبيتي', 'عبدالرحمن بن عبدالعزيز بن عبدالله بن محمد آل سعود الفيصل',
         'لمى لؤي الإسماعيل (تجريبية)', 'آلاء إبراهيم الأحمدي', 'مريم عبدالله ابراهيم عبدالرحمن الشمري', 'ريم بنت سلطان بن فهد بن عبدالعزيز بن سعود آل مقرن الحربي']

async def design_compare(tmp):
    im = Image.new('RGBA', (300, 165), (0, 0, 0, 0)); bb = io.BytesIO(); im.save(bb, 'PNG')
    sig = 'data:image/png;base64,' + base64.b64encode(bb.getvalue()).decode()
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome'); ctx = await b.new_context(device_scale_factor=150 / 96); pg = await ctx.new_page()
        await pg.goto('http://localhost:8765/unified/tools/cert-assets/render.html'); await pg.wait_for_load_state('networkidle')
        for i, n in enumerate(NAMES):
            tr = ['prin', 'teach', 'admin', 'stud'][i % 4]
            await pg.evaluate("async([t,n,s])=>{const e=renderCert(t,n,'2026-12-18T09:00:00Z','SL-2026-7K3Q-M9XA',s,true);await document.fonts.ready;SL_CERT.fit(e)}", [tr, n, sig])
            png = await pg.locator('.cert').screenshot()
            a = Image.open(io.BytesIO(png)).convert('L')
            r = pdfium.PdfDocument(f'{tmp}/n{i}.pdf')[0].render(scale=150 / 72).to_pil().convert('L').resize(a.size)
            box = (int(a.width * .15), int(a.height * .42), int(a.width * .85), int(a.height * .57))
            d = ImageChops.difference(a.crop(box), r.crop(box))
            frac = sum(1 for v in d.get_flattened_data() if v > 80) / (d.width * d.height)
            lim = .03 if len(n) < 34 else .05      # الأسماء على سطرين: تفاوت طفيف في تباعد المحارف دون الكشيدة/التقنين
            check(frac < lim, f'مطابقة موضع الاسم وحجمه للتصميم المعتمد: «{n}»', f'نسبة الاختلاف {frac:.3f}')
            box = (int(a.width * .7), int(a.height * .86), int(a.width * .86), int(a.height * .94))
            d = ImageChops.difference(a.crop(box), r.crop(box)); frac = sum(1 for v in d.get_flattened_data() if v > 80) / (d.width * d.height)
            if i < 2: check(frac < .03, f'مطابقة التاريخين الهجري والميلادي لموضعهما ({tr})', f'{frac:.3f}')
        await b.close()

def pdf_quality(tmp):
    pdf = pikepdf.open(f'{tmp}/n0.pdf'); pg = pdf.pages[0]
    mb = [float(x) for x in pg.MediaBox]
    check(abs(mb[2] - 841.89) < .5 and abs(mb[3] - 595.28) < .5, 'الصفحة A4 أفقية (297×210 ملم)', mb)
    fonts = pg.Resources.Font
    t0 = [fonts[k] for k in fonts.keys() if fonts[k].Subtype == '/Type0']
    ok = all(f.DescendantFonts[0].FontDescriptor.get('/FontFile2') is not None and f.get('/ToUnicode') is not None for f in t0)
    check(len(t0) >= 2 and ok, f'الخطوط العربية مضمّنة كاملة (TrueType) مع جدول ToUnicode ({len(t0)} خطوط)')
    names = sorted(str(f.BaseFont) for f in t0)
    check(any('ElMessiri' in n for n in names) and any('Tajawal' in n for n in names), 'الخطان المعتمدان: El Messiri للاسم وTajawal للتاريخ', names)
    xo = pg.Resources.XObject; imgs = [xo[k] for k in xo.keys()]
    bg = [i for i in imgs if i.get('/Filter') == '/DCTDecode']
    check(bg and int(bg[0].Width) == 3508 and int(bg[0].Height) == 2480, 'الخلفية المعتمدة بدقة 300 نقطة/بوصة (3508×2480)', [(int(i.Width), int(i.Height)) for i in imgs])
    sg = [i for i in imgs if i.get('/SMask') is not None]
    check(sg and int(sg[0].Width) <= 420 and int(sg[0].Height) <= 240, 'التوقيع صورة بقناع شفافية، ومصغّرة لحاجة الطباعة فقط (لا يُضمَّن الملف الأصلي)', [(int(i.Width), int(i.Height)) for i in sg])
    txt = pdfium.PdfDocument(f'{tmp}/n0.pdf')[0].get_textpage().get_text_range()
    check('نورة عبدالله القحطاني' in txt, 'النص العربي للاسم قابل للنسخ والبحث بترتيبه الصحيح', txt[:80])
    check('18 ديسمبر 2026م' in txt and 'هـ' in txt, 'التاريخان نص متجهي (هجري وميلادي)', txt)
    d = pdfium.PdfDocument(f'{tmp}/n3.pdf')[0].get_textpage().get_text_range()
    check(d.count('\n') >= 4 and 'عبدالرحمن بن عبدالعزيز' in d, 'الاسم الطويل جدًا على سطرين متوازنين دون قص', d[:120])
    sizes = [os.path.getsize(f'{tmp}/n{i}.pdf') for i in range(len(NAMES))]
    check(max(sizes) < 1.4e6, f'حجم ملف الشهادة مناسب للتنزيل ({max(sizes) / 1e6:.2f} م.ب)')

def journey(track='teach', name='منى سالم تجريبية'):
    return sltest.make_journey(track, name, 'cert')

def function_tests(tmp):
    # الأصل وCORS
    s, h, b = post('x' * 43, origin='https://evil.example')
    check(s == 403, 'دالة الخادم ترفض أصلًا غير مسموح (CORS)', s)
    req = urllib.request.Request(FN, method='OPTIONS', headers={'Origin': ORIGIN, 'Access-Control-Request-Method': 'POST'})
    with urllib.request.urlopen(req) as r: hh = r.headers
    check(r.status == 204 and hh.get('Access-Control-Allow-Origin') == ORIGIN and 'X-SL-Ref' in hh.get('Access-Control-Expose-Headers', ''), 'الطلب التمهيدي من أصل الموقع مسموح وتُكشف ترويسات الرقم والتاريخ')
    s, h, b = post(None, raw=b'{"token": 12}'); check(s == 400, 'جسم غير صالح يُرفض', s)
    s, h, b = post('A' * 43); check(s == 404 and json.loads(b)['error'] == 'session', 'رمز غير موجود: لا شهادة', (s, b))
    s, h, b = post('<script>'); check(s == 400, 'رمز بصيغة خاطئة يُرفض قبل القاعدة', s)
    # قبل الإتمام
    t = sltest.make_journey('stud', 'هالة قبل الإتمام تجريبية', 'post')
    s, h, b = post(t); check(s == 409 and json.loads(b)['error'] == 'not_completed', 'لا إصدار قبل إتمام القياس البعدي (يتحقق الخادم)', (s, b))
    # فشل التوليد ← لا اعتماد
    t = journey('prin', 'سلمى فشل التوليد تجريبية')
    urllib.request.urlopen(urllib.request.Request(FN + '__fn/fail', data=b'{"render":1}', method='POST'))
    s, h, b = post(t)
    st = sltest.rpc('sl_get', p_token=t)
    check(s == 500 and st['certificate'] is None and st['certificate_state'] == 'pending', 'فشل التوليد: لا تُعتمد الشهادة (تبقى «قيد الإصدار» ولا تظهر في التحقق)', (s, st['certificate_state']))
    s2, h2, b2 = post(t)
    st2 = sltest.rpc('sl_get', p_token=t)
    check(s2 == 200 and st2['certificate_state'] == 'valid' and h2.get('X-SL-Ref') == st2['certificate']['ref_no'], 'إعادة المحاولة بعد الفشل تُصدر الشهادة بالرقم المحجوز نفسه', h2.get('X-SL-Ref'))
    ref = h2.get('X-SL-Ref')
    check(b2[:5] == b'%PDF-' and h2.get('Content-Type') == 'application/pdf' and 'no-store' in h2.get('Cache-Control', ''), 'الاستجابة ملف PDF لا يُخزَّن مؤقتًا')
    v = sltest.rpc('sl_verify_certificate', p_ref=ref)
    check(v.get('found') and v['status'] == 'valid' and 'name' not in json.dumps(v, ensure_ascii=False).replace('name_matches', ''), 'التحقق العام يجد الشهادة سارية دون اسم', v)
    # إعادة التنزيل
    s3, h3, b3 = post(t)
    check(s3 == 200 and h3['X-SL-Ref'] == ref and b3 == b2, 'إعادة التنزيل: الملف نفسه بالرقم والتاريخ نفسيهما، دون إصدار جديد')
    # التزامن
    t = journey('admin', 'غادة تزامن تجريبية')
    with concurrent.futures.ThreadPoolExecutor(10) as ex: rs = list(ex.map(post, [t] * 10))
    refs = {r[1].get('X-SL-Ref') for r in rs if r[0] == 200}
    check(all(r[0] == 200 for r in rs) and len(refs) == 1 and len({r[2] for r in rs}) == 1, 'عشرة طلبات متزامنة: شهادة واحدة ورقم واحد وملف واحد', [r[0] for r in rs])
    # تغيير الاسم بعد الإصدار
    r = sltest.rpc('sl_update_setup', p_token=t, p_name='اسم آخر تجريبي')
    check(r.get('message') == 'SL:name_locked', 'تغيير الاسم بعد الإصدار مرفوض (يلزم إجراء إداري)', r)
    # الإلغاء لا يُتجاوز (بالمالك في القاعدة المحلية مباشرة، كما تفعل المديرة)
    ref2 = list(refs)[0]
    subprocess.run(sltest_psql() + ['-c', f"update public.certificates set status='revoked', revoke_reason='اختبار', revoked_at=now() where ref_no='{ref2}'"], capture_output=True)
    s, h, b = post(t)
    check(s == 410 and json.loads(b)['error'] == 'certificate_revoked', 'بعد الإلغاء: لا تنزيل ولا إصدار جديد ذاتيًا', (s, b))
    # الاستدعاء المباشر للإصدار القديم من المتصفح مرفوض
    r = sltest.rpc('sl_issue_certificate', p_token=t)
    check('42501' in json.dumps(r) or 'permission' in json.dumps(r).lower(), 'الإصدار المباشر عبر API من المتصفح مرفوض', r)
    r = sltest.rpc('sl_certificate_reserve', p_token=t)
    check('42501' in json.dumps(r) or 'permission' in json.dumps(r).lower(), 'الحجز عبر API من المتصفح مرفوض (لدالة الخادم فقط)', r)

def sltest_psql():
    return ['psql', '-h', '/tmp', '-p', '54329', '-U', 'postgres', '-d', 'postgres', '-X', '-q', '-tA']

def tamper_test(tmp):
    js = f"""
import {{ readFileSync }} from 'node:fs';
import {{ handle }} from '{ROOT}/supabase/functions/certificate-pdf/handler.js';
const tok = process.argv[2];
const env = {{ SUPABASE_URL: 'http://127.0.0.1:8799', SL_SERVICE_KEY: 'sb_secret_LOCALTEST_only_not_a_real_key', SITE_URL: 'http://x', ALLOWED_ORIGINS: 'http://localhost:8765' }};
const loadLocal = async p => {{ const b = readFileSync('{ROOT}/assets/' + p); if (p.endsWith('.jpg')) b[5000] ^= 0xFF; return b; }};
const r = await handle(new Request('http://f/', {{ method: 'POST', headers: {{ origin: 'http://localhost:8765', 'content-type': 'application/json' }}, body: JSON.stringify({{ token: tok }}) }}), env, {{ loadLocal }});
console.log(r.status, await r.text());
"""
    p = os.path.join(tmp, 't.mjs'); open(p, 'w').write(js)
    t = journey('teach', 'نوال تلاعب تجريبية')
    out = subprocess.run(['node', p, t], capture_output=True, text=True)
    st = sltest.rpc('sl_get', p_token=t)
    check(out.stdout.startswith('500') and 'generation_failed' in out.stdout and st['certificate_state'] == 'pending', 'أصل معدَّل (بصمة لا تطابق): يرفض الخادم التوليد ولا يعتمد الشهادة', out.stdout + out.stderr)
    # التوقيع غير متاح ← لا شهادة غير موقّعة
    js2 = js.replace("SITE_URL: 'http://x'", "SITE_URL: 'http://x', SIGNATURE_OBJECT: 'sl-private/missing.png'").replace("if (p.endsWith('.jpg')) b[5000] ^= 0xFF; ", '')
    p2 = os.path.join(tmp, 't2.mjs'); open(p2, 'w').write(js2)
    t2 = journey('stud', 'ندى بلا توقيع تجريبية')
    out = subprocess.run(['node', p2, t2], capture_output=True, text=True)
    st = sltest.rpc('sl_get', p_token=t2)
    check(out.stdout.startswith('503') and 'signature_unavailable' in out.stdout and st['certificate_state'] == 'pending', 'التوقيع غير متاح: لا تصدر شهادة غير موقّعة، وتبقى قيد الإصدار', out.stdout)

def main():
    if not os.environ.get('SL_MOCK_SIGNATURE'): sys.exit('اضبطي SL_MOCK_SIGNATURE على ملف توقيع اصطناعي (كما للمحاكي)')
    sltest.mock('purge'); sltest.mock('reset')
    with tempfile.TemporaryDirectory() as tmp:
        r = node_render(NAMES, tmp)
        check(r.returncode == 0, f'توليد {len(NAMES)} شهادات (أسماء متنوعة) في Node بشيفرة دالة الخادم نفسها', r.stderr[-400:])
        pdf_quality(tmp)
        asyncio.run(design_compare(tmp))
        function_tests(tmp)
        tamper_test(tmp)
    sltest.mock('purge'); sltest.mock('reset')
    ok = sum(1 for x in results if x[0]); print(f'\nالنتيجة: {ok}/{len(results)} ناجح'); sys.exit(0 if ok == len(results) else 1)

if __name__ == '__main__':
    main()
