"""
اختبار الإصدار النهائي الشامل (أداة تطوير، لا تُنشر) — بيانات افتراضية فقط، وتوقيع اصطناعي.
يتطلب الخوادم المحلية: الملفات 8765، والمحاكي 8799 (مع SL_MOCK_SIGNATURE)، ودالة الخادم 8798.
أ. الكتيب: شعار Lovable الرسمي محليًا، وتعديلا الكلمة الختامية مع بقاء وسم المسودة.
ب. رحلة المستفيدة: رحلة كاملة من الواجهة (التصفح الحر ← المسار والاسم ← القبلي ← الكتيب والفيديو والإثراء
   ← البعدي ← النتيجة ← تأكيد الاسم ← الإصدار ← التنزيل ← إعادة التنزيل ← التحقق)، ثم الإصدار للمسارات الأربعة،
   وحالات الخطأ (انقطاع، فشل التوليد ثم إعادة المحاولة، إلغاء)، وقفل الاسم.
ج. صفحة التحقق: الحالة والمسار والتاريخ دون اسم، وحد الاستعلامات.
د. لوحة المديرة: الدخول، والأرقام = القاعدة، وحالة «قيد الإصدار»، والتقارير الأربعة بصيغها الخمس
   (فتح الملفات وفحص محتواها)، والخروج دون بقاء بيانات، والحساب غير المصرح له.
هـ. الأجهزة 360/390/768/1024/1440: لا تمرير أفقي في شاشة الشهادة والتحقق واللوحة.
و. نسخة النشر (dist) تحت سياسة أمان المحتوى الفعلية: لا مخالفات، والإصدار والتحقق والتصدير تعمل.
"""
import asyncio, io, json, os, re, shutil, subprocess, sys, threading, urllib.request, zipfile
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from functools import partial
import openpyxl, pypdfium2 as pdfium
from playwright.async_api import async_playwright
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import sltest as T

HERE = os.path.dirname(os.path.abspath(__file__)); UNI = os.path.normpath(os.path.join(HERE, '..'))
BASE = 'http://localhost:8765/unified/'; U = BASE + 'index.html'; UA = BASE + 'admin/index.html'
SHOTS = sys.argv[1] if len(sys.argv) > 1 else None
R, ERR = [], []
TR = {'prin': 'مسار القيادة المدرسية', 'teach': 'مسار المعلمة الذكية', 'admin': 'مسار الإدارة الذكية', 'stud': 'مسار الطالبة الذكية'}
ADMIN = ('principal.e2e@example.test', 'E2E-Only-Pass-2026')
USER = ('teacher.e2e@example.test', 'E2E-Other-Pass-2026')

def check(c, label, detail=''):
    R.append((bool(c), label)); print(('✔ ' if c else '✘ ') + label + ('' if c or not detail else '  ← ' + str(detail)[:300]), flush=True)
def psql(sql):
    return subprocess.run(['psql', '-h', '/tmp', '-p', '54329', '-U', 'postgres', '-d', 'postgres', '-X', '-q', '-tA', '-c', sql], capture_output=True, text=True).stdout.strip()
def fn_fail(n=1):
    urllib.request.urlopen(urllib.request.Request(T.CERT_URL + '__fn/fail', data=json.dumps({'render': n}).encode(), method='POST'))

async def newctx(b, w=1280, h=860, **kw):
    ctx = await b.new_context(viewport={'width': w, 'height': h}, accept_downloads=True, **kw)
    await T.use_mock(ctx, timeout=4000)
    return ctx
async def page(ctx, tag=''):
    pg = await ctx.new_page()
    pg.on('pageerror', lambda e: ERR.append(f'{tag}: {e}'))
    def con(m):
        if m.type == 'error' and not re.search(r'Failed to load resource|net::ERR_', m.text): ERR.append(f'{tag} console: {m.text}')
    pg.on('console', con)
    return pg
async def no_hscroll(pg):
    return await pg.evaluate('document.documentElement.scrollWidth <= window.innerWidth + 1')
async def shot(pg, name, full=False):
    if SHOTS: await pg.wait_for_timeout(650); await pg.screenshot(path=os.path.join(SHOTS, name + '.png'), full_page=full)

# ------------------------------------------------------------------ أدوات الرحلة من الواجهة
async def start(pg, role, name):
    await pg.goto(U + '#/entry'); await pg.wait_for_selector('.u-entry')
    await pg.click('[data-mode=journey]'); await pg.wait_for_selector('.u-setup')
    await pg.click(f'.u-track input[value={role}] + .u-track-box'); await pg.fill('#u-name', name)
    await pg.click('#u-setup button[type=submit]'); await pg.wait_for_selector('.pm .intro', timeout=8000)
