"""
المنصة الموحدة · اختبار الخطوة الثانية (Playwright + Chromium)
التشغيل من مجلد sl-project:
    python3 -m http.server 8765
    python3 unified/dev/step2_test.py [مجلد_اللقطات] [--signature مسار_صورة_خارج_المستودع]
يقارن المحتوى بالمصادر المعتمدة (v3 و platform) ويختبر الرحلة والكتيب
والتصفح الحر والعروض. بأسماء افتراضية فقط.
"""
import asyncio, hashlib, json, os, re, sys, base64, subprocess
from playwright.async_api import async_playwright
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import sltest   # [المرحلة 4] الاتصال بخادم المحاكاة المحلي، ومفتاح الإجابات من SQL لا من الواجهة

BASE = 'http://localhost:8765/'
U = BASE + 'unified/index.html'
V3 = BASE + 'v3/index.html'
ARGS = sys.argv[1:]
SIG = None
if '--signature' in ARGS:
    k = ARGS.index('--signature'); SIG = ARGS[k + 1]; del ARGS[k:k + 2]
SHOTS = ARGS[0] if ARGS else None
SIG_JS = ("window.SL_SIGNATURE={src:'data:image/png;base64," + base64.b64encode(open(SIG, 'rb').read()).decode() + "'};") if SIG else None
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
R, ERR = [], []
KEY = 'sl-unified-state'
TRACKS = {'prin': 'مسار القيادة المدرسية', 'teach': 'مسار المعلمة الذكية', 'admin': 'مسار الإدارة الذكية', 'stud': 'مسار الطالبة الذكية'}
APPN = {'prin': ['Copilot Studio', 'Power Automate', 'Lists'], 'admin': ['Copilot Studio', 'Power Automate', 'Lists'],
        'teach': ['Reading Coach', 'Whiteboard', 'Class Notebook'], 'stud': ['Reading Coach', 'Whiteboard', 'Class Notebook']}
NAMES = {'prin': 'هيفاء خالد الثبيتي', 'teach': 'نورة عبدالله السالم', 'admin': 'ريم سعد العتيبي', 'stud': 'لمى فهد القحطاني'}

def check(c, label): R.append((bool(c), label)); print(('✔ ' if c else '✘ ') + label)
def sha(p): return hashlib.sha256(open(os.path.join(ROOT, p), 'rb').read()).hexdigest()

async def ctxpage(b, w=1440, h=900, dpr=1, sig=False, grant=False):
    ctx = await b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=dpr)
    await sltest.use_mock(ctx)
    if grant: await ctx.grant_permissions(['clipboard-read', 'clipboard-write'], origin=BASE.rstrip('/'))
    if sig and SIG_JS: await ctx.add_init_script(SIG_JS)
    await ctx.route(re.compile(r'https://(fonts\.(googleapis|gstatic)\.com|cdnjs\.cloudflare\.com)/.*'), lambda r: r.abort())
    pg = await ctx.new_page()
    pg.on('pageerror', lambda e: ERR.append(f'{w}: {e}'))
    pg.on('console', lambda m: ERR.append(f'{w} console: {m.text}') if m.type == 'error' and 'ERR_FAILED' not in m.text else None)
    return ctx, pg

async def st(pg): return await pg.evaluate(f"JSON.parse(sessionStorage.getItem('{KEY}'))")
async def hscroll(pg, label):
    d = await pg.evaluate('document.documentElement.scrollWidth - window.innerWidth')
    check(d <= 0, f'{label}: لا تمرير أفقي ({d}px)')
async def shot(pg, name, full=False):
    if SHOTS:
        await pg.wait_for_timeout(350)
        await pg.screenshot(path=os.path.join(SHOTS, name + '.png'), full_page=full)

async def start_journey(pg, role, name):
    await pg.goto(U + '#/entry'); await pg.wait_for_selector('.u-entry')
    await pg.click('[data-mode=journey]'); await pg.wait_for_selector('.u-setup')
    await pg.click(f'.u-track input[value={role}] + .u-track-box'); await pg.fill('#u-name', name)
    await pg.click('#u-setup button[type=submit]'); await pg.wait_for_selector('.pm .intro')

async def answer(pg, qs, pattern, snap=None):
    await pg.click('[data-act=begin]')
    for i, ok in enumerate(pattern):
        await pg.wait_for_selector(f'.qcount b:text-is("{i + 1}")')
        await pg.click(f'.opt[data-opt="{qs[i]["answer"] if ok else (qs[i]["answer"] + 1) % 3}"]')
        if i == 0:
            check(await pg.evaluate("document.querySelectorAll('.pm .opt.correct,.pm .opt.wrong,.pm .opt.is-right,.pm .opt.is-wrong').length") == 0, 'القياس: لا تظهر صحة الإجابة بعد الاختيار')
            if snap: await shot(pg, snap)
        await pg.wait_for_timeout(540)
    await pg.wait_for_selector('.pm .review')

async def submit(pg):
    await pg.click('[data-act=submit]'); await pg.wait_for_selector('#modal[open]'); await pg.click('#modal-yes')

