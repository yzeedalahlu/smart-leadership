"""
المنصة الموحدة · اختبار تحديث المحتوى النهائي (Playwright + Google Chrome)
---------------------------------------------------------------------------
يتحقق من:
 1) الموضوع الإثرائي «من الفكرة إلى التطبيق مع Lovable»: يظهر في الفهرس والتنقل لكل المسارات
    الأربعة في الرحلة المعرفية والتصفح الحر و«الكل»؛ نصوصه المعتمدة حرفيًا؛ زر النسخ يعمل؛
    الرابط الرسمي https://lovable.dev في نافذة جديدة؛ الخطوات التفاعلية؛ وسم «محتوى إثرائي
    اختياري» وعبارة الاستقلال عن منصة مدرستي؛ بطاقته في صفحة المراجع.
 2) التذييل الموحد مرة واحدة في آخر كل صفحة من صفحات الكتيب، بنصوصه الثلاثة، غير ثابت،
    ولا يتداخل مع شريط التنقل عند التمرير إلى آخر الصفحة؛ ولا يظهر على غلاف المنصة.
 3) تحية الكلمة الختامية الجديدة، وبقية الكلمة دون تغيير.
 4) «عن المبادرة» بالفقرات الثلاث المعتمدة حرفيًا، والعنوان الفرعي الجديد، وغياب النص القديم.
 5) المكتبة: 26 برومبتًا وأزرار النسخ (مسار المعلمة و«الكل»).
 6) لا تمرير أفقي على 360 و390 و768 و1024 و1440 في كل صفحات الكتيب والغلاف.
 7) لا أخطاء JavaScript، ولا طلبات خارجية تلقائية.
التشغيل من مجلد sl-project:
    python3 -m http.server 8765 &
    python3 unified/dev/mock_supabase.py &
    python3 unified/dev/content_update_test.py [مجلد_اللقطات]
"""
import asyncio, os, sys
from playwright.async_api import async_playwright
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import sltest as T

BASE = os.environ.get('SL_BASE', 'http://localhost:8765/'); U = BASE + 'unified/index.html'
SHOTS = sys.argv[1] if len(sys.argv) > 1 else None
if SHOTS: os.makedirs(SHOTS, exist_ok=True)
R, ERR, EXT = [], [], []
NM = {'prin': 'اختبار محتوى أولى', 'admin': 'اختبار محتوى ثانية', 'teach': 'اختبار محتوى ثالثة', 'stud': 'اختبار محتوى رابعة'}
LV_TITLE = 'من الفكرة إلى التطبيق مع Lovable'
PE_TITLE = 'هندسة البرومبت'
PROMPT = 'أنشئ لي موقعًا تعليميًا تفاعليًا باللغة العربية عن دورة الماء في الطبيعة، بتصميم بسيط وجذاب، يتضمن شرحًا للمراحل، ورسومات توضيحية، ونشاطًا تفاعليًا، وخمسة أسئلة للمراجعة، ويعمل على أجهزة الجوال والحاسب.'
FOOT = ['مبادرة القيادة الذكية', 'إعداد المبادرة وتنفيذها: أ. هيفاء خالد الثبيتي', 'جميع الحقوق محفوظة © 2026']
DESC_NEW = 'دليل تفاعلي للتمكين القيادي باستخدام الذكاء الاصطناعي وتطبيقات منصة مدرستي'
DESC_OLD = 'دليل تفاعلي لتوظيف الذكاء الاصطناعي والأدوات الرقمية في البيئة التعليمية'
GREET_NEW, GREET_OLD = 'الزميلات الكريمات، والمستفيدات العزيزات،', 'منسوباتي الكريمات، وطالباتي العزيزات،'
INTRO = [
 'مبادرة «القيادة الذكية» مبادرة تعليمية رقمية تهدف إلى تعزيز التمكين القيادي وتنمية المهارات الرقمية لدى القيادات المدرسية والمعلمات والإداريات والطالبات، من خلال توظيف أدوات الذكاء الاصطناعي والتطبيقات الرقمية المرتبطة بالبيئة التعليمية لمنصة مدرستي.',
 'تقدم المبادرة دليلًا إلكترونيًا تفاعليًا يستعرض ستة تطبيقات رقمية، ويوضح إمكاناتها وطرق استخدامها وتوظيفها في تطوير الممارسات التعليمية والإدارية، مدعومًا بشروحات مرئية وأمثلة تطبيقية ومحتوى إثرائي يعزز الابتكار والاستخدام الواعي للتقنية.',
 'كما تتيح المبادرة رحلة معرفية متكاملة تشمل القياس القبلي والبعدي لقياس التطور المعرفي لدى المستفيدات، وصولًا إلى الحصول على شهادة إتمام المبادرة، بما يسهم في دعم التحول الرقمي والارتقاء بجودة الممارسات في البيئة التعليمية.']