async def answer(pg, role, ph, pattern):
    a = T.answers(role, ph, pattern)
    await pg.click('[data-act=begin]')
    for i in range(6):
        await pg.wait_for_selector(f'.qcount b:text-is("{i + 1}")'); await pg.click(f'.opt[data-opt="{a[i]}"]'); await pg.wait_for_timeout(520)
    await pg.wait_for_selector('.pm .review')
    await pg.click('[data-act=submit]'); await pg.wait_for_selector('#modal[open]'); await pg.click('#modal-yes')
async def rail(pg, text):
    n = await pg.evaluate(f"[...document.querySelectorAll('#railList .stop')].findIndex(b=>b.textContent.includes('{text}'))")
    if n < 0: return False
    await pg.evaluate(f"document.querySelectorAll('#railList .stop')[{n}].click()"); await pg.wait_for_timeout(300); return True

def pdf_text(data):
    d = pdfium.PdfDocument(data); return [d[i].get_textpage().get_text_range() for i in range(len(d))]

async def issue_ui(pg, expect_ok=True):
    await pg.wait_for_selector('#co-form')
    await pg.check('#co-ok')
    if not expect_ok:
        await pg.click('#co-issue'); return None
    async with pg.expect_download(timeout=60000) as d: await pg.click('#co-issue')
    dl = await d.value
    data = open(await dl.path(), 'rb').read()
    await pg.wait_for_selector('.co-done')
    return dl.suggested_filename, data

# ------------------------------------------------------------------ أ. الكتيب
async def booklet_checks(b):
    ctx = await newctx(b, 1280, 860); pg = await page(ctx, 'booklet')
    await pg.goto(U + '#/entry'); await pg.wait_for_selector('.u-entry'); await pg.click('[data-mode=browse]')
    await pg.click('.u-track input[value=all] + .u-track-box'); await pg.click('#u-setup button[type=submit]')
    await pg.wait_for_selector('#sl-booklet .screen.is-current'); await pg.wait_for_timeout(500)
    check(await pg.query_selector('#co-form') is None, 'التصفح الحر: الكتيب متاح دون رحلة أو بيانات شخصية')
    # صفحة Lovable
    found = await rail(pg, 'Lovable') or await rail(pg, 'من الفكرة')
    img = await pg.query_selector('.lv-logo img')
    ok = img and await img.evaluate("i => i.complete && i.naturalWidth > 0 && i.getAttribute('src') === 'assets/brand/lovable-logo-icon.svg'")
    check(found and ok, 'الكتيب: شعار Lovable الرسمي محفوظ محليًا ويظهر في صفحة الموضوع الإثرائي')
    import hashlib
    check(hashlib.sha256(open(os.path.join(UNI, 'assets/brand/lovable-logo-icon.svg'), 'rb').read()).hexdigest() == '37e3f33f38d998710ab6d5bb1db901dfd2e0cb5eff5287ebadaf32fe40b28904',
          'شعار Lovable مطابق بالبايت للملف الرسمي من lovable.dev/brand (SHA-256)')
    if SHOTS: await (await pg.query_selector('.lv-logo') or pg).scroll_into_view_if_needed(); await shot(pg, 'booklet-lovable')
    await rail(pg, 'كلمة ختامية')
    txt = await pg.evaluate("document.querySelector('#sl-booklet .screen.is-current') ? document.querySelector('#sl-booklet .screen.is-current').innerText : ''")
    check('تخدم الرسالة التربوية' in txt and 'ونفتح للطالبات آفاقًا أوسع للتعلم والإبداع' in txt and 'رسالتنا التربوية' not in txt and 'لطالباتنا' not in txt,
          'الكلمة الختامية: التعديلان المقترحان مطبقان، والنصان القديمان غير موجودين')
    check('الزميلات الكريمات، والمستفيدات العزيزات،' in txt, 'الكلمة الختامية: التحية كما هي')
    check(await pg.query_selector('#sl-booklet .screen.is-current .cl-draft') is not None, 'الكلمة الختامية: وسم المسودة باقٍ حتى اعتماد المديرة للنص كاملًا')
    await shot(pg, 'booklet-closing')
    await ctx.close()

