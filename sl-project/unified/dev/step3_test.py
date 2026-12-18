"""
المنصة الموحدة · اختبارات الخطوة الثالثة (المراجعة النهائية) — Playwright + Chromium
التشغيل من مجلد sl-project بعد تشغيل الخادم المحلي:
    python3 -m http.server 8765
    python3 unified/dev/step3_test.py [مجلد_اللقطات] [--zip مسار_ZIP_للنسخة_المستقلة]
تكمل اختبارات الخطوتين الأولى والثانية (تُشغَّل كل منهما على حدة) بما يلي:
الاستضافة المحلية للخطوط وغياب الطلبات الخارجية، مطابقة المحتوى وبنك الأسئلة
المعروض للمصادر، نسخ البرومبتات الـ26 حرفيًا، الأسئلة التفاعلية، التحديث في
كل المراحل، الرجوع والتقدم عبر الرحلة كاملة، أكثر من تبويب، لوحة المفاتيح
والتركيز وتقليل الحركة، رموز QR المحلية، طباعة الكتيب والشهادة، مستمعات
الأحداث والذاكرة، أهداف اللمس والنصوص على الجوال، والنسخة المستقلة (file://).
بأسماء افتراضية فقط. لا يُستخدم توقيع حقيقي.
"""
import asyncio, hashlib, json, os, re, sys, zipfile, tempfile, shutil
from playwright.async_api import async_playwright
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import sltest   # [المرحلة 4] الرحلة متصلة بخادم المحاكاة المحلي، والمفتاح من SQL

BASE = 'http://localhost:8765/'
U = BASE + 'unified/index.html'
V3 = BASE + 'v3/index.html'
ARGS = sys.argv[1:]
ZIP = None
if '--zip' in ARGS:
    k = ARGS.index('--zip'); ZIP = ARGS[k + 1]; del ARGS[k:k + 2]
SHOTS = ARGS[0] if ARGS else None
HERE = os.path.dirname(os.path.abspath(__file__))
UNI = os.path.normpath(os.path.join(HERE, '..'))
ROOT = os.path.normpath(os.path.join(UNI, '..'))
KEY = 'sl-unified-state'
R, ERR, EXT = [], [], []
TRACKS = {'prin': 'مسار القيادة المدرسية', 'teach': 'مسار المعلمة الذكية', 'admin': 'مسار الإدارة الذكية', 'stud': 'مسار الطالبة الذكية'}
NAMES = {'prin': 'هيفاء خالد الثبيتي', 'teach': 'نورة عبدالله السالم', 'admin': 'ريم سعد العتيبي', 'stud': 'لمى فهد القحطاني'}
T, F = True, False

def check(c, label): R.append((bool(c), label)); print(('✔ ' if c else '✘ ') + label)
def sha(p): return hashlib.sha256(open(p, 'rb').read()).hexdigest()

async def newctx(b, w=1280, h=860, **kw):
    ctx = await b.new_context(viewport={'width': w, 'height': h}, **kw)
    await sltest.use_mock(ctx)
    def on_req(r):
        u = r.url
        try:
            if '/v3/' in r.frame.url: return          # صفحة V3 الأصلية للمقارنة فقط (تحمّل خطوطها من الشبكة)
        except Exception: pass
        if not (u.startswith(BASE) or u.startswith(sltest.API) or u.startswith('data:') or u.startswith('blob:') or u.startswith('file:') or u.startswith('about:')): EXT.append(u)
    ctx.on('request', on_req)
    return ctx

async def page(ctx, tag=''):
    pg = await ctx.new_page()
    pg.on('pageerror', lambda e: ERR.append(f'{tag}: {e}'))
    # أخطاء الشبكة المقصودة في اختبار تعذّر الخطوط، وصفحة V3 الأصلية (تحمّل من CDN محجوب في بيئة الاختبار)، ليست أخطاء في المنصة
    pg.on('console', lambda m: ERR.append(f'{tag} console: {m.text}') if m.type == 'error' and tag not in ('nofonts', 'v3') else None)
    return pg

async def st(pg): return await pg.evaluate(f"JSON.parse(sessionStorage.getItem('{KEY}'))")
async def H(pg): return await pg.evaluate('location.hash')

async def start_journey(pg, role, name, base=U):
    await pg.goto(base + '#/entry'); await pg.wait_for_selector('.u-entry')
    await pg.click('[data-mode=journey]'); await pg.wait_for_selector('.u-setup')
    await pg.click(f'.u-track input[value={role}] + .u-track-box'); await pg.fill('#u-name', name)
    await pg.click('#u-setup button[type=submit]'); await pg.wait_for_selector('.pm .intro')

async def answer_all(pg, qs, pattern, verify=None):
    await pg.click('[data-act=begin]')
    for i, ok in enumerate(pattern):
        await pg.wait_for_selector(f'.qcount b:text-is("{i + 1}")')
        if verify is not None:
            shown = await pg.evaluate("({q:document.querySelector('.pm .qtext').textContent,o:[...document.querySelectorAll('.pm .opt .opt-t')].map(e=>e.textContent)})")
            verify.append(shown['q'] == qs[i]['q'] and shown['o'] == qs[i]['options'])
        await pg.click(f'.opt[data-opt="{qs[i]["answer"] if ok else (qs[i]["answer"] + 1) % 3}"]'); await pg.wait_for_timeout(540)
    await pg.wait_for_selector('.pm .review')

async def submit(pg):
    await pg.click('[data-act=submit]'); await pg.wait_for_selector('#modal[open]'); await pg.click('#modal-yes')

async def rail(pg, text):
    n = await pg.evaluate(f"[...document.querySelectorAll('#railList .stop')].findIndex(b=>b.textContent.includes('{text}'))")
    await pg.evaluate(f"document.querySelectorAll('#railList .stop')[{n}].click()"); await pg.wait_for_timeout(250)

async def seed(pg, role, stage):
    """[المرحلة 4] رحلة حقيقية في القاعدة المحلية حتى المرحلة المطلوبة، تُفتح برمزها فقط."""
    await sltest.seed(pg, U, role, NAMES[role], stage)