USES = [('القيادة المدرسية', 'إنشاء صفحات للمبادرات والبرامج المدرسية.'), ('المعلمة', 'تصميم أنشطة تعليمية واختبارات تفاعلية.'),
        ('الإدارية', 'تصميم نماذج رقمية لتنظيم الأعمال.'), ('الطالبة', 'تحويل الأفكار والمشاريع التعليمية إلى صفحات تفاعلية.')]
STEPS = ['تحديد الفكرة والهدف', 'وصف الفكرة للذكاء الاصطناعي', 'إنشاء الموقع أو التطبيق ومعاينته', 'مراجعة النتائج وتحسينها قبل النشر']
SAFE = ['عدم إدخال بيانات الطالبات أو المعلومات المدرسية السرية.', 'مراجعة المحتوى الذي ينتجه الذكاء الاصطناعي والتحقق من دقته.',
        'اختبار المواقع والتطبيقات قبل نشرها.', 'مراعاة شروط الاستخدام والعمر والإشراف التربوي المناسب.',
        'عدم استخدام الأدوات الخارجية لجمع بيانات الطالبات دون الموافقات اللازمة.']
CUR = '#sl-booklet .screen.is-current'

def check(c, label): R.append((bool(c), label)); print(('✔ ' if c else '✘ ') + label)

async def newctx(b, w=1366, h=860, mobile=False):
    kw = dict(viewport={'width': w, 'height': h}, is_mobile=mobile, has_touch=mobile, device_scale_factor=2 if mobile else 1)
    ctx = await b.new_context(locale='ar-SA', permissions=['clipboard-read', 'clipboard-write'], **kw)
    await T.use_mock(ctx, timeout=4000)
    return ctx

async def page(ctx, tag):
    pg = await ctx.new_page()
    pg.on('pageerror', lambda e: ERR.append(f'{tag}: {e}'))
    pg.on('console', lambda m: m.type == 'error' and ERR.append(f'{tag} console: {m.text}'))
    def req(r):
        u = r.url
        if not (u.startswith(BASE) or u.startswith('http://localhost:8799') or u.startswith('data:') or u.startswith('blob:')): EXT.append(u)
    pg.on('request', req)
    return pg

async def open_booklet(pg, role, mode):
    if mode == 'journey':
        await T.seed(pg, U, role, NM[role], 'booklet')
    else:
        await pg.goto(U + '#/entry'); await pg.click('[data-mode=browse]')
        await pg.click(f'.u-track input[value={role}] + .u-track-box'); await pg.click('#u-setup button[type=submit]')
    await pg.wait_for_selector(CUR)

async def goto_title(pg, title):
    await pg.evaluate("t => [...document.querySelectorAll('#railList .stop')].find(x => x.textContent.includes(t)).click()", title)
    await pg.wait_for_function("t => { const c=document.querySelector('#sl-booklet .screen.is-current'); return c && c.dataset.title===t }", arg=title)
    await pg.wait_for_timeout(200)