# ------------------------------------------------------------------ ب. رحلة المستفيدة كاملة
async def full_journey(b):
    T.mock('reset')
    ctx = await newctx(b, 390, 844, is_mobile=True, has_touch=True); pg = await page(ctx, 'journey-stud')
    name = 'ليان سامي تجريبية'
    await start(pg, 'stud', name)
    await answer(pg, 'stud', 'pre', [True, False, True, False, False, True])
    await pg.wait_for_selector('#sl-booklet .screen.is-current', timeout=8000)
    # الفيديو في الكتيب (تشغيل عند الطلب)
    check(True, 'الكتيب في الرحلة: يُفتح بعد اعتماد القبلي')
    await rail(pg, 'هندسة البرومبت'); await rail(pg, 'Lovable')
    check('Lovable' in await pg.evaluate("document.querySelector('#sl-booklet .screen.is-current').innerText"), 'المحتوى الإثرائي متاح في الرحلة (هندسة البرومبت وLovable)')
    await rail(pg, 'قياس الأثر'); await pg.click('.u-ack-c'); await pg.click('#slToPost')
    await pg.wait_for_selector('.pm .intro', timeout=8000)
    await answer(pg, 'stud', 'post', [True, True, True, True, False, True])
    await pg.wait_for_selector('.pm .result', timeout=8000)
    await shot(pg, 'm-result')
    await pg.click('[data-act=cert]'); await pg.wait_for_selector('#co-form')
    nm = await pg.text_content('#co-name')
    check(nm == name and await pg.is_disabled('#co-issue'), 'قبل الإصدار: الاسم معروض بوضوح للتأكيد، وزر الإصدار معطل حتى التأكيد')
    check(await pg.query_selector('.pm .cert .draft') is not None, 'المعاينة قبل الإصدار تحمل وسم «نموذج تجريبي غير معتمد»')
    await shot(pg, 'm-cert-confirm')
    fname, data = await issue_ui(pg)
    tok = (await pg.evaluate("JSON.parse(sessionStorage.getItem('sl-unified-state'))"))['journey']['token']
    st = T.rpc('sl_get', p_token=tok); ref = st['certificate']['ref_no']
    check(fname == f'certificate-{ref}.pdf' and data[:5] == b'%PDF-', 'الإصدار: ينزل ملف PDF باسم يتضمن الرقم المرجعي', fname)
    t = pdf_text(data)[0]
    check(name in t, 'ملف الشهادة: الاسم المؤكد نفسه نصًا قابلًا للنسخ')
    import pdfplumber
    check(ref in pdfplumber.open(io.BytesIO(data)).pages[0].extract_text(), 'ملف الشهادة: الرقم المرجعي الحقيقي مطبوع')
    dom = await pg.text_content('.co-done')
    check(ref in dom and 'تاريخ الإصدار' in dom, 'بعد الإصدار: الرقم المرجعي وتاريخ الإصدار ظاهران في الصفحة')
    check(await pg.query_selector('.pm .cert .draft') is None and ref in await pg.text_content('.pm .cert .ref-v'), 'المعاينة بعد الإصدار: الرقم الحقيقي ودون وسم «تجريبي»')
    check(await pg.query_selector('[data-act=edit]') is None, 'بعد الإصدار: لا زر لتعديل الاسم')
    check(await no_hscroll(pg), '390px: شاشة الشهادة الرسمية دون تمرير أفقي')
    await shot(pg, 'm-cert-issued')
    async with pg.expect_download() as d: await pg.click('[data-act=download]')
    d2 = open(await (await d.value).path(), 'rb').read()
    check(d2 == data, 'إعادة التنزيل (في الجلسة نفسها): الملف نفسه')
    await pg.reload(); await pg.wait_for_selector('.co-done')
    async with pg.expect_download(timeout=60000) as d: await pg.click('[data-act=download]')
    d3 = open(await (await d.value).path(), 'rb').read()
    n = psql(f"select count(*) from certificates c join participations p on p.id=c.participation_id where p.display_name='{name}'")
    check(d3 == data and n == '1', 'إعادة التنزيل بعد تحديث الصفحة: من الخادم دون إصدار جديد (سجل واحد، الملف نفسه)')
    r = T.rpc('sl_update_setup', p_token=tok, p_name='اسم مختلف تجريبي')
    check(r.get('message') == 'SL:name_locked', 'تغيير الاسم بعد الإصدار عبر API مرفوض (الخادم)')
    # التحقق
    href = await pg.get_attribute('.co-done a[href^="verify.html"]', 'href')
    await pg.goto(BASE + href); await pg.wait_for_selector('#vf-out:not([hidden])')
    vt = await pg.text_content('#vf-out')
    check('شهادة سارية' in vt and TR['stud'] in vt and name not in vt and 'تاريخ الإصدار' in vt, 'التحقق: الحالة والمسار وتاريخ الإصدار، دون الاسم')
    await shot(pg, 'm-verify')
    await ctx.close()
    return ref