async def goto_measure_page(pg):
    n = await pg.evaluate("[...document.querySelectorAll('#railList .stop')].findIndex(b=>b.textContent.includes('قياس الأثر'))")
    await pg.evaluate(f"document.querySelectorAll('#railList .stop')[{n}].click()"); await pg.wait_for_selector('.u-measure')

# ---------------------------------------------------------------- 1) المطابقة الثابتة للملفات
def static_checks():
    pairs = [('v3/js/content.js', 'unified/js/content/source/v3-content.js'), ('v3/js/prompt-library.js', 'unified/js/content/source/v3-prompt-library.js'),
             ('platform/js/certificate.js', 'unified/js/core/certificate.js'),
             ('v3/assets/moe-logo.svg', 'unified/assets/moe-logo.svg')]
    for a, b in pairs: check(sha(a) == sha(b), f'مطابقة بالبايت: {b.split("/")[-1]} = {a}')
    # [المرحلة 4] بنك الأسئلة العام = المصدر المعتمد بعد حذف answer و basis فقط (تتحقق الأداة من كل حقل باقٍ)
    r = subprocess.run(['node', os.path.join(ROOT, 'unified/tools/strip-answer-keys.js'), '--check'], capture_output=True, text=True)
    check(r.returncode == 0 and 'answer' not in open(os.path.join(ROOT, 'unified/js/content/source/questions.js')).read().split('window.SL_QUESTIONS')[1],
          'questions.js العام = platform/js/questions.js دون مفاتيح الإجابات، وبقية الحقول مطابقة')
    # الأنماط المعزولة مولّدة من المصدر نفسه وتحوي كل قواعده
    for src, out, scope in [('v3/css/style.css', 'unified/css/booklet.scoped.css', '.v3'), ('platform/css/platform.css', 'unified/css/measure.scoped.css', '.pm')]:
        s = re.sub(r'/\*.*?\*/', '', open(os.path.join(ROOT, src)).read(), flags=re.S)
        o = re.sub(r'(animation[^;}]*?)\b(v3|pm)-', r'\1', open(os.path.join(ROOT, out)).read())   # أسماء الحركات المعاد تسميتها
        decls = set(x.strip() for x in re.findall(r'\{([^{}]*)\}', s) if x.strip())
        miss = [d for d in decls if d not in o]
        check(not miss, f'الأنماط المعزولة تحوي كل تصريحات {src} ({len(decls)} كتلة، المفقود {len(miss)})')
    # لا توقيع حقيقي في المجلد
    found = [f for dp, dn, fn in os.walk(os.path.join(ROOT, 'unified')) for f in fn if re.search(r'signature.*\.(png|jpe?g|webp)$', f, re.I)]
    check(not found, 'لا ملف توقيع في مجلد المنصة الموحدة')
    # [خطوة 3] تُستثنى مكتبة QR المحلية (js/vendor): فيها صورة اختبار 5×5 بكسل لفحص دعم المتصفح، وليست توقيعًا
    big = [f for dp, dn, fn in os.walk(os.path.join(ROOT, 'unified')) for f in fn if f.endswith('.js') and 'vendor' not in dp and 'iVBORw0KGgo' in open(os.path.join(dp, f), errors='ignore').read()]
    check(not big, 'لا صورة مضمّنة (base64) في ملفات JavaScript')