async def all_pages(pg, tag, shots=False):
    """يمر على كل صفحات الكتيب الظاهرة بزر «التالي»: التذييل، عدم التداخل مع شريط التنقل، عدم التمرير الأفقي"""
    await pg.click('#home'); await pg.wait_for_timeout(150)
    n = await pg.evaluate("() => [...document.querySelectorAll('#sl-booklet .screen')].filter(p => !p.hidden).length")
    bad_foot, overlap, hs, kinds = [], [], [], []
    for k in range(n):
        info = await pg.evaluate("""(F) => {
          const c = document.querySelector('#sl-booklet .screen.is-current');
          const f = c.querySelectorAll('.sl-foot');
          const ok = f.length === 1 && c.lastElementChild === f[0] &&
            [...f[0].querySelectorAll('p')].map(p => p.textContent.trim()).join('|') === F.join('|') &&
            getComputedStyle(f[0]).position === 'static';
          return { t: c.dataset.title, kind: c.dataset.kind, ok, sw: document.documentElement.scrollWidth, vw: innerWidth };
        }""", FOOT)
        kinds.append(info['kind'])
        if not info['ok']: bad_foot.append(info['t'])
        if info['sw'] > info['vw']: hs.append(f"{info['t']} ({info['sw']}>{info['vw']})")
        await pg.evaluate("() => window.scrollTo(0, document.documentElement.scrollHeight)"); await pg.wait_for_timeout(120)
        ov = await pg.evaluate("""() => { const f = document.querySelector('#sl-booklet .screen.is-current .sl-foot').getBoundingClientRect();
            const d = document.querySelector('#sl-booklet .dock').getBoundingClientRect(); return { fb: f.bottom, dt: d.top } }""")
        if ov['fb'] > ov['dt'] + .5: overlap.append(f"{info['t']} ({round(ov['fb'])}>{round(ov['dt'])})")
        if shots and SHOTS and info['kind'] == 'lovable':
            await pg.screenshot(path=os.path.join(SHOTS, f'{tag}-footer-lovable-bottom.png'))
        if k < n - 1:
            await pg.click('#next'); await pg.wait_for_timeout(120)
    check(not bad_foot, f'{tag}: التذييل الموحد مرة واحدة في آخر كل صفحة ({n} صفحة){" — " + str(bad_foot) if bad_foot else ""}')
    check(not overlap, f'{tag}: لا تداخل بين التذييل وشريط التنقل{" — " + str(overlap) if overlap else ""}')
    check(not hs, f'{tag}: لا تمرير أفقي في كل الصفحات{" — " + str(hs) if hs else ""}')
    return kinds