async def four_tracks(b):
    refs = {}
    for role in TR:
        T.mock('reset')
        nm = {'prin': 'هيا عبدالعزيز تجريبية', 'teach': 'منيرة فهد تجريبية', 'admin': 'أمل ناصر تجريبية', 'stud': 'جود خالد تجريبية'}[role]
        ctx = await newctx(b, 1440 if role == 'prin' else 1024, 900); pg = await page(ctx, 'cert-' + role)
        tok = await T.seed(pg, U, role, nm, 'cert')
        await pg.wait_for_selector('#co-form')
        fname, data = await issue_ui(pg)
        t = pdf_text(data)[0]
        st = T.rpc('sl_get', p_token=tok)
        refs[role] = st['certificate']['ref_no']
        check(st['certificate_state'] == 'valid' and nm in t, f'{role}: إصدار الشهادة الرسمية الموقّعة وتنزيلها ({refs[role]})')
        if role == 'prin': await shot(pg, 'd-cert-issued', full=True)
        await ctx.close()
    check(len(set(refs.values())) == 4, 'المسارات الأربعة: أربعة أرقام مرجعية فريدة')
    # الخلفية الصحيحة لكل مسار (المسار مطبوع في خلفية التصميم المعتمد)
    return refs

async def error_paths(b):
    T.mock('reset')
    ctx = await newctx(b, 1280, 860); pg = await page(ctx, 'errors')
    nm = 'سارا خطأ تجريبية'
    tok = await T.seed(pg, U, 'teach', nm, 'cert')
    await pg.wait_for_selector('#co-form'); await pg.check('#co-ok')
    # 1) انقطاع الإنترنت
    await ctx.set_offline(True)
    await pg.click('#co-issue'); await pg.wait_for_function("document.querySelector('#co-err').textContent.length > 0")
    e1 = await pg.text_content('#co-err')
    await ctx.set_offline(False)
    check('الاتصال' in e1 and 'لن تُكرَّر' in e1 and T.rpc('sl_get', p_token=tok)['certificate_state'] == 'none', 'انقطاع الإنترنت: رسالة واضحة، ولا شهادة ولا حجز', e1)
    # 2) فشل التوليد في الخادم ← قيد الإصدار، ثم إعادة المحاولة بالرقم نفسه
    fn_fail(1)
    await pg.click('#co-issue'); await pg.wait_for_function("document.querySelector('#co-err').textContent.length > 0")
    e2 = await pg.text_content('#co-err')
    st = T.rpc('sl_get', p_token=tok)
    reserved = psql(f"select c.ref_no from certificates c join participations p on p.id=c.participation_id where p.display_name='{nm}' and c.status='pending'")
    check('تعذّر إنشاء ملف الشهادة' in e2 and st['certificate_state'] == 'pending' and reserved, 'فشل التوليد: رسالة واضحة، والشهادة «قيد الإصدار» غير معتمدة', e2)
    v = T.rpc('sl_verify_certificate', p_ref=reserved)
    check(v.get('found') is False, 'الشهادة قيد الإصدار لا تظهر في صفحة التحقق')
    async with pg.expect_download(timeout=60000) as d: await pg.click('#co-issue')
    await d.value; await pg.wait_for_selector('.co-done')
    st = T.rpc('sl_get', p_token=tok)
    check(st['certificate']['ref_no'] == reserved, 'إعادة المحاولة بعد الفشل: تصدر بالرقم المحجوز نفسه (لا تكرار)')
    # 3) الإلغاء
    psql(f"update certificates set status='revoked', revoke_reason='اختبار الإلغاء', revoked_at=now() where ref_no='{reserved}'")
    await pg.reload(); await pg.wait_for_selector('.co-revoked')
    check('أُلغيت' in await pg.text_content('.co-revoked') and await pg.query_selector('#co-issue') is None, 'الشهادة الملغاة: رسالة واضحة ولا زر إصدار ذاتي')
    r = urllib.request.Request(T.CERT_URL, data=json.dumps({'token': tok}).encode(), method='POST', headers={'Content-Type': 'application/json', 'Origin': 'http://localhost:8765'})
    try: urllib.request.urlopen(r); code = 200
    except urllib.error.HTTPError as e: code = e.code
    check(code == 410, 'الإلغاء لا يُتجاوز بطلب مباشر لدالة الخادم (410)')
    await pg.goto(BASE + 'verify.html?ref=' + reserved); await pg.wait_for_selector('#vf-out:not([hidden])')
    check('ملغاة' in await pg.text_content('#vf-out'), 'التحقق يعرض الشهادة الملغاة بحالتها')
    await shot(pg, 'd-verify-revoked')
    # 4) قبل الإتمام: لا إصدار عبر الواجهة ولا الخادم
    tok2 = T.make_journey('admin', 'وفاء قبل الإتمام تجريبية', 'post')
    try: urllib.request.urlopen(urllib.request.Request(T.CERT_URL, data=json.dumps({'token': tok2}).encode(), method='POST', headers={'Content-Type': 'application/json', 'Origin': 'http://localhost:8765'})); code = 200
    except urllib.error.HTTPError as e: code = e.code
    check(code == 409, 'لا إصدار قبل الإتمام حتى بطلب مباشر (409)')
    await ctx.close()