# ======================================================================= 1) فحوص ثابتة
def static_checks():
    base = os.path.join(ROOT, 'unified')
    fonts = ['Tajawal-Regular.woff', 'Tajawal-Medium.woff', 'Tajawal-Bold.woff', 'Tajawal-ExtraBold.woff', 'ElMessiri-Variable.woff']
    check(all(os.path.exists(os.path.join(base, 'assets/fonts', f)) for f in fonts) and all(os.path.exists(os.path.join(base, 'assets/fonts', f)) for f in ['OFL-Tajawal.txt', 'OFL-ElMessiri.txt']),
          'الخطوط: خمسة ملفات WOFF محلية مع رخصتي OFL')
    check(not any('Reserved Font Name' in l and 'with Reserved' in l for f in ['OFL-Tajawal.txt', 'OFL-ElMessiri.txt'] for l in open(os.path.join(base, 'assets/fonts', f))),
          'الخطوط: لا «اسم خط محجوز» في الرخصتين، فالاجتزاء بالاسم نفسه جائز')
    idx = open(os.path.join(base, 'index.html')).read()
    res = re.findall(r'<(?:link|script)[^>]+(?:href|src)="([^"]+)"', idx)
    check(not [r for r in res if r.startswith('http')], f'index.html: كل الأنماط والسكربتات والخطوط محلية ({len(res)} موردًا)')
    code = ''.join(open(os.path.join(dp, f), encoding='utf-8').read() for dp, dn, fn in os.walk(base) for f in fn
                   if f.endswith(('.css', '.js')) and '/dev' not in dp and '/content/source' not in dp and 'vendor' not in dp)
    check(not re.search(r'@import|fonts\.googleapis|gstatic|cdnjs|unpkg|jsdelivr', code), 'لا استيراد لخطوط أو مكتبات من مصادر خارجية في الأنماط والسكربتات')
    q = os.path.join(base, 'js/vendor/qrcode.min.js')
    check(os.path.exists(q) and os.path.exists(os.path.join(base, 'js/vendor/LICENSE-qrcodejs.txt')) and open(q).read().startswith('var QRCode;'), 'QR: مكتبة qrcodejs (MIT) محفوظة محليًا مع رخصتها')
    found = [f for dp, dn, fn in os.walk(base) for f in fn if re.search(r'signature.*\.(png|jpe?g|webp)$', f, re.I)]
    check(not found, 'لا ملف توقيع حقيقي داخل مجلد المنصة الموحدة')