async def lovable_checks(pg, tag, mobile=False):
    toc = await pg.evaluate("() => [...document.querySelectorAll('#toc .stop b')].map(x => x.textContent.trim())")
    check(PE_TITLE in toc and LV_TITLE in toc and toc.index(LV_TITLE) == toc.index(PE_TITLE) + 1,
          f'{tag}: الموضوعان الإثرائيان في الفهرس متتاليين')
    rail = await pg.evaluate("() => [...document.querySelectorAll('#railList .stop b')].map(x => x.textContent.trim())")
    check(LV_TITLE in rail, f'{tag}: الموضوع في قائمة التنقل الجانبية')
    await goto_title(pg, LV_TITLE)
    d = await pg.evaluate("""() => { const c = document.querySelector('#sl-booklet .screen.is-current');
      const q = s => [...c.querySelectorAll(s)].map(x => x.textContent.trim());
      const a = c.querySelector('.lv-open a');
      return { h2: c.querySelector('h2').firstChild.textContent.trim(), sub: q('.lv-sub')[0], badges: q('.lv-hero .badge'),
        indep: q('.lv-indep')[0], what: q('.lv-what p')[0], uses: [...c.querySelectorAll('.lv-uses li')].map(l => [l.querySelector('b').textContent, l.querySelector('p').textContent]),
        steps: q('.lv-st b'), prompt: c.querySelector('.lv-try .ptext').textContent, safe: q('.lv-safe li span'),
        href: a.href, target: a.target, rel: a.rel, refs: [...c.querySelectorAll('.refs a')].map(x => x.href),
        heads: q('.lv-sec h3') } }""")
    check(d['h2'] == LV_TITLE and d['sub'] == 'حوّلي أفكاركِ التعليمية إلى تجارب رقمية تفاعلية.', f'{tag}: العنوان والعنوان الفرعي المعتمدان')
    check('محتوى إثرائي اختياري' in d['badges'] and 'مستقلة عن منصة مدرستي' in d['indep'] and 'لا يدخل في القياس' in d['indep'],
          f'{tag}: وسم «محتوى إثرائي اختياري» وعبارة الاستقلال وعدم الدخول في القياس')
    check(d['what'] == 'منصة تعتمد على الذكاء الاصطناعي، تتيح إنشاء المواقع والتطبيقات الإلكترونية من خلال وصف الأفكار والاحتياجات بلغة طبيعية، دون الحاجة إلى خبرة برمجية متقدمة.',
          f'{tag}: «ما هي منصة Lovable؟» حرفيًا')
    check([tuple(u) for u in d['uses']] == USES, f'{tag}: «كيف أستفيد منها؟» الفئات الأربع حرفيًا')
    check(d['steps'] == STEPS and d['safe'] == SAFE and d['prompt'] == PROMPT, f'{tag}: الخطوات الأربع والاستخدام الآمن ونموذج البرومبت حرفيًا')
    check(d['heads'] == ['ما هي منصة Lovable؟', 'كيف أستفيد منها؟', 'خطوات الاستخدام', 'جربي بنفسكِ — نموذج برومبت', 'الاستخدام الآمن والمسؤول'], f'{tag}: عناوين الأقسام الخمسة')
    check(d['href'] == 'https://lovable.dev/' and d['target'] == '_blank' and 'noopener' in d['rel'], f'{tag}: الرابط الرسمي في نافذة جديدة')
    check(d['refs'] == ['https://lovable.dev/', 'https://docs.lovable.dev/', 'https://lovable.dev/terms'], f'{tag}: المراجع الرسمية الثلاثة')
    # الخطوات التفاعلية
    sel = f'{CUR} .lv-step[data-lvstep="2"]'
    await pg.eval_on_selector(sel, 'e => e.scrollIntoView({block:"center"})')
    if mobile: await pg.tap(sel)
    else: await pg.click(sel)
    st = await pg.evaluate(f"""() => ({{ p: [...document.querySelectorAll('{CUR} .lv-step')].map(b => b.getAttribute('aria-pressed')),
        at: getComputedStyle(document.querySelector('{CUR} .lv-flow')).getPropertyValue('--lv-at').trim(),
        done: document.querySelectorAll('{CUR} .lv-flow li.done').length }})""")
    check(st['p'] == ['false', 'false', 'true', 'false'] and st['at'] == '2' and st['done'] == 2, f'{tag}: الخطوات التفاعلية تبرز الخطوة المختارة وتحرك مؤشر التقدم')
    # النسخ
    btn = f'{CUR} .lv-try [data-copy]'
    await pg.eval_on_selector(btn, 'e => e.scrollIntoView({block:"center"})')
    await pg.click(btn); await pg.wait_for_timeout(250)
    lbl = await pg.text_content(f'{btn} .lbl'); clip = await pg.evaluate('() => navigator.clipboard.readText()')
    check(lbl == 'تم النسخ' and clip == PROMPT, f'{tag}: زر النسخ ينسخ نموذج البرومبت كاملًا')
    if SHOTS and not tag.startswith('journey'):
        await pg.evaluate('() => window.scrollTo(0,0)'); await pg.wait_for_timeout(250)
        await pg.screenshot(path=os.path.join(SHOTS, f'{tag}-lovable-top.png'))
        await pg.screenshot(path=os.path.join(SHOTS, f'{tag}-lovable-full.png'), full_page=True)
    # بطاقة المراجع
    await goto_title(pg, 'المراجع الرسمية')
    rf = await pg.evaluate(f"() => [...document.querySelectorAll('{CUR} .rf-lv a')].map(a => a.href)")
    check(rf[:3] == ['https://lovable.dev/', 'https://docs.lovable.dev/', 'https://lovable.dev/terms'], f'{tag}: بطاقة Lovable في صفحة المراجع')