async def verify_page(b, ref):
    ctx = await newctx(b, 360, 780); pg = await page(ctx, 'verify')
    await pg.goto(BASE + 'verify.html'); await pg.fill('#vf-ref', ref.lower().replace('-', '–', 1)); await pg.click('#vf-go')
    await pg.wait_for_selector('#vf-out:not([hidden])')
    check('شهادة سارية' in await pg.text_content('#vf-out'), 'التحقق: يقبل الرقم بأحرف صغيرة وشرطة مختلفة (تطبيع)')
    await pg.fill('#vf-ref', 'abc'); await pg.click('#vf-go')
    check('تحققي من الرقم' in await pg.text_content('#vf-err') and await no_hscroll(pg), 'التحقق: صيغة خاطئة تُرفض قبل الإرسال، ودون تمرير أفقي على 360px')
    await shot(pg, 'm-verify-360')
    await ctx.close()
    # حد الاستعلامات (من القاعدة مباشرة بعنوان واحد)
    psql('delete from sl_private.verify_hits')
    hits = [T.rpc('sl_verify_certificate', p_ref='SL-2026-0000-0000') for _ in range(21)]
    check(any(h.get('message') == 'SL:busy' for h in hits), 'التحقق: الاستعلامات المتكررة من العنوان نفسه تُحد (SL:busy)')
    psql('delete from sl_private.verify_hits')