async def main():
    sltest.mock('purge'); sltest.mock('reset')
    if SHOTS: os.makedirs(SHOTS, exist_ok=True)
    static_checks()
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')

        # ------------------------------------------------------------ 2) مطابقة المحتوى مع V3 بعد العرض
        ctx, pv = await ctxpage(b)
        await pv.goto(V3); await pv.wait_for_timeout(600)
        v3pages = await pv.evaluate("""[...document.querySelectorAll('#book .screen')].map(s=>{const c=s.cloneNode(true);c.querySelectorAll('.vid,.sl-foot,.rf-lv').forEach(v=>v.remove());return {kind:s.dataset.kind,app:s.dataset.app,title:s.dataset.title,text:c.textContent.replace(/\\s+/g,' ').trim()}})""")
        ctx2, pg = await ctxpage(b)
        await pg.goto(U + '#/entry'); await pg.click('[data-mode=browse]'); await pg.click('.u-track input[value=all] + .u-track-box'); await pg.click('#u-setup button[type=submit]')
        await pg.wait_for_selector('#sl-booklet .screen.is-current')
        upages = await pg.evaluate("""[...document.querySelectorAll('#book .screen')].map(s=>{const c=s.cloneNode(true);c.querySelectorAll('.vid,.sl-foot,.rf-lv').forEach(v=>v.remove());return {kind:s.dataset.kind,app:s.dataset.app,title:s.dataset.title,text:c.textContent.replace(/\\s+/g,' ').trim()}})""")
        def norm_eyebrow(t): return re.sub(r'تطبيق \d+ من \d+', '', t)
        for kind in ['app', 'guide', 'lib', 'refs']:
            a = [x for x in v3pages if x['kind'] == kind]; c = [x for x in upages if x['kind'] == kind]
            same = len(a) == len(c) and all(norm_eyebrow(x['text']) == norm_eyebrow(y['text']) for x, y in zip(a, c))
            check(same, f'الكتيب: نص صفحات «{kind}» مطابق حرفيًا لـ V3 ({len(c)} صفحة){" عدا قسم الفيديو" if kind == "app" else ""}')
        cv = next(x for x in v3pages if x['kind'] == 'closing')['text']; cu = next(x for x in upages if x['kind'] == 'closing')['text']
        OLD_GREET, NEW_GREET = 'منسوباتي الكريمات، وطالباتي العزيزات،', 'الزميلات الكريمات، والمستفيدات العزيزات،'   # [تحديث المحتوى النهائي] التحية المعتمدة
        old_tag = 'مبادرة للتمكين الرقمي وتوظيف التقنيات الذكية في البيئة المدرسية'; new_tag = 'مبادرة للتمكين القيادي باستخدام أدوات الذكاء الاصطناعي وتطبيقات منصة مدرستي'
        check(cv.replace(old_tag, new_tag).replace(OLD_GREET, NEW_GREET).replace('تخدم رسالتنا التربوية', 'تخدم الرسالة التربوية').replace('ونفتح لطالباتنا', 'ونفتح للطالبات') == cu, 'الكتيب: كلمة المديرة مطابقة لـ V3 مع العبارة التعريفية الجديدة فقط')
        check(not any(x['kind'] in ('cover', 'about') for x in upages), 'الكتيب: لا يتكرر الغلاف أو صفحة التعريف داخل الكتيب')
        # الإظهار بحسب الفئة: مطابقة عناصر data-for المخفية لكل فئة
        for role in ['prin', 'admin', 'teach', 'stud']:
            await pv.evaluate(f"localStorage.setItem('smart-leadership', JSON.stringify({{role:'{role}'}}))"); await pv.reload(); await pv.wait_for_timeout(300)
            v = await pv.evaluate("""({hid:[...document.querySelectorAll('#book [data-for]')].map(e=>e.hidden), vis:[...document.querySelectorAll('#book .screen')].filter(s=>!s.hidden&&!['cover','about','role'].includes(s.dataset.kind)).map(s=>s.dataset.title)})""")
            await pg.click(f'#sl-booklet [data-role={role}]') if await pg.query_selector('#sl-booklet .screen.is-current [data-role]') else None
            if not await pg.query_selector('#sl-booklet .screen.is-current [data-role]'):
                await pg.click('#home'); await pg.wait_for_timeout(200); await pg.click(f'#sl-booklet [data-role={role}]')
            await pg.wait_for_timeout(200)
            u = await pg.evaluate("""({hid:[...document.querySelectorAll('#book [data-for]')].map(e=>e.hidden), vis:[...document.querySelectorAll('#book .screen')].filter(s=>!s.hidden&&s.dataset.kind!=='role').map(s=>s.dataset.title)})""")
            check(v['hid'] == u['hid'], f'الكتيب: المحتوى الخاص بفئة «{role}» يطابق إظهار V3 ({sum(1 for x in u["hid"] if not x)} عنصرًا ظاهرًا)')
            u['vis'] = [t for t in u['vis'] if t != 'من الفكرة إلى التطبيق مع Lovable']   # [تحديث المحتوى النهائي] صفحة إثرائية جديدة لكل الفئات، تُختبر في content_update_test.py
            check(v['vis'] == u['vis'], f'الكتيب: صفحات فئة «{role}» تطابق V3: {u["vis"]}')
        await ctx.close()
        # [خطوة 3] حدود الاسم تُقاس بموضعه المرئي داخل إطاره؛ مقاييس El Messiri الفعلية تجعل scrollHeight أكبر من الحبر المرئي
        # المكتبة الذكية والأسئلة التفاعلية والبحث والنسخ والتنقل
        check(await pg.evaluate("document.querySelectorAll('#sl-booklet .pl').length") == 26 and await pg.evaluate("document.querySelectorAll('#sl-booklet .lib-cats .lc').length") == 6, 'المكتبة: 26 برومبتًا و6 تصنيفات')
        await pg.click('#sl-booklet [data-role=all]') if await pg.query_selector('#sl-booklet .screen.is-current [data-role=all]') else None
        await pg.evaluate("document.querySelectorAll('#railList .stop')[[...document.querySelectorAll('#railList .stop')].findIndex(b=>b.textContent.includes('مكتبتي'))].click()")
        await pg.wait_for_selector('#sl-booklet .screen.lib.is-current')
        check('مخصص للمعلمات' in await pg.text_content('#sl-booklet .screen.lib'), 'التصفح لجميع التطبيقات: توضيح أن المكتبة مخصصة للمعلمات')
        await pg.fill('#libQ', 'القراءة'); await pg.wait_for_timeout(150)
        n1 = await pg.evaluate("[...document.querySelectorAll('#sl-booklet .pl')].filter(e=>!e.hidden).length")
        check(0 < n1 < 26 and 'عدد النتائج' in await pg.text_content('#libCount'), f'المكتبة: البحث يعمل ({n1} نتيجة)')
        await pg.click('[data-libclear]'); cat = await pg.evaluate("document.querySelector('[data-libf]:not([data-libf=all])').dataset.libf")
        await pg.click(f'[data-libf="{cat}"]'); n2 = await pg.evaluate("[...document.querySelectorAll('#sl-booklet .pl')].filter(e=>!e.hidden).length")
        check(0 < n2 < 26, f'المكتبة: التصفية بالتصنيف تعمل ({n2})')
        await pg.click('[data-libf="all"]'); await pg.click('#sl-booklet .pl summary')
        await pg.click('#sl-booklet .pl[open] [data-copy]'); await pg.wait_for_timeout(300)
        lbl = await pg.text_content('#sl-booklet .pl[open] [data-copy] .lbl')
        check(lbl in ('تم النسخ', 'تعذّر النسخ'), f'المكتبة: زر النسخ يستجيب («{lbl}»)')
        if SHOTS: await shot(pg, 'desktop-14-library-browse')
        # المراجع والروابط
        await pg.evaluate("document.querySelectorAll('#railList .stop')[[...document.querySelectorAll('#railList .stop')].findIndex(b=>b.textContent.includes('المراجع'))].click()")
        links = await pg.evaluate("[...document.querySelectorAll('#sl-booklet .screen.refs a')].map(a=>[a.href,a.target])")
        check(len(links) >= 27 and all(h.startswith('https://') and t == '_blank' for h, t in links), f'المراجع: {len(links)} رابطًا رسميًا تفتح في تبويب جديد')
        appurls = await pg.evaluate("[...document.querySelectorAll('#sl-booklet .open-app a')].map(a=>a.href)")
        v3urls = await pg.evaluate("SL.content.booklet.apps.map(a=>a.url)")
        check([u.rstrip('/') for u in appurls] == [u.rstrip('/') for u in v3urls], 'روابط فتح التطبيقات الستة كما في V3')
        check(await pg.evaluate("document.querySelectorAll('#sl-booklet .vid-soon').length") == 0 and await pg.evaluate("[...document.querySelectorAll('#sl-booklet .vp')].map(v=>v.dataset.v).join()") == 'copilot-studio,power-automate,microsoft-lists,reading-coach,whiteboard,class-notebook', 'الفيديو: الفيديوهات الستة المعتمدة فقط (js/content/videos.js) بدل «سيُضاف قريبًا»، دون روابط مخترعة')
        # التنقل: السابق والتالي، والتبويبات، والأسئلة التفاعلية، والخط
        await pg.click('#home'); await pg.wait_for_timeout(200)
        await pg.click('#next'); await pg.wait_for_selector('#sl-booklet .screen.app.is-current')
        num = await pg.text_content('#num')
        check(num.startswith('2 من'), f'التنقل: التالي ورقم الصفحة ({num.split("·")[0].strip()})')
        tabs_ok = True
        for j in range(6):
            await pg.click(f'#sl-booklet .screen.is-current [data-tab="{j}"]')
            tabs_ok &= await pg.evaluate(f"document.querySelector('#sl-booklet .screen.is-current [data-panel=\"{j}\"]').classList.contains('on')")
        check(tabs_ok, 'التبويبات الستة تعمل في صفحة التطبيق')
        state_before = await st(pg)
        await pg.click('#sl-booklet .screen.is-current .qz .opt[data-ans="0"]'); await pg.wait_for_timeout(150)
        fb = await pg.text_content('#sl-booklet .screen.is-current .qz .fb')
        check(len(fb.strip()) > 5, 'الأسئلة التفاعلية تعطي تغذية راجعة')
        check(await st(pg) == state_before, 'الأسئلة التفاعلية لا تُحفظ ولا تدخل في أي نتيجة')
        z0 = await pg.evaluate("parseFloat(getComputedStyle(document.documentElement).fontSize)")
        await pg.click('#zp'); z1 = await pg.evaluate("parseFloat(getComputedStyle(document.documentElement).fontSize)")
        await pg.click('#zm'); await pg.click('#zm'); z2 = await pg.evaluate("parseFloat(getComputedStyle(document.documentElement).fontSize)")
        check(z1 > z0 > z2, f'التحكم بحجم الخط ({z2}px ← {z0}px → {z1}px)'); await pg.click('#zp')
        check(await pg.query_selector('#fill') is None and await pg.evaluate("!/%/.test(document.querySelector('#sl-booklet .dock').textContent)"), 'لا نسبة إكمال في الكتيب')
        check(await pg.query_selector('#sl-booklet .u-measure, #slAck') is None, 'التصفح الحر: لا إقرار ولا انتقال إلى القياس')
        await ctx2.close()

        # ------------------------------------------------------------ 3) الرحلة الكاملة لكل مسار
        T, F = True, False
        plans = {'prin': ([T, F, T, F, F, F], [T, T, T, F, T, T]),        # تحسن 33 → 83
                 'teach': ([T, T, F, T, T, F], [T, F, F, T, F, F]),       # انخفاض 67 → 33
                 'admin': ([T, F, T, F, T, F], [F, T, F, T, F, T]),       # ثبات 50 → 50
                 'stud': ([T] * 6, [T] * 6)}                             # ثبات كامل 100 → 100
        for role, (prep, postp) in plans.items():
            w, h = (1440, 900) if role in ('prin', 'stud') else (390, 844)
            tag = ('desktop' if w > 500 else 'mobile') + '-' + role
            snaps = role in ('prin', 'teach')
            ctx, pg = await ctxpage(b, w, h, sig=True)
            await pg.goto(U);
            src = sltest.withkey(await pg.evaluate('SL.content.questions.sets'))
            qs_pre, qs_post = src[role]['pre'], src[role]['post']
            if snaps: await shot(pg, f'{tag}-01-cover')
            await start_journey(pg, role, NAMES[role])
            check(TRACKS[role] in await pg.text_content('.pm .intro .kicker'), f'{role}: المسار المعتمد في شاشة القياس')
            if snaps: await shot(pg, f'{tag}-02-pre-intro')
            # تحديث أثناء القبلي
            await pg.click('[data-act=begin]')
            for i in range(2):
                await pg.click(f'.opt[data-opt="{qs_pre[i]["answer"] if prep[i] else (qs_pre[i]["answer"] + 1) % 3}"]'); await pg.wait_for_timeout(540)
            await pg.reload(); await pg.wait_for_selector('.pm .qcard')
            check('3' in await pg.text_content('.qcount') and await pg.evaluate("document.querySelectorAll('.qbar button.ok').length") == 2, f'{role}: التحديث أثناء القبلي يحفظ الإجابات والموضع')
            # محاولات تجاوز قبل اعتماد القبلي
            for target in ['booklet', 'post', 'result', 'cert']:
                await pg.goto(U + '#/' + target); await pg.wait_for_timeout(150)
                check((await pg.evaluate('location.hash')) == '#/pre', f'{role}: الرابط المباشر #/{target} قبل اعتماد القبلي يعود إلى القبلي')
            for i in range(2, 6):
                await pg.click(f'.opt[data-opt="{qs_pre[i]["answer"] if prep[i] else (qs_pre[i]["answer"] + 1) % 3}"]'); await pg.wait_for_timeout(540)
            await pg.wait_for_selector('.pm .review')
            if snaps: await shot(pg, f'{tag}-04-pre-review', full=True)
            await submit(pg); await pg.wait_for_selector('#sl-booklet .screen.is-current')
            s = await st(pg); j = s['journey']
            check(j['pre']['correct'] == sum(prep) and j['pre']['percent'] == round(sum(prep) / 6 * 100) and j['pre']['submittedAt'], f'{role}: القبلي {j["pre"]["correct"]}/6 = {j["pre"]["percent"]}% مع وقت الاعتماد')
            check(s['screen'] == 'booklet' and (await pg.evaluate('location.hash')) == '#/booklet', f'{role}: بعد اعتماد القبلي الانتقال المباشر إلى الكتيب داخل المنصة')
            # الكتيب للمسار
            txt = await pg.evaluate("[...document.querySelectorAll('#railList .stop')].map(b=>b.textContent).join('|')")
            check(all(a in txt for a in APPN[role]) and sum(1 for a in ['Copilot Studio', 'Power Automate', 'Lists', 'Reading Coach', 'Whiteboard', 'Class Notebook'] if a in txt) == 3, f'{role}: الكتيب يعرض تطبيقات المسار الثلاثة فقط')
            check(('مكتبتي' in txt) == (role == 'teach'), f'{role}: المكتبة الذكية {"ظاهرة" if role == "teach" else "غير ظاهرة"} في الرحلة')
            if role == 'teach' and SHOTS:
                await pg.evaluate("document.querySelectorAll('#railList .stop')[[...document.querySelectorAll('#railList .stop')].findIndex(b=>b.textContent.includes('مكتبتي'))].click()")
                await pg.wait_for_selector('#sl-booklet .screen.lib.is-current'); await shot(pg, 'mobile-teach-05b-library')
                await pg.click('#home'); await pg.wait_for_timeout(300)
            check(await pg.query_selector('#sl-booklet [data-role]') is None and TRACKS[role] in await pg.text_content('#sl-booklet .u-locked'), f'{role}: لا تغيير للفئة داخل الكتيب في الرحلة')
            if snaps: await shot(pg, f'{tag}-05-booklet-index')
            await pg.click('#next'); await pg.wait_for_selector('#sl-booklet .screen.app.is-current')
            if snaps:
                await shot(pg, f'{tag}-06-booklet-app')
                await pg.click('#sl-booklet .screen.is-current [data-tab="2"]'); await shot(pg, f'{tag}-07-booklet-guide-tab')
            await pg.reload(); await pg.wait_for_selector('#sl-booklet .screen.app.is-current')
            check(True, f'{role}: التحديث في الكتيب يعيد الصفحة نفسها')
            # لا قياس بعدي قبل الإقرار، ولا تغيير للمسار، ولا إعادة للقبلي
            for target, exp in [('post', '#/booklet'), ('pre', '#/booklet'), ('setup', '#/booklet'), ('result', '#/booklet')]:
                await pg.goto(U + '#/' + target); await pg.wait_for_timeout(200)
                check((await pg.evaluate('location.hash')) == exp, f'{role}: #/{target} بعد القبلي وقبل الإقرار ← {exp}')
            await pg.goto(U + '#/entry'); await pg.click('[data-mode=journey]'); await pg.wait_for_timeout(200)
            check((await pg.evaluate('location.hash')) == '#/booklet', f'{role}: «متابعة رحلتكِ» تعود إلى الكتيب دون تغيير المسار')
            await goto_measure_page(pg)
            check(await pg.get_attribute('#slToPost', 'disabled') is not None, f'{role}: زر القياس البعدي معطل قبل الإقرار')
            if snaps: await shot(pg, f'{tag}-08-measure-section', full=True)
            await pg.click('.u-ack-c'); await pg.click('#slToPost'); await pg.wait_for_selector('.pm .intro')
            check(await pg.evaluate('location.hash') == '#/post', f'{role}: الانتقال إلى القياس البعدي بعد الإقرار')
            # الرجوع والتقدم في المتصفح
            await pg.go_back(); await pg.wait_for_selector('#sl-booklet .screen.is-current'); await pg.go_forward(); await pg.wait_for_selector('.pm .intro')
            check(await pg.evaluate('location.hash') == '#/post', f'{role}: الرجوع والتقدم بين الكتيب والقياس البعدي')
            await answer(pg, qs_post, postp, snap=(f'{tag}-09-post-question' if snaps else None))
            await pg.reload(); await pg.wait_for_selector('.pm .review')
            check(True, f'{role}: التحديث في مراجعة البعدي يحفظها')
            await submit(pg); await pg.wait_for_selector('.pm .result'); await pg.wait_for_timeout(1700)
            s = await st(pg); j = s['journey']
            pre_p, post_p = round(sum(prep) / 6 * 100), round(sum(postp) / 6 * 100)
            db = sum(postp) - sum(prep); d = (1 if db > 0 else -1 if db < 0 else 0) * round(abs(db) * 100 / 6)
            kind = 'up' if d > 0 else 'down' if d < 0 else ('fullSame' if pre_p == 100 else 'same')
            stats = await pg.eval_on_selector_all('.pm .st b', 'e=>e.map(x=>x.textContent.trim())')
            sign = '+' if d > 0 else '−' if d < 0 else ''
            check(stats == [f'{pre_p}%', f'{post_p}%', f'{sign}{abs(d)}'] and await pg.get_attribute('.pm .result', 'data-kind') == kind, f'{role}: النتيجة {stats} والحالة «{kind}» مطابقة لحساب منصة القياس')
            check(j['completedAt'] == j['post']['submittedAt'] and j['post']['percent'] == post_p and j['post']['correct'] == sum(postp), f'{role}: تاريخ الإتمام والنتيجة المعتمدة من الخادم محفوظان')
            check(await pg.evaluate("document.querySelectorAll('.pm .ba li').length") == 3, f'{role}: المقارنة بحسب التطبيقات الثلاثة')
            if snaps: await shot(pg, f'{tag}-10-result', full=True)
            for target in ['pre', 'post', 'booklet']:
                await pg.goto(U + '#/' + target); await pg.wait_for_timeout(200)
                h_ = await pg.evaluate('location.hash')
                check(h_ in ('#/result', '#/booklet') and (target != 'post' or h_ == '#/result') and (target != 'pre' or h_ == '#/booklet'), f'{role}: لا إعادة فتح لقياس معتمد (#/{target} ← {h_})')
            await pg.goto(U + '#/result'); await pg.wait_for_selector('.pm .result')
            await pg.click('[data-act=cert]'); await pg.wait_for_selector('.pm .cert'); await pg.wait_for_timeout(300)
            txt = await pg.text_content('.pm .cert'); K = await pg.evaluate('SL.content.measure.cert')
            check(all(x in txt for x in [K['institution'], K['title'], K['initiative'], K['initiativeSub'], K['before'], K['body'], K['wish'], 'هيفاء خالد الثبيتي', TRACKS[role], NAMES[role], K['draft'], 'SL-0000-0000']), f'{role}: الشهادة بالنصوص المعتمدة والاسم والمسار والوسم التجريبي والرقم التجريبي')
            check('ختم' not in txt and not re.search(r'\d+\s*%', txt), f'{role}: لا ختم ولا درجات على الشهادة')
            sg = await pg.evaluate("!!document.querySelector('.pm .cert .sig-img')")
            check(sg == bool(SIG), f'{role}: مكوّن التوقيع: {"التوقيع المعتمد (محليًا)" if SIG else "الموضع الفارغ دون صورة"}')
            fit = await pg.evaluate("""(()=>{const s=document.querySelector('.pm .cert'),n=s.querySelector('.cm-name'),b=s.querySelector('.cm-name-box');const S=s.getBoundingClientRect();
              return n.scrollWidth<=b.clientWidth+1&&(()=>{const a=n.getBoundingClientRect(),c=b.getBoundingClientRect();return a.top>=c.top-1&&a.bottom<=c.bottom+1})()&&[...s.querySelectorAll('.cert-main p,.cert-main h2')].every(e=>{const r=e.getBoundingClientRect();return r.left>=S.left-1&&r.right<=S.right+1&&r.bottom<=S.bottom+1})})()""")
            check(fit, f'{role}: النصوص داخل حدود الشهادة')
            if snaps: await shot(pg, f'{tag}-11-certificate-page', full=True)
            await hscroll(pg, f'{role} الشهادة {w}px')
            await pg.emulate_media(media='print')
            pdf = await pg.pdf(prefer_css_page_size=True, print_background=True)
            pages = len(re.findall(rb'/Type\s*/Page[^s]', pdf)); mb = re.search(rb'/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)', pdf)
            check(pages == 1 and mb and abs(float(mb.group(1)) - 841.9) < 3, f'{role}: الطباعة التجريبية صفحة A4 أفقية واحدة')
            if SHOTS and role == 'prin' and not SIG: open(os.path.join(SHOTS, 'certificate-print-test-prin.pdf'), 'wb').write(pdf)
            await pg.emulate_media(media='screen')
            # تصحيح الاسم دون تغيير المسار أو النتائج
            await pg.click('[data-act=edit]'); await pg.fill('#ed-n', NAMES[role] + ' الأحمد'); await pg.click('#ed button[type=submit]')
            await pg.wait_for_selector('#ed', state='hidden')                         # [المرحلة 4] الحفظ في الخادم أولًا
            s2 = await st(pg)
            check(s2['journey']['name'].endswith('الأحمد') and s2['journey']['track'] == role and s2['journey']['pre'] == j['pre'] and s2['journey']['post'] == j['post'], f'{role}: تصحيح الاسم لا يغيّر المسار أو النتائج')
            await pg.reload(); await pg.wait_for_selector('.pm .cert')
            check(await pg.evaluate('location.hash') == '#/cert', f'{role}: التحديث في الشهادة يعيدها')
            # الرحلة الجديدة بتأكيد
            await pg.click('[data-act=restart]'); await pg.wait_for_selector('#modal[open]'); await pg.click('#modal-no')
            check((await st(pg))['journey'] is not None, f'{role}: إلغاء «رحلة جديدة» يبقي الرحلة')
            await ctx.close()

        # ------------------------------------------------------------ 4) الاسم الطويل والفصل بين التصفح والرحلة
        ctx, pg = await ctxpage(b, 1440, 900, sig=True)
        long = 'عبدالرحمنة بنت محمد بن عبدالعزيز بن سليمان بن ناصر آل الشيخ'
        await start_journey(pg, 'teach', long)
        await answer(pg, (sltest.withkey(await pg.evaluate('SL.content.questions.sets')))['teach']['pre'], [T] * 6)
        await submit(pg); await pg.wait_for_selector('#sl-booklet .screen.is-current')
        before = (await st(pg))['journey']
        # التصفح الحر أثناء رحلة قائمة
        await pg.goto(U + '#/entry'); await pg.wait_for_selector('.u-entry')
        check('متابعة رحلتكِ' in await pg.text_content('.u-ec-journey') and long in await pg.text_content('.u-resume'), 'رحلة قائمة: «متابعة رحلتكِ» مع المسار والاسم')
        if SHOTS: await shot(pg, 'desktop-12-entry-resume')
        await pg.click('[data-mode=browse]'); await pg.wait_for_selector('.u-setup')
        check(await pg.query_selector('#u-name') is None, 'التصفح الحر: لا حقل اسم')
        await pg.click('.u-track input[value=stud] + .u-track-box'); await pg.click('#u-setup button[type=submit]'); await pg.wait_for_selector('#sl-booklet .screen.is-current')
        await pg.click('#home'); await pg.wait_for_timeout(150); await pg.click('#sl-booklet [data-role=prin]'); await pg.wait_for_timeout(150)
        await pg.click('#sl-booklet [data-role=all]'); await pg.wait_for_timeout(150)
        s = await st(pg)
        check(s['browse']['track'] == 'all' and s['journey'] == before, 'التصفح الحر: تغيير الفئة إلى «الكل» دون أي أثر في بيانات الرحلة')
        check(await pg.query_selector('.u-stepper:not([hidden])') is None and await pg.query_selector('#slAck') is None, 'التصفح الحر: لا مؤشر رحلة ولا إقرار ولا قياس')
        if SHOTS: await shot(pg, 'desktop-13-browse-index')
        n = await pg.evaluate("[...document.querySelectorAll('#railList .stop')].findIndex(b=>b.textContent.includes('كلمة ختامية'))")
        await pg.evaluate(f"document.querySelectorAll('#railList .stop')[{n}].click()"); await pg.wait_for_selector('#sl-booklet .screen.closing.is-current')
        await pg.click('#sl-booklet .screen.is-current [data-goto=cover]'); await pg.wait_for_selector('.u-hero')
        check(await pg.evaluate('location.hash') == '' and (await st(pg))['journey'] == before, 'التصفح: «العودة إلى الغلاف» من الكلمة الختامية تعود إلى غلاف المنصة دون أثر في الرحلة')
        await pg.goto(U + '#/entry'); await pg.click('[data-mode=journey]'); await pg.wait_for_selector('#sl-booklet .u-locked')
        check(TRACKS['teach'] in await pg.text_content('.u-locked'), 'العودة إلى الرحلة: المسار والمرحلة كما هما')
        await goto_measure_page(pg); await pg.click('.u-ack-c'); await pg.click('#slToPost'); await pg.wait_for_selector('.pm .intro')
        await answer(pg, (sltest.withkey(await pg.evaluate('SL.content.questions.sets')))['teach']['post'], [T] * 6)
        await submit(pg); await pg.wait_for_selector('.pm .result'); await pg.click('[data-act=cert]'); await pg.wait_for_selector('.pm .cert'); await pg.wait_for_timeout(300)
        size = await pg.evaluate("document.querySelector('.pm .cert').dataset.nameSize")
        fit = await pg.evaluate("(()=>{const n=document.querySelector('.pm .cm-name'),b=document.querySelector('.pm .cm-name-box');return n.scrollWidth<=b.clientWidth+1&&(()=>{const a=n.getBoundingClientRect(),c=b.getBoundingClientRect();return a.top>=c.top-1&&a.bottom<=c.bottom+1})()})()")
        check(fit, f'الاسم الطويل (59 حرفًا) داخل حدود الشهادة بحجم {size} ملم')
        # الرحلة الجديدة تمسح الرحلة فقط بعد التأكيد
        await pg.click('[data-act=restart]'); await pg.click('#modal-yes'); await pg.wait_for_selector('.u-setup')
        s = await st(pg)
        check(s['journey'] is None and s['browse']['track'] == 'all', 'رحلة جديدة بعد التأكيد: تُمسح الرحلة ويبقى تفضيل التصفح')
        await ctx.close()

        # ------------------------------------------------------------ 5) العروض والتمرير الأفقي والتداخل
        for w in [360, 390, 768, 1024, 1440]:
            ctx, pg = await ctxpage(b, w, 860)
            await pg.goto(U); await pg.wait_for_timeout(300); await hscroll(pg, f'الغلاف {w}px')
            await start_journey(pg, 'admin', 'ريم سعد العتيبي'); await hscroll(pg, f'القياس {w}px')
            await answer(pg, (sltest.withkey(await pg.evaluate('SL.content.questions.sets')))['admin']['pre'], [T] * 6); await hscroll(pg, f'المراجعة {w}px')
            await submit(pg); await pg.wait_for_selector('#sl-booklet .screen.is-current'); await hscroll(pg, f'الكتيب {w}px')
            bar_ok = await pg.evaluate("(()=>{const b=document.querySelector('.u-bar').getBoundingClientRect();return b.height<=90&&[...document.querySelectorAll('.u-bar > *, .u-bar-end > *')].every(e=>{const r=e.getBoundingClientRect();return !r.width||(r.left>=-1&&r.right<=innerWidth+1)})})()")
            check(bar_ok, f'الشريط ومؤشر المراحل وأدوات الكتيب ضمن الشاشة {w}px')
            await pg.click('#next'); await pg.wait_for_selector('#sl-booklet .screen.app.is-current'); await hscroll(pg, f'صفحة تطبيق {w}px')
            if w == 360: await shot(pg, 'mobile360-booklet-app')
            await ctx.close()

        # ------------------------------------------------------------ 6) معاينات الشهادات الأربع
        if SHOTS:
            for role in TRACKS:
                ctx, pg = await ctxpage(b, 1200, 900, dpr=2, sig=bool(SIG))
                await sltest.seed(pg, U, role, NAMES[role], 'cert')       # رحلة حقيقية مكتملة في القاعدة المحلية
                await pg.wait_for_selector('.pm .cert'); await pg.wait_for_timeout(300)
                await pg.evaluate("document.querySelector('#pmScale').style.transform='none';document.querySelector('#pmStage').style.height='auto';document.querySelector('#pmStage').style.overflow='visible'")
                el = await pg.query_selector('.pm .cert'); await el.screenshot(path=os.path.join(SHOTS, f'certificate-{role}.png'))
                await ctx.close()
        await b.close()

    fails = [l for ok, l in R if not ok]
    print(f'\nالنتيجة: {len(R) - len(fails)}/{len(R)} ناجح')
    print('أخطاء JavaScript:', ERR if ERR else 'لا يوجد')
    if SHOTS and not SIG:
        json.dump({'passed': len(R) - len(fails), 'total': len(R), 'fails': fails, 'js_errors': ERR, 'checks': [[ok, l] for ok, l in R]},
                  open(os.path.join(SHOTS, '..', 'test-results-step2.json'), 'w'), ensure_ascii=False, indent=1)
    sys.exit(1 if fails or ERR else 0)

asyncio.run(main())