async def closing_checks(pg, tag):
    await goto_title(pg, 'كلمة ختامية')
    c = await pg.evaluate(f"""() => ({{ g: document.querySelector('{CUR} .cl-greet').textContent, body: [...document.querySelectorAll('{CUR} .cl-word p')].map(p => p.textContent),
        role: document.querySelector('{CUR} .name-r').textContent }})""")
    check(c['g'] == GREET_NEW, f'{tag}: تحية الكلمة الختامية الجديدة')
    check(len(c['body']) == 5 and c['body'][1].startswith('جاءت مبادرة «القيادة الذكية»') and c['role'] == 'مديرة المدرسة', f'{tag}: بقية الكلمة دون تغيير')
    return c

async def run(b, role, mode, mobile=False):
    tag = f'{mode}-{role}-{"m" if mobile else "d"}'
    ctx = await (newctx(b, 390, 844, True) if mobile else newctx(b))
    pg = await page(ctx, tag)
    await open_booklet(pg, role, mode)
    kinds = await all_pages(pg, tag, shots=(role == 'all'))
    check('lovable' in kinds and 'guide' in kinds, f'{tag}: صفحتا الموضوعين الإثرائيين ضمن صفحات المسار')
    await lovable_checks(pg, tag, mobile)
    await closing_checks(pg, tag)
    if role in ('teach', 'all'):
        n = await pg.evaluate("() => [document.querySelectorAll('#sl-booklet .screen.lib .pl').length, document.querySelectorAll('#sl-booklet .screen.lib .pl [data-copy]').length]")
        check(n == [26, 26], f'{tag}: المكتبة 26 برومبتًا بأزرار نسخها')
    else:
        lib = await pg.evaluate("() => [...document.querySelectorAll('#toc .stop b')].some(x => x.textContent.includes('مكتبتي'))")
        check(not lib, f'{tag}: المكتبة خاصة بمسار المعلمة كما هي')
    if mode == 'journey':
        m = await pg.evaluate("() => [...document.querySelectorAll('#sl-booklet .screen')].filter(p => !p.hidden).map(p => p.dataset.kind).slice(-2)")
        check(m == ['closing', 'measure'], f'{tag}: صفحة قياس الأثر بعد الكلمة الختامية كما هي')
    if SHOTS and role == 'all':
        await goto_title(pg, 'كلمة ختامية'); await pg.evaluate('() => window.scrollTo(0,0)'); await pg.wait_for_timeout(250)
        await pg.screenshot(path=os.path.join(SHOTS, f'{tag}-closing-word.png'), full_page=True)
    await ctx.close()