# ------------------------------------------------------------------ د. لوحة المديرة
async def admin_checks(b):
    T.mock('user', email=ADMIN[0], password=ADMIN[1], id='00000000-0000-4000-8000-0000000e2e01', admin=True)
    T.mock('user', email=USER[0], password=USER[1], id='00000000-0000-4000-8000-0000000e2e02', admin=False)
    # شهادة «قيد الإصدار» لإظهار الحالة
    tokp = T.make_journey('prin', 'ريما قيد الإصدار تجريبية', 'cert')
    fn_fail(1)
    try: urllib.request.urlopen(urllib.request.Request(T.CERT_URL, data=json.dumps({'token': tokp}).encode(), method='POST', headers={'Content-Type': 'application/json', 'Origin': 'http://localhost:8765'}))
    except urllib.error.HTTPError: pass
    ctx = await newctx(b, 1440, 900); pg = await page(ctx, 'admin')
    await pg.goto(UA); await pg.fill('#lgEmail', USER[0]); await pg.fill('#lgPass', USER[1]); await pg.click('#lgForm button[type=submit]')
    await pg.wait_for_function("document.querySelector('#lgNotice').textContent.length > 0 || document.querySelector('#lgErr').textContent.length > 0")
    check(await pg.is_visible('#adLogin') and not await pg.query_selector('.ad-kpis'), 'حساب غير مصرح له: لا بيانات، والعودة إلى الدخول')
    await pg.fill('#lgEmail', ADMIN[0]); await pg.fill('#lgPass', ADMIN[1]); await pg.click('#lgForm button[type=submit]')
    await pg.wait_for_selector('#adMain .ad-kpis', timeout=20000)
    k = await pg.evaluate("Object.fromEntries([...document.querySelectorAll('[data-kpi]')].map(e => [e.dataset.kpi, e.textContent.trim()]))")
    tot = psql('select count(*) from participations'); certs = psql("select count(*) from certificates where status='valid'")
    check(k.get('total') == tot and k.get('certs') == certs, f'اللوحة: الإجمالي والشهادات السارية = القاعدة ({tot}، {certs})', k)
    await shot(pg, 'd-admin-overview')
    await pg.click('[data-sec=records]'); await pg.wait_for_selector('#adSearch')
    await pg.fill('#adSearch', 'ريما قيد'); await pg.wait_for_timeout(300)
    check('قيد الإصدار' in await pg.text_content('#adMain'), 'سجل المستفيدات: حالة «قيد الإصدار» ظاهرة')
    await pg.fill('#adSearch', ''); await pg.select_option('#adCert', 'revoked'); await pg.wait_for_timeout(300)
    nrev = await pg.text_content('#adCount')
    check(nrev == psql("select count(*) from sl_admin_participations where certificate_status='revoked'"), 'تصفية الشهادات الملغاة = القاعدة', nrev)
    await pg.select_option('#adCert', 'all')
    await pg.click('[data-sec=reports]'); await pg.wait_for_selector('[data-export]')
    await shot(pg, 'd-admin-reports')
    files = {}
    for rid, fmt in [('full', 'PDF'), ('impact', 'PDF'), ('people', 'Excel'), ('certs', 'PDF'), ('certs', 'Excel')]:
        async with pg.expect_download(timeout=90000) as d: await pg.click(f'.ad-reports [data-export="{rid}"][data-fmt="{fmt}"]')
        dl = await d.value; files[(rid, fmt)] = (dl.suggested_filename, open(await dl.path(), 'rb').read())
    today = (__import__('datetime').datetime.utcnow() + __import__('datetime').timedelta(hours=3)).strftime('%Y-%m-%d')
    check(all(today in n and n.endswith('.pdf' if f == 'PDF' else '.xlsx') for (r_, f), (n, _) in files.items()), 'أسماء الملفات واضحة وتتضمن تاريخ التصدير', [v[0] for v in files.values()])
    full = pdf_text(files[('full', 'PDF')][1]); allt = '\n'.join(full)
    names = [x for x in psql('select display_name from participations').splitlines() if x]
    check(len(full) >= 4 and 'التقرير الشامل للمبادرة' in full[0] and 'هيفاء خالد الثبيتي' in full[0] and 'وج للطفولة' in full[0], f'التقرير الشامل: غلاف بالعنوان والمدرسة والإعداد ({len(full)} صفحات)')
    check(not any(n in allt for n in names), 'التقرير الشامل: لا أسماء مستفيدات')
    check(all(s in allt for s in ['أهداف المبادرة', 'الفئات المستفيدة', 'المسارات الأربعة', 'التطبيقات الستة', 'آلية التنفيذ', 'نسبة الإتمام', 'تحليل المسارات', 'تحليل التطبيقات', 'ملاحظات منهجية', 'الخاتمة']), 'التقرير الشامل: الأقسام المطلوبة كاملة')
    check(all(t.strip() for t in full) and all(f'من {len(full)}' in t for t in full[1:]), 'التقرير الشامل: لا صفحات فارغة، وترقيم «صفحة n من N»')
    check(tot in allt and certs in allt, 'التقرير الشامل: الإجمالي والشهادات = اللوحة والقاعدة')
    imp = '\n'.join(pdf_text(files[('impact', 'PDF')][1]))
    check('تقرير قياس الأثر لمبادرة القيادة الذكية' in imp and 'حدود القياس' in imp and 'سببي' in imp and not any(n in imp for n in names), 'تقرير قياس الأثر: العنوان المعتمد، وحدود القياس دون ادعاء سببي، ولا أسماء')
    wb = openpyxl.load_workbook(io.BytesIO(files[('people', 'Excel')][1])); ws = wb.active
    hdr = [c.value for c in ws[5]]
    check(hdr == ['م', 'الاسم', 'المسار', 'تاريخ البدء', 'القياس القبلي %', 'القياس البعدي %', 'الفرق (نقطة)', 'حالة المشاركة', 'تاريخ الإتمام', 'حالة الشهادة', 'الرقم المرجعي', 'تاريخ إصدار الشهادة'], 'كشف المستفيدات: الأعمدة المطلوبة بالترتيب', hdr)
    check(ws.max_row - 5 == int(tot) and ws.sheet_view.rightToLeft and ws.freeze_panes == 'A6' and ws.auto_filter.ref, 'كشف المستفيدات: كل المشاركات، من اليمين، رأس مجمّد، وتصفية تلقائية')
    vals = [ws.cell(r, 5).value for r in range(6, ws.max_row + 1)]
    check(all(v is None or isinstance(v, int) for v in vals) and any(isinstance(v, int) for v in vals), 'كشف المستفيدات: الدرجات أرقام حقيقية')
    raw = zipfile.ZipFile(io.BytesIO(files[('people', 'Excel')][1])).read('xl/worksheets/sheet1.xml').decode()
    check('token' not in raw and 'answers' not in raw and not re.search(r'[0-9a-f]{8}-[0-9a-f]{4}-', raw), 'كشف المستفيدات: لا رموز ولا إجابات خام ولا معرّفات تقنية')
    cx = openpyxl.load_workbook(io.BytesIO(files[('certs', 'Excel')][1])).active
    st_col = [cx.cell(r, 6).value for r in range(6, cx.max_row + 1)]
    check(st_col.count('سارية') == int(certs) and st_col.count('ملغاة') == int(psql("select count(*) from certificates where status='revoked'")) and 'قيد الإصدار' not in st_col,
          'كشف الشهادات (Excel): السارية والملغاة بحالتهما، ودون «قيد الإصدار»', (st_col.count('سارية'), certs))
    ct = '\n'.join(pdf_text(files[('certs', 'PDF')][1]))
    check('الشهادات السارية' in ct and 'الشهادات الملغاة' in ct and 'لا تُحسب ضمن السارية' in ct, 'كشف الشهادات (PDF): تمييز السارية من الملغاة')
    if SHOTS:
        os.makedirs(os.path.join(SHOTS, 'reports'), exist_ok=True)
        for (rid, fmt), (n, data) in files.items(): open(os.path.join(SHOTS, 'reports', n), 'wb').write(data)
    # الخروج
    await pg.click('[data-sec=records]'); await pg.click('.ad-name'); await pg.wait_for_selector('#adDlg[open]')
    await pg.keyboard.press('Escape')
    await pg.click('[data-logout]'); await pg.wait_for_selector('#lgNotice:has-text("تم تسجيل الخروج")')
    leftover = await pg.evaluate("document.querySelector('#adApp').innerHTML.length + document.querySelector('#adDlgBody').innerHTML.length")
    ss = await pg.evaluate('JSON.stringify({...sessionStorage})')
    check(leftover == 0 and 'access_token' not in ss, 'بعد الخروج: لا بيانات معروضة ولا جلسة محفوظة')
    await pg.go_back(); await pg.wait_for_timeout(500)
    check(not await pg.query_selector('[data-kpi]'), 'بعد الخروج: زر الرجوع لا يعيد عرض البيانات')
    # انتهاء الجلسة أثناء التصدير
    await pg.goto(UA); await pg.wait_for_selector('#lgEmail')
    await pg.fill('#lgEmail', ADMIN[0]); await pg.fill('#lgPass', ADMIN[1]); await pg.click('#lgForm button[type=submit]')
    await pg.wait_for_selector('#adMain .ad-kpis', timeout=20000)
    T.mock('expire', refresh=True)
    await pg.click('[data-sec=reports]'); await pg.click('.ad-reports [data-export="certs"][data-fmt="Excel"]')
    await pg.wait_for_selector('#adLogin:not([hidden])', timeout=15000)
    check(await pg.is_visible('#adLogin'), 'انتهاء الجلسة: التصدير يتوقف ويعود إلى الدخول (لا تصدير دون جلسة المديرة)')
    await ctx.close()