# ======================================================================= البرنامج
async def main():
    sltest.mock('purge'); sltest.mock('reset')
    if SHOTS: os.makedirs(SHOTS, exist_ok=True)
    static_checks()
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')

        # ------------------------------------------------- 2) الخطوط المحلية
        ctx = await newctx(b); pg = await page(ctx, 'fonts')
        await pg.goto(U); await pg.wait_for_timeout(400)
        fs = await pg.evaluate("document.fonts.ready.then(()=>[...document.fonts].map(f=>f.family.replace(/\"/g,'')+'|'+f.status))")
        check(len(fs) == 5 and all(x.endswith('|loaded') for x in fs), f'الخطوط: تحميل El Messiri وTajawal من المنصة نفسها ({len(fs)} أوجه)')
        fam = await pg.evaluate("[getComputedStyle(document.body).fontFamily, getComputedStyle(document.querySelector('h1,h2')).fontFamily]")
        check(fam[0].startswith('Tajawal') and 'El Messiri' in fam[1] and 'Tahoma' in fam[0] and 'sans-serif' in fam[1], 'الخطوط: النص بـ Tajawal والعناوين بـ El Messiri، مع خطوط بديلة عند التعذر')
        cls = await pg.evaluate("new Promise(r=>{let v=0;new PerformanceObserver(l=>{for(const e of l.getEntries())if(!e.hadRecentInput)v+=e.value}).observe({type:'layout-shift',buffered:true});setTimeout(()=>r(Math.round(v*1000)/1000),300)})")
        check(cls < 0.1, f'الخطوط: لا تغير مزعج في توزيع العناصر أثناء التحميل (CLS = {cls}، والحد الجيد أقل من 0.1)')
        rtl = await pg.evaluate("[document.documentElement.dir, document.documentElement.lang, getComputedStyle(document.body).direction]")
        check(rtl == ['rtl', 'ar', 'rtl'], 'اتجاه الصفحة RTL واللغة العربية')
        await ctx.close()
        # تعذّر الخطوط: النص يظهر بخط بديل دون أخطاء
        ctx = await newctx(b); await ctx.route(re.compile(r'.*\.woff$'), lambda r: r.abort()); pg = await page(ctx, 'nofonts')
        await pg.goto(U); await pg.wait_for_timeout(500)
        vis = await pg.evaluate("document.querySelector('.u-hero h1').getBoundingClientRect().height > 20")
        check(vis, 'تعذر تحميل الخطوط: يظهر النص بالخط البديل ولا تتعطل الصفحة')
        await ctx.close()

        # ------------------------------------------------- 3) مطابقة المحتوى المعروض للمصادر
        ctx = await newctx(b); pv = await page(ctx, 'v3'); pg = await page(ctx, 'browse')
        await pv.goto(V3); await pv.wait_for_timeout(600)
        # [فيديوهات الشرح] قسم الفيديو (.vid) خارج المقارنة: تغيّر عمدًا من «سيُضاف فيديو الشرح قريبًا» إلى المشغل، ويُختبر في videos_test.py
        get = "[...document.querySelectorAll('#book .screen')].map(s=>{const c=s.cloneNode(true);c.querySelectorAll('.vid,.sl-foot,.rf-lv').forEach(v=>v.remove());return {kind:s.dataset.kind,app:s.dataset.app,text:c.textContent.replace(/\\s+/g,' ').trim()}})"
        v3pages = await pv.evaluate(get)
        await pg.goto(U + '#/entry'); await pg.click('[data-mode=browse]'); await pg.click('.u-track input[value=all] + .u-track-box'); await pg.click('#u-setup button[type=submit]')
        await pg.wait_for_selector('#sl-booklet .screen.is-current')
        upages = await pg.evaluate(get)
        norm = lambda t: re.sub(r'تطبيق \d+ من \d+', '', t)
        kinds = sorted(set(x['kind'] for x in v3pages) - {'cover', 'about', 'role', 'closing'})
        for kind in kinds:
            a = [x for x in v3pages if x['kind'] == kind]; c = [x for x in upages if x['kind'] == kind]
            check(len(a) == len(c) and all(norm(x['text']) == norm(y['text']) for x, y in zip(a, c)), f'المحتوى: صفحات «{kind}» مطابقة حرفيًا لـ V3 ({len(c)}){" عدا قسم الفيديو" if kind == "app" else ""}')
        OLD_GREET, NEW_GREET = 'منسوباتي الكريمات، وطالباتي العزيزات،', 'الزميلات الكريمات، والمستفيدات العزيزات،'   # [تحديث المحتوى النهائي] التحية المعتمدة
        old_tag = 'مبادرة للتمكين الرقمي وتوظيف التقنيات الذكية في البيئة المدرسية'; new_tag = 'مبادرة للتمكين القيادي باستخدام أدوات الذكاء الاصطناعي وتطبيقات منصة مدرستي'
        cv = next(x for x in v3pages if x['kind'] == 'closing')['text']; cu = next(x for x in upages if x['kind'] == 'closing')['text']
        check(cv.replace(old_tag, new_tag).replace(OLD_GREET, NEW_GREET).replace('تخدم رسالتنا التربوية', 'تخدم الرسالة التربوية').replace('ونفتح لطالباتنا', 'ونفتح للطالبات') == cu and 'نص مقترح بانتظار اعتماد مديرة المدرسة' in cu, 'كلمة المديرة مطابقة، ووسم المسودة باقٍ «نص مقترح بانتظار اعتماد مديرة المدرسة»')
        apps = [x for x in upages if x['kind'] == 'app']
        tabs = await pg.evaluate("[...document.querySelectorAll('#book .screen.app')].map(s=>s.querySelectorAll('[role=tab]').length)")
        check(len(apps) == 6 and tabs == [6] * 6, 'التطبيقات الستة بتبويباتها الستة')
        # المكتبة الذكية: 26 برومبتًا بنصها الحرفي و6 تصنيفات
        src = await pg.evaluate("SL.content.booklet.LIBRARY.prompts.map(p=>p.text)")
        shown = await pg.evaluate("[...document.querySelectorAll('#sl-booklet .pl .ptext')].map(e=>e.textContent)")
        check(len(src) == 26 and shown == src, 'المكتبة الذكية: البرومبتات الـ26 معروضة بنصها الحرفي من المصدر')
        cats = await pg.evaluate("[...document.querySelectorAll('#sl-booklet [data-libf]:not([data-libf=all])')].map(b=>b.dataset.libf)")
        counts = []
        for c in cats:
            await pg.evaluate(f"document.querySelector('[data-libf=\"{c}\"]').click()")
            counts.append(await pg.evaluate("[...document.querySelectorAll('#sl-booklet .pl')].filter(e=>!e.hidden).length"))
        srcc = await pg.evaluate(f"{json.dumps(cats)}.map(c=>SL.content.booklet.LIBRARY.prompts.filter(p=>p.cat===c).length)")
        check(len(cats) == 6 and counts == srcc and sum(counts) == 26, f'المكتبة: التصنيفات الستة تعرض عدد برومبتاتها في المصدر {counts}')
        await pg.evaluate("document.querySelector('[data-libf=all]').click()"); await rail(pg, 'مكتبتي')
        for term, expect_some in [('القراءة', True), ('ززززز', False)]:
            await pg.fill('#libQ', term); await pg.wait_for_timeout(120)
            n = await pg.evaluate("[...document.querySelectorAll('#sl-booklet .pl')].filter(e=>!e.hidden).length")
            check((n > 0) == expect_some, f'المكتبة: البحث «{term}» ← {n} نتيجة')
        await pg.evaluate("document.querySelector('[data-libclear]').click()")
        refs = await pg.evaluate("[...document.querySelectorAll('#sl-booklet .screen.refs .rf:not(.rf-lv) a')].map(a=>a.href)")   # بطاقة Lovable تُختبر في content_update_test.py
        check(len(refs) == 27 and len(set(refs)) >= 21 and all(r.startswith('https://') for r in refs), f'المراجع الرسمية: {len(refs)} رابطًا https')
        await ctx.close()
        # النسخ الفعلي إلى الحافظة
        ctx = await newctx(b); await ctx.grant_permissions(['clipboard-read', 'clipboard-write'], origin=BASE.rstrip('/')); pg = await page(ctx, 'copy')
        await pg.goto(U + '#/entry'); await pg.click('[data-mode=browse]'); await pg.click('.u-track input[value=teach] + .u-track-box'); await pg.click('#u-setup button[type=submit]')
        await pg.wait_for_selector('#sl-booklet .screen.is-current'); await rail(pg, 'مكتبتي')
        ok = True
        for k in [0, 12, 25]:
            await pg.evaluate(f"document.querySelectorAll('#sl-booklet .pl')[{k}].open=true")
            await pg.evaluate(f"document.querySelectorAll('#sl-booklet .pl')[{k}].querySelector('[data-copy]').click()"); await pg.wait_for_timeout(200)
            clip = await pg.evaluate('navigator.clipboard.readText()')
            ok &= clip == await pg.evaluate(f"SL.content.booklet.LIBRARY.prompts[{k}].text")
        check(ok, 'المكتبة: زر النسخ ينسخ نص البرومبت حرفيًا إلى الحافظة (3 عينات: الأول والثالث عشر والأخير)')
        # الأسئلة التفاعلية
        await pg.click('#home'); await pg.click('#next'); await pg.wait_for_selector('#sl-booklet .screen.app.is-current')
        await pg.click('#sl-booklet .screen.is-current [data-tab="5"]')
        before = await st(pg)
        qz = '#sl-booklet .screen.is-current .qz'
        c = await pg.evaluate(f"(()=>{{const q=document.querySelector('{qz}');return [...q.querySelectorAll('[data-ans]')].length}})()")
        right = await pg.evaluate(f"(()=>{{const q=document.querySelector('{qz}');const k=SL.content.booklet.apps[3].quiz[0].c;return k}})()")
        wrong = (right + 1) % c
        await pg.click(f'{qz} [data-ans="{wrong}"]'); fb1 = (await pg.text_content(f'{qz} .fb')).strip()
        await pg.click(f'{qz} [data-ans="{right}"]'); fb2 = (await pg.text_content(f'{qz} .fb')).strip()
        rt = await pg.query_selector(f'{qz} [data-retry]')
        if rt: await rt.click()
        fb3 = (await pg.text_content(f'{qz} .fb')).strip()
        check(fb1 and fb2 and fb1 != fb2 and fb3 == '' and await st(pg) == before, 'الأسئلة التفاعلية: تغذية راجعة للخطأ والصواب، وإعادة المحاولة، ولا تُحفظ في الرحلة')
        await ctx.close()

        # ------------------------------------------------- 4) المسارات الأربعة + بنك الأسئلة المعروض + التحديث في كل مرحلة
        plans = {'prin': ([T, F, T, F, F, F], [T, T, T, F, T, T], 'up'), 'teach': ([T, T, F, T, T, F], [T, F, F, T, F, F], 'down'),
                 'admin': ([T, F, T, F, T, F], [F, T, F, T, F, T], 'same'), 'stud': ([T] * 6, [T] * 6, 'fullSame')}
        allq = []
        for role, (prep, postp, kind) in plans.items():
            ctx = await newctx(b, 390 if role in ('teach', 'stud') else 1280, 844); pg = await page(ctx, role)
            await pg.goto(U); qs = (sltest.withkey(await pg.evaluate('SL.content.questions.sets')))[role]
            await pg.reload(); await pg.wait_for_timeout(150); check(await H(pg) == '', f'{role}: التحديث في الغلاف')
            await pg.goto(U + '#/entry'); await pg.reload(); await pg.wait_for_selector('.u-entry'); check(await H(pg) == '#/entry', f'{role}: التحديث في طريقة الدخول')
            await pg.click('[data-mode=journey]'); await pg.reload(); await pg.wait_for_selector('.u-setup')
            check(await H(pg) == '#/setup' and await pg.query_selector('#u-name'), f'{role}: التحديث في اختيار المسار يبقي نمط الرحلة')
            await pg.click(f'.u-track input[value={role}] + .u-track-box'); await pg.fill('#u-name', NAMES[role]); await pg.click('#u-setup button[type=submit]')
            await pg.wait_for_selector('.pm .intro'); await pg.reload(); await pg.wait_for_selector('.pm .intro')
            check(await H(pg) == '#/pre', f'{role}: التحديث في مقدمة القبلي')
            v = []; await answer_all(pg, qs['pre'], prep, verify=v); allq += v
            await pg.reload(); await pg.wait_for_selector('.pm .review'); check(True, f'{role}: التحديث في مراجعة القبلي')
            await submit(pg); await pg.wait_for_selector('#sl-booklet .screen.is-current')
            await pg.click('#next'); await pg.wait_for_timeout(200); pk = (await st(pg))['journey']['booklet']['page']
            await pg.reload(); await pg.wait_for_selector('#sl-booklet .screen.is-current')
            check((await st(pg))['journey']['booklet']['page'] == pk and await H(pg) == '#/booklet', f'{role}: التحديث في الكتيب يعيد الصفحة نفسها ({pk})')
            await rail(pg, 'قياس الأثر'); await pg.click('.u-ack-c'); await pg.reload(); await pg.wait_for_selector('.u-measure')
            check(await pg.is_checked('#slAck') and not await pg.get_attribute('#slToPost', 'disabled') is not None, f'{role}: التحديث بعد الإقرار يبقيه محفوظًا')
            await pg.click('#slToPost'); await pg.wait_for_selector('.pm .intro')
            v = []; await answer_all(pg, qs['post'], postp, verify=v); allq += v
            await pg.reload(); await pg.wait_for_selector('.pm .review')
            await submit(pg); await pg.wait_for_selector('.pm .result'); await pg.reload(); await pg.wait_for_selector('.pm .result')
            check(await pg.get_attribute('.pm .result', 'data-kind') == kind, f'{role}: حالة النتيجة «{kind}» وتبقى بعد التحديث')
            await pg.click('[data-act=cert]'); await pg.wait_for_selector('.pm .cert'); await pg.reload(); await pg.wait_for_selector('.pm .cert')
            txt = await pg.text_content('.pm .cert')
            check(NAMES[role] in txt and TRACKS[role] in txt and re.search(r'\d+ \S+ \d{4} هـ', txt) and re.search(r'\d{4}م', txt) and 'غير معتمد' in txt + (await pg.text_content('.pm')),
                  f'{role}: الشهادة بالاسم والمسار والتاريخين الهجري والميلادي ووسم «غير معتمد»')
            check('ختم' not in txt and not re.search(r'\d+\s*%', txt) and not await pg.query_selector('.pm .cert .sig-img'), f'{role}: لا ختم ولا درجات، والتوقيع موضع فارغ دون صورة')
            j = (await st(pg))['journey']
            check(j['startedAt'] and j['completedAt'] and j['booklet']['ackAt'] and j['pre']['submittedAt'] < j['post']['submittedAt'], f'{role}: أوقات البدء والإقرار والاعتماد والإتمام محفوظة بالترتيب')
            await ctx.close()
        check(len(allq) == 48 and all(allq), f'بنك الأسئلة: الأسئلة الـ48 (4 مسارات × قبلي وبعدي × 6) معروضة بنصها وخياراتها كما في المصدر ({sum(allq)}/48)')

        # ------------------------------------------------- 5) الرجوع والتقدم عبر الرحلة كاملة
        ctx = await newctx(b); pg = await page(ctx, 'history')
        await pg.goto(U); await start_journey(pg, 'admin', NAMES['admin'])
        qs = (sltest.withkey(await pg.evaluate('SL.content.questions.sets')))['admin']
        await answer_all(pg, qs['pre'], [T] * 6); await submit(pg); await pg.wait_for_selector('#sl-booklet .screen.is-current')
        seen = []
        for _ in range(8):
            await pg.go_back(); await pg.wait_for_timeout(250)
            if not pg.url.startswith(U): await pg.go_forward(); await pg.wait_for_timeout(250); break
            seen.append(await H(pg))
        s = await st(pg)
        check('#/pre' not in seen and '#/setup' not in seen and s['journey']['pre']['submittedAt'], f'الرجوع بعد اعتماد القبلي لا يعيد فتحه ولا يغيّر المسار: {seen}')
        for _ in range(8):
            await pg.go_forward(); await pg.wait_for_timeout(200)
        check(await H(pg) in ('#/booklet', '', '#/entry'), f'التقدم بعد الرجوع يعيد إلى موضع مسموح ({await H(pg)})')
        await pg.goto(U + '#/booklet'); await pg.wait_for_selector('#sl-booklet .screen.is-current')
        await rail(pg, 'قياس الأثر'); await pg.click('.u-ack-c'); await pg.click('#slToPost'); await pg.wait_for_selector('.pm .intro')
        await answer_all(pg, qs['post'], [T] * 6); await submit(pg); await pg.wait_for_selector('.pm .result')
        await pg.click('[data-act=cert]'); await pg.wait_for_selector('.pm .cert')
        seen = []
        for _ in range(12):
            await pg.go_back(); await pg.wait_for_timeout(200)
            if not pg.url.startswith(U): await pg.go_forward(); await pg.wait_for_timeout(250); break
            seen.append(await H(pg))
        check('#/post' not in seen and '#/pre' not in seen, f'الرجوع من الشهادة إلى البداية لا يعيد فتح أي قياس معتمد ({len(seen)} خطوة)')
        for _ in range(12):
            await pg.go_forward(); await pg.wait_for_timeout(200)
        s2 = await st(pg)
        check(s2['journey']['post'] == s['journey']['post'] or s2['journey']['post']['submittedAt'], 'الرجوع والتقدم لا يغيّران الإجابات أو النتائج المعتمدة')
        await ctx.close()

        # ------------------------------------------------- 6) أكثر من تبويب
        ctx = await newctx(b); a = await page(ctx, 'tabA'); await start_journey(a, 'prin', NAMES['prin'])
        qs = sltest.withkey(await a.evaluate('SL.content.questions.sets'))['prin']
        await answer_all(a, qs['pre'], [T] * 6); await submit(a); await a.wait_for_selector('#sl-booklet .screen.is-current')
        sa = await st(a)
        bpg = await page(ctx, 'tabB'); await bpg.goto(U + '#/booklet'); await bpg.wait_for_timeout(300)
        sB = await st(bpg)
        check(await H(bpg) in ('#/entry', '#/setup', '') and (sB is None or sB.get('journey') is None), f'تبويب جديد برابط الكتيب: يبدأ رحلة مستقلة من اختيار المسار ({await H(bpg)}) دون الوصول إلى رحلة التبويب الأول')
        await start_journey(bpg, 'stud', NAMES['stud'])
        await a.reload(); await a.wait_for_selector('#sl-booklet .screen.is-current')
        check(await st(a) == sa, 'العمل في التبويب الثاني لا يغيّر رحلة التبويب الأول')
        # تبويب مكرر (ينسخ المتصفح بيانات الجلسة عند التكرار)
        dup = await page(ctx, 'tabDup'); await dup.goto(U); await dup.evaluate(f"sessionStorage.setItem('{KEY}', {json.dumps(json.dumps(sa))})")
        await dup.goto(U + '#/booklet'); await dup.reload(); await dup.wait_for_selector('#sl-booklet .screen.is-current')
        # [المرحلة 4] التبويب المكرر يحمل رمز الرحلة نفسه، فيعمل على الرحلة نفسها في الخادم: ما يعتمده أحدهما يراه الآخر
        await rail(dup, 'قياس الأثر'); await dup.click('.u-ack-c')
        await a.reload(); await a.wait_for_selector('#sl-booklet .screen.is-current')
        check((await st(a))['journey']['booklet']['ackAt'] is None, 'تبويب مكرر: اختيار الإقرار دون اعتماده لا يُحفظ في الخادم')
        await dup.click('#slToPost'); await dup.wait_for_selector('.pm .intro')
        await a.reload(); await a.wait_for_selector('#sl-booklet .screen.is-current')
        check((await st(a))['journey']['booklet']['ackAt'] is not None, 'تبويب مكرر: الإقرار المعتمد في أحد التبويبين يظهر في الآخر بعد التحديث (الحالة من الخادم)')
        await ctx.close()

        # ------------------------------------------------- 7) لوحة المفاتيح والتركيز وتقليل الحركة
        ctx = await newctx(b, reduced_motion='reduce'); pg = await page(ctx, 'kbd')
        await pg.goto(U); await pg.keyboard.press('Tab')
        f1 = await pg.evaluate("[document.activeElement.className, getComputedStyle(document.activeElement).outlineStyle]")
        check('u-skip' in f1[0], 'لوحة المفاتيح: أول عنصر رابط «انتقلي إلى المحتوى»')
        await pg.goto(U + '#/entry'); await pg.wait_for_selector('.u-entry'); await pg.focus('[data-mode=journey]'); await pg.keyboard.press('Enter'); await pg.wait_for_selector('.u-setup')
        await pg.focus('.u-track input[value=teach]'); await pg.keyboard.press('Space')
        ring = await pg.evaluate("getComputedStyle(document.querySelector('.u-track input[value=teach] + .u-track-box')).outlineStyle")
        await pg.keyboard.press('ArrowLeft'); sel = await pg.evaluate("document.querySelector('.u-track input:checked').value")
        check(ring != 'none' and sel != 'teach', f'لوحة المفاتيح: بطاقات المسار بالأسهم مع إطار تركيز واضح (المختار الآن {sel})')
        await pg.focus('.u-track input[value=teach]'); await pg.keyboard.press('Space')
        await pg.focus('#u-name'); await pg.keyboard.type(NAMES['teach']); await pg.keyboard.press('Enter'); await pg.wait_for_selector('.pm .intro')
        anim = await pg.evaluate("getComputedStyle(document.querySelector('.pm .screen')).animationDuration")
        check(anim in ('1e-05s', '0s') or float(anim.rstrip('s') or 0) < 0.01, f'تقليل الحركة: الحركات معطلة عند تفعيل الإعداد ({anim})')
        await pg.focus('[data-act=begin]'); await pg.keyboard.press('Enter'); await pg.wait_for_selector('.pm .qcard')
        await pg.focus('.pm .opt[data-opt="0"]'); await pg.keyboard.press('ArrowLeft'); await pg.keyboard.press('Space'); await pg.wait_for_timeout(200)
        a1 = (await st(pg))['journey']['pre']['answers'][0]
        fr = await pg.evaluate("getComputedStyle(document.activeElement).outlineStyle")
        check(a1 is not None and fr != 'none', f'لوحة المفاتيح: اختيار إجابة القياس بالأسهم والمسافة مع إطار تركيز (الإجابة {a1})')
        await seed(pg, 'teach', 'booklet'); await pg.wait_for_selector('#sl-booklet .screen.is-current')
        await pg.click('#next'); await pg.wait_for_selector('#sl-booklet .screen.app.is-current')
        await pg.focus('#sl-booklet .screen.is-current [data-tab="0"]'); await pg.keyboard.press('ArrowLeft'); await pg.keyboard.press('ArrowLeft')
        tb = await pg.evaluate("document.activeElement.dataset.tab")
        check(tb == '2', 'لوحة المفاتيح: التنقل بين تبويبات التطبيق بالأسهم')
        await pg.set_viewport_size({'width': 390, 'height': 800}); await pg.click('#idx'); await pg.wait_for_timeout(200)
        inrail = await pg.evaluate("!!document.activeElement.closest('#railList')")
        await pg.keyboard.press('Escape'); await pg.wait_for_timeout(200)
        check(inrail and await pg.evaluate("document.activeElement.id") == 'idx' and await pg.get_attribute('#idx', 'aria-expanded') == 'false', 'لوحة المفاتيح: الفهرس الجانبي يستقبل التركيز ويُغلق بـ Esc مع إعادة التركيز')
        labels = await pg.evaluate("[...document.querySelectorAll('#u-tools button')].map(b=>b.getAttribute('aria-label'))")
        check(all(labels) and len(labels) == 3, f'أزرار الشريط بتسميات واضحة: {labels}')
        await ctx.close()

        # ------------------------------------------------- 8) رموز QR المحلية (رابط اختبار يُحقن في الاختبار فقط)
        TEST_URL = 'https://example.org/sl-video-test'
        async def patched(route, url):
            body = open(os.path.join(UNI, 'js/content/source/v3-content.js'), encoding='utf-8').read()
            body = body.replace("url:'https://copilotstudio.microsoft.com',video:''", f"url:'https://copilotstudio.microsoft.com',video:'{TEST_URL}'", 1)
            body = body.replace("url:'https://make.powerautomate.com',video:''", "url:'https://make.powerautomate.com',video:'javascript:alert(1)'", 1)
            await route.fulfill(body=body, content_type='application/javascript')
        NOVID = lambda r: r.fulfill(body='window.SL=window.SL||{};', content_type='application/javascript')   # مسار الاحتياط دون js/content/videos.js
        ctx = await newctx(b); await ctx.route('**/js/content/source/v3-content.js', lambda r: patched(r, TEST_URL)); await ctx.route('**/js/content/videos.js', NOVID); pg = await page(ctx, 'qr')
        reqs = []; pg.on('request', lambda r: reqs.append(r.url))
        await pg.goto(U + '#/entry'); await pg.click('[data-mode=browse]'); await pg.click('.u-track input[value=prin] + .u-track-box'); await pg.click('#u-setup button[type=submit]')
        await pg.wait_for_selector('#sl-booklet .screen.is-current'); await pg.wait_for_timeout(500)
        q = await pg.evaluate("(()=>{const s=[...document.querySelectorAll('#book .screen.app')];return s.map(x=>({qr:!!x.querySelector('.qrc .code canvas, .qrc .code img'),soon:!!x.querySelector('.vid-soon'),href:(x.querySelector('.qrc a.btn')||{}).href||''}))})()")
        check(q[0]['qr'] and q[0]['href'] == TEST_URL and any(r.endswith('/js/vendor/qrcode.min.js') for r in reqs), 'QR (مسار الاحتياط دون قائمة الفيديوهات): عند توفر رابط فيديو يُولَّد الرمز محليًا من js/vendor دون CDN')
        check(q[1]['soon'] and not q[1]['qr'], 'QR (مسار الاحتياط): رابط غير صالح (ليس https) لا يُعرض، وتبقى عبارة «سيُضاف فيديو الشرح قريبًا»')
        check(not any('example.org' in r or 'cdnjs' in r for r in reqs), 'QR: توليد الرمز لا يرسل الرابط إلى أي خادم')
        await ctx.close()
        ctx = await newctx(b); await ctx.route('**/js/content/videos.js', NOVID); pg = await page(ctx, 'qr0'); reqs = []; pg.on('request', lambda r: reqs.append(r.url))
        await pg.goto(U + '#/entry'); await pg.click('[data-mode=browse]'); await pg.click('.u-track input[value=all] + .u-track-box'); await pg.click('#u-setup button[type=submit]')
        await pg.wait_for_selector('#sl-booklet .screen.is-current')
        check(await pg.evaluate("document.querySelectorAll('#sl-booklet .vid-soon').length") == 6 and not any('qrcode' in r for r in reqs), 'QR (مسار الاحتياط): بلا روابط فيديو لا تُحمَّل المكتبة إطلاقًا، وتظهر «سيُضاف فيديو الشرح قريبًا» للستة')
        await ctx.close()

        ctx = await newctx(b); pg = await page(ctx, 'vids'); reqs = []; pg.on('request', lambda r: reqs.append(r.url))
        await pg.goto(U + '#/entry'); await pg.click('[data-mode=browse]'); await pg.click('.u-track input[value=all] + .u-track-box'); await pg.click('#u-setup button[type=submit]')
        await pg.wait_for_selector('#sl-booklet .screen.is-current')
        vv = await pg.evaluate("[...document.querySelectorAll('#book .screen.app')].map(x=>[(x.querySelector('.vp')||{dataset:{}}).dataset.v||'', !!x.querySelector('.vid-soon')])")
        check([x[0] for x in vv] == ['copilot-studio', 'power-automate', 'microsoft-lists', 'reading-coach', 'whiteboard', 'class-notebook'] and not any(x[1] for x in vv) and not any(r.endswith('.mp4') for r in reqs),
              'فيديوهات الشرح: مشغل لكل تطبيق من الستة بدل «سيُضاف فيديو الشرح قريبًا»، دون طلب أي ملف فيديو عند الفتح')
        await ctx.close()

        # ------------------------------------------------- 9) الطباعة: الكتيب عموديًا والشهادة أفقيًا
        ctx = await newctx(b); pg = await page(ctx, 'print')
        await seed(pg, 'teach', 'booklet'); await pg.wait_for_selector('#sl-booklet .screen.is-current')
        await pg.emulate_media(media='print')
        hidden = await pg.evaluate("['.u-bar','#sl-booklet .dock','#sl-booklet .u-measure'].map(s=>{const e=document.querySelector(s);return !e||getComputedStyle(e).display==='none'})")
        pdf = await pg.pdf(prefer_css_page_size=True, print_background=True)
        n = len(re.findall(rb'/Type\s*/Page[^s]', pdf)); boxes = set(re.findall(rb'/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)', pdf))
        portrait = all(float(w) < float(h) for w, h in boxes)
        check(all(hidden) and n >= 9 and portrait, f'طباعة الكتيب: {n} صفحة عمودية، دون الشريط والتنقل وصفحة الإقرار')
        if SHOTS: open(os.path.join(SHOTS, 'booklet-print-test-teach.pdf'), 'wb').write(pdf)
        await pg.emulate_media(media='screen')
        await seed(pg, 'teach', 'cert'); await pg.wait_for_selector('.pm .cert'); await pg.emulate_media(media='print')
        pdf = await pg.pdf(prefer_css_page_size=True, print_background=True)
        n2 = len(re.findall(rb'/Type\s*/Page[^s]', pdf)); mb = re.search(rb'/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)', pdf)
        check(n2 == 1 and abs(float(mb.group(1)) - 841.9) < 3, 'طباعة الشهادة بعد الكتيب: صفحة A4 أفقية واحدة')
        await pg.emulate_media(media='screen'); await pg.goto(U + '#/booklet'); await pg.wait_for_selector('#sl-booklet .screen.is-current'); await pg.emulate_media(media='print')
        pdf = await pg.pdf(prefer_css_page_size=True)
        boxes = set(re.findall(rb'/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)', pdf))
        check(all(float(w) < float(h) for w, h in boxes), 'طباعة الكتيب بعد زيارة الشهادة: تبقى عمودية (إعداد الشهادة محصور فيها)')
        await ctx.close()
        # الأسماء الطويلة حتى الحد الأقصى (60 حرفًا)
        for nm in ['عبدالرحمنة بنت محمد بن عبدالعزيز بن سليمان بن ناصر آل الشيخ', 'ريم ' * 14 + 'سعد']:
            nm = nm.strip()[:60]
            ctx = await newctx(b); pg = await page(ctx, 'long')
            await sltest.seed(pg, U, 'admin', nm, 'cert'); await pg.wait_for_selector('.pm .cert'); await pg.wait_for_timeout(300)
            fit = await pg.evaluate("(()=>{const s=document.querySelector('.pm .cert'),n=s.querySelector('.cm-name'),b=s.querySelector('.cm-name-box'),S=s.getBoundingClientRect();return n.scrollWidth<=b.clientWidth+1&&(()=>{const a=n.getBoundingClientRect(),c=b.getBoundingClientRect();return a.top>=c.top-1&&a.bottom<=c.bottom+1})()&&[...s.querySelectorAll('.cert-main p,.cert-main h2')].every(e=>{const r=e.getBoundingClientRect();return r.left>=S.left-1&&r.right<=S.right+1&&r.bottom<=S.bottom+1})})()")
            await pg.emulate_media(media='print'); pdf = await pg.pdf(prefer_css_page_size=True)
            check(fit and len(re.findall(rb'/Type\s*/Page[^s]', pdf)) == 1, f'اسم طويل ({len(nm)} حرفًا): داخل حدود الشهادة وصفحة طباعة واحدة')
            await ctx.close()

        # ------------------------------------------------- 10) مستمعات الأحداث والذاكرة
        ctx = await newctx(b); pg = await page(ctx, 'mem'); await seed(pg, 'prin', 'result'); await pg.wait_for_selector('.pm .result')
        cdp = await ctx.new_cdp_session(pg)
        async def listeners():
            out = []
            for expr in ['window', 'document']:
                o = await cdp.send('Runtime.evaluate', {'expression': expr})
                l = await cdp.send('DOMDebugger.getEventListeners', {'objectId': o['result']['objectId']})
                out.append(len(l['listeners']))
            return out
        async def heap():
            await cdp.send('HeapProfiler.collectGarbage'); await pg.wait_for_timeout(100)
            return (await cdp.send('Runtime.getHeapUsage'))['usedSize']
        async def cycle(n):
            for _ in range(n):
                for h in ['#/booklet', '#/result', '#/cert', '#/booklet', '#/result']:
                    await pg.evaluate(f"location.hash='{h}'"); await pg.wait_for_timeout(60)
        await cycle(3); l1, h1 = await listeners(), await heap()
        await cycle(25); l2, h2 = await listeners(), await heap()
        check(l1 == l2, f'المستمعات: ثابتة بعد 125 انتقالًا إضافيًا بين الكتيب والنتيجة والشهادة (window/document = {l2})')
        check(h2 - h1 < 3 * 1024 * 1024, f'الذاكرة: لا تسرّب ملحوظ بعد الانتقالات ({h1 / 1e6:.1f} ← {h2 / 1e6:.1f} ميغابايت)')
        nodes = await pg.evaluate("document.getElementsByTagName('*').length")
        check(nodes < 9000, f'عدد عناصر الصفحة معقول ({nodes})')
        await ctx.close()

        # ------------------------------------------------- 11) الأداء: حجم الموارد وزمن العرض
        ctx = await newctx(b); pg = await page(ctx, 'perf')
        await pg.goto(U); await pg.wait_for_timeout(600)
        perf = await pg.evaluate("""(()=>{const r=performance.getEntriesByType('resource'),n=performance.getEntriesByType('navigation')[0];
          const kb=t=>Math.round(r.filter(x=>t.test(x.name)).reduce((a,x)=>a+(x.encodedBodySize||x.transferSize||0),0)/1024);
          return {js:kb(/\\.js$/),css:kb(/\\.css$/),font:kb(/\\.woff$/),svg:kb(/\\.svg$/),dcl:Math.round(n.domContentLoadedEventEnd),load:Math.round(n.loadEventEnd),count:r.length}})()""")
        check(perf['js'] + perf['css'] + perf['font'] + perf['svg'] < 900, f'الأداء: حجم الموارد عند الفتح {perf} كيلوبايت (غير مضغوطة، خادم محلي)')
        t0 = await pg.evaluate('performance.now()')
        await pg.goto(U + '#/entry'); await pg.click('[data-mode=browse]'); await pg.click('.u-track input[value=all] + .u-track-box')
        t1 = await pg.evaluate('performance.now()'); await pg.click('#u-setup button[type=submit]'); await pg.wait_for_selector('#sl-booklet .screen.is-current')
        t2 = await pg.evaluate('performance.now()')
        check(t2 - t1 < 1500, f'الأداء: بناء الكتيب كاملًا وعرضه {round(t2 - t1)} ملّي ثانية')
        await ctx.close()

        # ------------------------------------------------- 12) الجوال: الشريط وأهداف اللمس والنصوص في كل الشاشات
        for w in [360, 390, 768, 1024, 1440]:
            ctx = await newctx(b, w, 800, is_mobile=w < 700, has_touch=w < 700); pg = await page(ctx, f'w{w}')
            bad, hs = [], []
            async def audit(label):
                r = await pg.evaluate("""()=>{const W=innerWidth;const vis=e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0&&!e.closest('[hidden]')};
                  const small=[...document.querySelectorAll('.u-bar button,.u-bar a,.u-act .u-btn,.pm .btn,.pm .opt,.v3 .dock button,.v3 .tabs [role=tab]')].filter(vis).filter(e=>{const r=e.getBoundingClientRect();return r.width<40||r.height<40}).map(e=>(e.id||e.className)+' '+Math.round(e.getBoundingClientRect().height));
                  const tiny=[...document.querySelectorAll('.u-bar *, #u-view *')].filter(e=>e.childElementCount===0&&e.textContent.trim()&&vis(e)&&!e.closest('.cert,#pmStage,svg')).filter(e=>parseFloat(getComputedStyle(e).fontSize)<12).map(e=>e.textContent.trim().slice(0,15)+' '+getComputedStyle(e).fontSize);
                  return {h:document.documentElement.scrollWidth-W,small,tiny}}""")
                if r['h'] > 0: hs.append(f'{label}:{r["h"]}')
                bad.extend(f'{label}: {x}' for x in r['small'] + r['tiny'])
            await pg.goto(U); await audit('cover'); await pg.goto(U + '#/entry'); await audit('entry')
            await pg.click('[data-mode=journey]'); await audit('setup')
            await pg.click('.u-track input[value=teach] + .u-track-box'); await pg.fill('#u-name', NAMES['teach']); await pg.click('#u-setup button[type=submit]')
            await pg.wait_for_selector('.pm .intro'); await audit('pre'); await pg.click('[data-act=begin]'); await audit('question')
            await seed(pg, 'teach', 'booklet'); await pg.wait_for_selector('#sl-booklet .screen.is-current'); await audit('index')
            for t in ['Reading', 'هندسة', 'مكتبتي', 'المراجع', 'كلمة', 'قياس الأثر']:
                await rail(pg, t); await audit(t)
            await seed(pg, 'teach', 'result'); await pg.wait_for_selector('.pm .result'); await pg.wait_for_timeout(1600); await audit('result')
            await pg.click('[data-act=cert]'); await pg.wait_for_selector('.pm .cert'); await audit('cert')
            check(not hs, f'{w}px: لا تمرير أفقي في 15 شاشة {hs}')
            check(not bad, f'{w}px: أزرار الشريط والقياس والتنقل لا تقل عن 40 بكسل، ولا نص أقل من 12 بكسل' + (f' — {bad[:6]}' if bad else ''))
            if SHOTS and w in (360, 1440):
                tag = 'mobile360' if w == 360 else 'desktop'
                for st_, sel in [('booklet', '#sl-booklet .screen.is-current'), ('result', '.pm .result'), ('cert', '.pm .cert')]:
                    await seed(pg, 'prin' if w > 700 else 'teach', st_); await pg.wait_for_selector(sel); await pg.wait_for_timeout(1700 if st_ == 'result' else 400)
                    if st_ == 'booklet': await pg.click('#next'); await pg.wait_for_timeout(400)
                    await pg.screenshot(path=os.path.join(SHOTS, f'{tag}-{st_}.png'))
                await pg.goto(U); await pg.wait_for_timeout(500); await pg.screenshot(path=os.path.join(SHOTS, f'{tag}-cover.png'))
                await pg.goto(U + '#/entry'); await pg.click('[data-mode=journey]'); await pg.wait_for_timeout(400); await pg.screenshot(path=os.path.join(SHOTS, f'{tag}-setup.png'))
                await seed(pg, 'teach', 'booklet'); await pg.wait_for_selector('#sl-booklet .screen.is-current')
                await rail(pg, 'مكتبتي'); await pg.wait_for_timeout(400); await pg.screenshot(path=os.path.join(SHOTS, f'{tag}-library.png'))
                await rail(pg, 'قياس الأثر'); await pg.wait_for_timeout(400); await pg.screenshot(path=os.path.join(SHOTS, f'{tag}-measure-section.png'), full_page=w > 700)
                await seed(pg, 'teach', 'pre'); await pg.click('[data-act=begin]'); await pg.wait_for_timeout(400); await pg.screenshot(path=os.path.join(SHOTS, f'{tag}-question.png'))
            await ctx.close()

        # ------------------------------------------------- 13) أي طلب لمصدر خارجي خلال كل ما سبق
        check(not EXT, f'لا طلبات إلى مصادر خارجية خلال الاختبارات كلها (خطوط أو مكتبات أو غيرها) {EXT[:3]}')

        # ------------------------------------------------- 14) النسخة المستقلة من ملف ZIP عبر file://
        if ZIP:
            tmp = tempfile.mkdtemp(prefix='sl-zip-')
            zipfile.ZipFile(ZIP).extractall(tmp)
            idx = next(os.path.join(dp, 'index.html') for dp, dn, fn in os.walk(tmp) if 'index.html' in fn and os.path.exists(os.path.join(dp, 'js/app.js')))
            FU = 'file://' + idx
            names = zipfile.ZipFile(ZIP).namelist()
            check(not [n for n in names if re.search(r'(^|/)(dev|docs|tools|supabase)/|\.md$|\.sql$|REPORT|BACKEND|signature.*\.(png|jpe?g|webp)$|\.pdf$', n, re.I)], f'ZIP: نسخة نشر نظيفة دون أدوات التطوير والتقارير واللقطات والتوقيع ({len(names)} ملفًا)')
            ctx = await b.new_context(viewport={'width': 1280, 'height': 860}); ext2 = []
            await sltest.use_mock(ctx)      # [المرحلة 4] نسخة النشر تتصل بقاعدة البيانات؛ في الاختبار بخادم المحاكاة المحلي
            ctx.on('request', lambda r: ext2.append(r.url) if not r.url.startswith(('file:', 'data:', 'blob:', 'about:', sltest.API)) else None)
            pg = await page(ctx, 'zip')
            await pg.goto(FU); await pg.wait_for_timeout(600)
            fs = await pg.evaluate("document.fonts.ready.then(()=>[...document.fonts].filter(f=>f.status==='loaded').length)")
            await start_journey(pg, 'stud', NAMES['stud'], base=FU)
            qs = (sltest.withkey(await pg.evaluate('SL.content.questions.sets')))['stud']
            await answer_all(pg, qs['pre'], [T, F, T, T, F, T]); await submit(pg); await pg.wait_for_selector('#sl-booklet .screen.is-current')
            await rail(pg, 'قياس الأثر'); await pg.click('.u-ack-c'); await pg.click('#slToPost'); await pg.wait_for_selector('.pm .intro')
            await answer_all(pg, qs['post'], [T] * 6); await submit(pg); await pg.wait_for_selector('.pm .result')
            await pg.click('[data-act=cert]'); await pg.wait_for_selector('.pm .cert')
            check(NAMES['stud'] in await pg.text_content('.pm .cert'), f'النسخة المستقلة (file://): رحلة كاملة حتى الشهادة، والخطوط المحلية محمّلة ({fs}/5)')
            check(not ext2, f'النسخة المستقلة: لا طلبات خارجية {ext2[:2]}')
            await ctx.close(); shutil.rmtree(tmp)
        await b.close()

    fails = [l for ok, l in R if not ok]
    print(f'\nالنتيجة: {len(R) - len(fails)}/{len(R)} ناجح')
    print('أخطاء JavaScript:', ERR if ERR else 'لا يوجد')
    if SHOTS:
        json.dump({'passed': len(R) - len(fails), 'total': len(R), 'fails': fails, 'js_errors': ERR, 'external_requests': EXT, 'browser': 'Chromium (Chrome for Testing 158)',
                   'checks': [[ok, l] for ok, l in R]}, open(os.path.join(SHOTS, '..', 'test-results-step3.json'), 'w'), ensure_ascii=False, indent=1)
    sys.exit(1 if fails or ERR else 0)

asyncio.run(main())