async def home_checks(b):
    for w, h, mob in ((390, 844, True), (1366, 860, False)):
        tag = f'home-{w}'
        ctx = await newctx(b, w, h, mob); pg = await page(ctx, tag)
        await pg.goto(U); await pg.wait_for_selector('.u-desc')
        d = await pg.evaluate("""() => ({ desc: document.querySelector('.u-desc').textContent, intro: [...document.querySelectorAll('.u-intro p')].map(p => p.textContent),
            tags: [...document.querySelectorAll('.u-intro-tag, .u-card-tag')].map(x => x.textContent.trim()), foot: document.querySelectorAll('.sl-foot').length,
            html: document.body.innerText, sw: document.documentElement.scrollWidth, vw: innerWidth, meta: document.querySelector('meta[name=description]').content,
            credit: document.querySelector('.u-credit-n').textContent })""")
        check(d['desc'] == DESC_NEW and DESC_OLD not in d['html'], f'{tag}: العنوان الفرعي الجديد، ولا أثر للنص القديم')
        check(d['intro'] == INTRO, f'{tag}: «عن المبادرة» بالفقرات الثلاث المعتمدة حرفيًا')
        check(d['tags'] == ['المنطلق', 'الدليل التفاعلي', 'الرحلة المعرفية'], f'{tag}: وسوم الفقرات تناسب محتواها الجديد')
        check(d['foot'] == 0 and d['credit'] == 'هيفاء خالد الثبيتي', f'{tag}: لا تذييل مكرر على الغلاف (الإسناد موجود فيه)')
        check(d['sw'] <= d['vw'], f'{tag}: لا تمرير أفقي في الغلاف و«عن المبادرة»')
        if SHOTS:
            await pg.screenshot(path=os.path.join(SHOTS, f'{tag}-cover.png'))
            await pg.eval_on_selector('#u-about', 'e => e.scrollIntoView({block:"start"})'); await pg.wait_for_timeout(300)
            await pg.screenshot(path=os.path.join(SHOTS, f'{tag}-about.png'))
        await ctx.close()

async def widths(b):
    """كل صفحات الكتيب («الكل») على خمسة مقاسات"""
    for w, h in ((360, 740), (390, 844), (768, 1024), (1024, 768), (1440, 900)):
        tag = f'w{w}'
        ctx = await newctx(b, w, h, w < 600); pg = await page(ctx, tag)
        await pg.goto(U); await pg.wait_for_selector('.u-desc')
        sw = await pg.evaluate('() => document.documentElement.scrollWidth <= innerWidth')
        check(sw, f'{tag}: الغلاف دون تمرير أفقي')
        await open_booklet(pg, 'all', 'browse')
        await all_pages(pg, tag)
        if SHOTS and w in (360, 1440):
            await goto_title(pg, 'كلمة ختامية')
            await pg.evaluate('() => window.scrollTo(0, document.documentElement.scrollHeight)'); await pg.wait_for_timeout(250)
            await pg.screenshot(path=os.path.join(SHOTS, f'{tag}-footer-closing.png'))
        await ctx.close()

async def print_check(b):
    ctx = await newctx(b); pg = await page(ctx, 'print')
    await open_booklet(pg, 'all', 'browse'); await goto_title(pg, LV_TITLE)
    await pg.emulate_media(media='print')
    v = await pg.evaluate(f"() => [getComputedStyle(document.querySelector('{CUR} .sl-foot')).display, getComputedStyle(document.querySelector('#sl-booklet .dock')).display]")
    check(v == ['grid', 'none'], 'الطباعة: يظهر التذييل ويُخفى شريط التنقل')
    await ctx.close()

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        await home_checks(b)
        for role in ('prin', 'admin', 'teach', 'stud', 'all'):
            await run(b, role, 'browse', mobile=False)
        for role in ('prin', 'admin', 'teach', 'stud'):
            await run(b, role, 'journey', mobile=False)
        for role in ('teach', 'all'):
            await run(b, role, 'browse', mobile=True)
        await run(b, 'prin', 'journey', mobile=True)
        await widths(b)
        await print_check(b)
        await b.close()
    check(not ERR, f'لا أخطاء JavaScript ({len(ERR)})' + ('' if not ERR else ' — ' + ' | '.join(ERR[:5])))
    check(not EXT, f'لا طلبات خارجية تلقائية ({len(EXT)})' + ('' if not EXT else ' — ' + ' | '.join(EXT[:5])))
    ok = sum(1 for c, _ in R if c)
    print(f'\nCONTENT-UPDATE: {ok}/{len(R)}')
    sys.exit(0 if ok == len(R) else 1)

asyncio.run(main())