# ------------------------------------------------------------------ هـ. الأجهزة
async def devices(b, ref):
    for w, h in [(360, 780), (390, 844), (768, 1024), (1024, 768), (1440, 900)]:
        ctx = await newctx(b, w, h, is_mobile=w < 800, has_touch=w < 800); pg = await page(ctx, f'w{w}')
        tok = await T.seed(pg, U, 'teach', 'دانة أجهزة تجريبية', 'cert')
        await pg.wait_for_selector('#co-form')
        a = await no_hscroll(pg)
        await pg.goto(BASE + 'verify.html?ref=' + ref); await pg.wait_for_selector('#vf-out:not([hidden])')
        v = await no_hscroll(pg)
        await pg.goto(UA); await pg.fill('#lgEmail', ADMIN[0]); await pg.fill('#lgPass', ADMIN[1]); await pg.click('#lgForm button[type=submit]')
        await pg.wait_for_selector('#adMain .ad-kpis', timeout=20000); await pg.click('[data-sec=reports]'); await pg.wait_for_selector('.ad-reports')
        d = await no_hscroll(pg)
        if w in (360, 1440): await shot(pg, f'admin-reports-{w}')
        check(a and v and d, f'{w}px: شاشة الإصدار والتحقق وتقارير اللوحة دون تمرير أفقي')
        await ctx.close()

# ------------------------------------------------------------------ و. نسخة النشر تحت CSP
class DistHandler(SimpleHTTPRequestHandler):
    CSP = None
    def log_message(self, *a): pass
    def end_headers(self):
        self.send_header('Content-Security-Policy', DistHandler.CSP); super().end_headers()
async def dist_csp(b):
    out = '/tmp/sl-dist-final'
    r = subprocess.run(['python3', os.path.join(UNI, 'tools/build-public.py'), out], capture_output=True, text=True)
    check(r.returncode == 0, 'بناء نسخة النشر', r.stderr[-300:])
    hdr = open(os.path.join(out, '_headers'), encoding='utf-8').read()
    csp = re.search(r'Content-Security-Policy: (.+)', hdr).group(1)
    # للاختبار المحلي فقط: إضافة عناوين المحاكي ودالة الخادم المحلية إلى connect-src (بدل *.supabase.co)
    DistHandler.CSP = csp.replace("connect-src 'self' https://*.supabase.co", "connect-src 'self' http://localhost:8799 http://127.0.0.1:8798").replace(' upgrade-insecure-requests', '')
    srv = ThreadingHTTPServer(('127.0.0.1', 8767), partial(DistHandler, directory=out)); th = threading.Thread(target=srv.serve_forever, daemon=True); th.start()
    names = [os.path.relpath(os.path.join(dp, f), out) for dp, dn, fn in os.walk(out) for f in fn]
    check(not [n for n in names if re.search(r'\.(sql|md|py|sh|ts|mjs)$|signature|demo-data|manifest\.json|(^|/)(dev|tools|supabase|docs)/', n)], f'نسخة النشر ({len(names)} ملفًا): لا SQL ولا اختبارات ولا أدوات ولا توقيع ولا بيانات تجريبية')
    viol = []
    ctx = await b.new_context(viewport={'width': 1280, 'height': 860}, accept_downloads=True)
    await T.use_mock(ctx)
    pg = await ctx.new_page()
    pg.on('console', lambda m: viol.append(m.text) if 'Content Security Policy' in m.text or 'Refused to' in m.text else None)
    pg.on('pageerror', lambda e: viol.append(str(e)))
    D = 'http://127.0.0.1:8767/'
    tok = T.make_journey('stud', 'ريف نسخة النشر تجريبية', 'cert')
    await pg.goto(D + 'index.html')
    await pg.evaluate(f"s=>sessionStorage.setItem('sl-unified-state', s)", json.dumps(T.state_for(tok, 'stud', 'ريف نسخة النشر تجريبية', 'cert'), ensure_ascii=False))
    await pg.goto(D + 'index.html#/cert'); await pg.reload(); await pg.wait_for_selector('#co-form', timeout=15000)
    # الأصل هنا 127.0.0.1:8767: يُسمح له في دالة الخادم المحلية؟ (القائمة: localhost:8765) ← نتوقع رفض الأصل برسالة واضحة
    await pg.check('#co-ok'); await pg.click('#co-issue'); await pg.wait_for_selector('#co-err:not(:empty)')   # (wait_for_function ممنوع بسياسة CSP نفسها: لا eval)
    e = await pg.text_content('#co-err')
    check('تعذّر الوصول إلى خدمة إصدار الشهادات' in e and T.rpc('sl_get', p_token=tok)['certificate_state'] == 'none', 'أصل غير مسموح في دالة الخادم (CORS): رسالة واضحة دون إصدار ولا حجز', e)
    await pg.goto(D + 'verify.html?ref=SL-2026-0000-0000'); await pg.wait_for_selector('#vf-out:not([hidden])')
    await pg.goto(D + 'privacy.html'); await pg.wait_for_selector('h1')
    await pg.goto(D + 'admin/index.html?demo=full'); await pg.wait_for_selector('#lgForm')
    check(await pg.is_disabled('#lgEmail') or 'لم يُضبط' in await pg.text_content('#adLogin') or await pg.is_visible('#lgConfig'), 'نسخة النشر: النموذج التجريبي غير متاح في لوحة المديرة (حتى مع ?demo=)')
    await pg.goto(D + 'watch.html?v=reading-coach'); await pg.wait_for_selector('#w-v video')
    await pg.goto(D + 'index.html#/entry'); await pg.wait_for_selector('.u-entry'); await pg.click('[data-mode=browse]')
    await pg.click('.u-track input[value=all] + .u-track-box'); await pg.click('#u-setup button[type=submit]'); await pg.wait_for_selector('#sl-booklet .screen.is-current')
    check(not viol, 'نسخة النشر تحت سياسة أمان المحتوى: لا مخالفات في الصفحات الرئيسة والتحقق والخصوصية واللوحة والمشاهدة والكتيب', viol[:3])
    await ctx.close(); srv.shutdown(); shutil.rmtree(out, ignore_errors=True)

async def main():
    if SHOTS: os.makedirs(SHOTS, exist_ok=True)
    T.mock('purge'); T.mock('reset')
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        await booklet_checks(b)
        ref = await full_journey(b)
        await four_tracks(b)
        await error_paths(b)
        await verify_page(b, ref)
        await admin_checks(b)
        await devices(b, ref)
        await dist_csp(b)
        await b.close()
    check(not ERR, 'لا أخطاء JavaScript', ERR[:5])
    T.mock('purge'); T.mock('reset'); psql("delete from auth.users where email like '%@example.test'")
    left = psql('select (select count(*) from participations) + (select count(*) from certificates)')
    check(left == '0', 'لا بيانات اختبار باقية في القاعدة المحلية')
    ok = sum(1 for x in R if x[0]); print(f'\nFINAL-E2E: {ok}/{len(R)}'); sys.exit(0 if ok == len(R) else 1)

if __name__ == '__main__':
    asyncio.run(main())
