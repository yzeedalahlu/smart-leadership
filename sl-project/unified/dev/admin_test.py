"""
لوحة القيادة المدرسية · اختبار المرحلة الأولى (Playwright + Google Chrome)
----------------------------------------------------------------------------
يتحقق من:
 1) الدخول التجريبي: رسائل التحقق، وإظهار كلمة المرور وإخفاؤها، والاستعادة، وعدم حفظ البريد أو كلمة المرور.
 2) الأقسام الأربعة فقط والتنقل بينها، والترحيب، وآخر تحديث، والتحديث، والخروج، والدليل.
 3) صحة الحسابات: كل الأرقام المعروضة تُعاد حسابها هنا في Python بشكل مستقل من الصفوف
    نفسها (بتعريفات عروض قاعدة البيانات وتقريب PostgreSQL)، لعدة تركيبات من المسار والفترة.
 4) تطابق الرسوم مع البيانات (قيم الأشرطة والأعمدة).
 5) القراءة التحليلية: حالات التحسن والثبات والانخفاض والتعادل وعدم الكفاية وانعدام البيانات.
 6) السجل: البحث والتصفية والمسح ورسالة عدم وجود نتائج والتفاصيل للقراءة فقط و«عرض المزيد».
 7) معاينات التقارير الخمس، والتحميل معطل.
 8) المقاسات 360 و390 و768 و1024 و1440 دون تمرير أفقي، وأحجام الأزرار.
 9) لا أخطاء JavaScript ولا طلبات خارجية.
النموذج التجريبي (?demo=) دون اتصال؛ والنسخة الفعلية في admin_live_test.py.
التشغيل من مجلد sl-project:  python3 -m http.server 8765 &   ثم   python3 unified/dev/admin_test.py [مجلد_اللقطات]
"""
import asyncio, json, os, re, sys
from datetime import datetime, timedelta, timezone
from decimal import Decimal, ROUND_HALF_UP
from playwright.async_api import async_playwright

BASE = os.environ.get('SL_BASE', 'http://localhost:8765/'); UA = BASE + 'unified/admin/index.html'; U = UA + '?demo=full'   # النموذج التجريبي (الاتصال غير مضبوط)
SHOTS = sys.argv[1] if len(sys.argv) > 1 else None
if SHOTS: os.makedirs(SHOTS, exist_ok=True)
R, ERR, EXT = [], [], []
def check(c, label): R.append((bool(c), label)); print(('✔ ' if c else '✘ ') + label)

# ---------- حساب مستقل في Python ----------
def r1(x):
    if x is None: return None
    return float(Decimal(str(x)).quantize(Decimal('0.1'), rounding=ROUND_HALF_UP)) if x >= 0 else -float(Decimal(str(-x)).quantize(Decimal('0.1'), rounding=ROUND_HALF_UP))
def avg(a): return sum(a) / len(a) if a else None
RIY = timezone(timedelta(hours=3))
def day(t): return datetime.fromisoformat(t).astimezone(RIY).date().isoformat() if t else None
TRACK_APPS = {'prin': ['copilot', 'automate', 'lists'], 'admin': ['copilot', 'automate', 'lists'], 'teach': ['reading', 'whiteboard', 'notebook'], 'stud': ['reading', 'whiteboard', 'notebook']}
APPS = ['copilot', 'automate', 'lists', 'reading', 'whiteboard', 'notebook']
TRACKS = ['prin', 'teach', 'stud', 'admin']
def rng(f, asof):
    today = datetime.fromisoformat(day(asof))
    if f['period'] == '7': return ((today - timedelta(days=6)).date().isoformat(), today.date().isoformat())
    if f['period'] == '30': return ((today - timedelta(days=29)).date().isoformat(), today.date().isoformat())
    if f['period'] == 'month': return (today.date().isoformat()[:8] + '01', today.date().isoformat())
    if f['period'] == 'custom': return (f['from'], f['to'])
    return (None, None)
def filt(rows, f, asof):
    a, b = rng(f, asof)
    return [x for x in rows if (f['track'] == 'all' or x['track'] == f['track']) and (not a or day(x['started_at']) >= a) and (not b or day(x['started_at']) <= b)]
def summ(rows):
    c = [x for x in rows if x['status'] == 'completed']
    pre = r1(avg([x['pre_correct'] * 100 / 6 for x in c])); post = r1(avg([x['post_correct'] * 100 / 6 for x in c]))
    return dict(total=len(rows), completed=len(c), incomplete=len(rows) - len(c), rate=r1(100 * len(c) / len(rows)) if rows else None,
                certs=sum(1 for x in rows if x['certificate_status'] == 'valid'), n=len(c), pre=pre, post=post, diff=r1(post - pre) if c else None,
                up=sum(1 for x in c if x['post_correct'] > x['pre_correct']), same=sum(1 for x in c if x['post_correct'] == x['pre_correct']),
                down=sum(1 for x in c if x['post_correct'] < x['pre_correct']))
def by_app(rows):
    c = [x for x in rows if x['status'] == 'completed']; out = []
    for a in APPS:
        v = [(x['pre_by_app'][TRACK_APPS[x['track']].index(a)], x['post_by_app'][TRACK_APPS[x['track']].index(a)]) for x in c if a in TRACK_APPS[x['track']]]
        pre = r1(avg([p * 50 for p, q in v])); post = r1(avg([q * 50 for p, q in v]))
        out.append(dict(app=a, n=len(v), pre=pre, post=post, diff=r1(post - pre) if v else None))
    return out
def pc(v): return '—' if v is None else (str(int(v)) if float(v).is_integer() else str(v)) + '%'
def num(v): return None if v is None else (int(v) if float(v).is_integer() else v)
def pts(v): return '—' if v is None else ('+' if v > 0 else '') + str(num(v))

async def newctx(b, w=1366, h=900, mobile=False):
    return await b.new_context(viewport={'width': w, 'height': h}, is_mobile=mobile, has_touch=mobile, device_scale_factor=1, locale='ar-SA')
async def page(ctx, tag):
    pg = await ctx.new_page()
    pg.on('pageerror', lambda e: ERR.append(f'{tag}: {e}'))
    pg.on('console', lambda m: m.type == 'error' and ERR.append(f'{tag} console: {m.text}'))
    pg.on('request', lambda r: None if (r.url.startswith(BASE) or r.url.startswith('data:')) else EXT.append(r.url))
    return pg
async def login(pg, url=U):
    await pg.goto(url); await pg.wait_for_selector('#lgEmail')
    await pg.fill('#lgEmail', 'principal@example.com'); await pg.fill('#lgPass', 'demo-pass'); await pg.click('#lgForm button[type=submit]')
    await pg.wait_for_selector('#adMain .ad-kpis')
async def setf(pg, track, period, a='', b=''):
    await pg.select_option('#adTrack', track); await pg.select_option('#adPeriod', period)
    if period == 'custom':
        await pg.fill('#adFrom', a); await pg.dispatch_event('#adFrom', 'change'); await pg.fill('#adTo', b); await pg.dispatch_event('#adTo', 'change')
    await pg.wait_for_timeout(100)
async def sec(pg, s): await pg.click(f'.ad-nav [data-sec={s}]'); await pg.wait_for_timeout(120)
txt = lambda pg, s: pg.eval_on_selector(s, 'e => e.textContent.trim()')

async def t_login(b):
    ctx = await newctx(b, 390, 844, True); pg = await page(ctx, 'login')
    await pg.goto(U); await pg.wait_for_selector('#lgEmail')
    check(await txt(pg, '#lgTitle') == 'لوحة القيادة المدرسية' and await pg.is_visible('.ad-login-mark') and await pg.is_visible('.ad-login .ad-moe'), 'الدخول: الشعار والعنوان «لوحة القيادة المدرسية»')
    check(not await pg.query_selector('text=إنشاء حساب') and not await pg.query_selector('text=تسجيل حساب'), 'الدخول: لا تسجيل حساب جديد')
    await pg.click('#lgForm button[type=submit]')
    check('البريد' in await txt(pg, '#lgErr') and await pg.get_attribute('#lgEmail', 'aria-invalid') == 'true', 'الدخول: رسالة واضحة عند ترك البريد فارغًا')
    await pg.fill('#lgEmail', 'principal@example.com'); await pg.click('#lgForm button[type=submit]')
    check('كلمة المرور' in await txt(pg, '#lgErr'), 'الدخول: رسالة واضحة عند ترك كلمة المرور فارغة')
    await pg.fill('#lgPass', 'secret123'); await pg.click('#lgEye')
    t1 = await pg.get_attribute('#lgPass', 'type'); l1 = await txt(pg, '#lgEye span')
    await pg.click('#lgEye'); t2 = await pg.get_attribute('#lgPass', 'type')
    check(t1 == 'text' and l1 == 'إخفاء' and t2 == 'password', 'الدخول: زر إظهار كلمة المرور وإخفائها بنص واضح')
    await pg.click('#lgForgot'); await pg.fill('#lgResetEmail', 'x@example.com'); await pg.click('#lgResetForm button[type=submit]')
    check('تجريبي' in await txt(pg, '#lgResetMsg'), 'الدخول: خيار استعادة كلمة المرور (نموذج دون إرسال)')
    await pg.click('#lgResetClose')
    if SHOTS: await pg.screenshot(path=os.path.join(SHOTS, 'm-01-login.png'))
    await pg.click('#lgForm button[type=submit]'); await pg.wait_for_selector('#adMain .ad-kpis')
    store = await pg.evaluate('() => JSON.stringify({...localStorage}) + JSON.stringify({...sessionStorage})')
    check('principal@example.com' not in store and 'secret123' not in store and '"sl-admin-demo-session":"1"' in store, 'الدخول: لا يُحفظ البريد ولا كلمة المرور (علامة الجلسة التجريبية فقط)')
    await pg.reload(); await pg.wait_for_selector('#adMain .ad-kpis')
    check(True, 'الدخول: تبقى الجلسة التجريبية بعد تحديث الصفحة')
    await pg.click('[data-logout]'); await pg.wait_for_selector('#lgEmail', state='visible')
    store = await pg.evaluate('() => JSON.stringify({...sessionStorage})')
    check('sl-admin' not in store and await pg.eval_on_selector('#adApp', 'e => e.innerHTML') == '', 'تسجيل الخروج يعيد إلى صفحة الدخول ويمحو اللوحة')
    await ctx.close()

async def t_main(b):
    ctx = await newctx(b); pg = await page(ctx, 'main')
    await login(pg)
    rows = await pg.evaluate("() => SL.admin.demo.build('full')"); asof = await pg.evaluate('() => SL.admin.demo.AS_OF')
    # الهيكل
    nav = await pg.eval_on_selector_all('.ad-nav a', 'a => a.map(x => x.textContent.trim())')
    check(nav == ['نظرة عامة', 'تحليل النتائج', 'سجل المستفيدات', 'التقارير والشواهد'], f'أربعة أقسام فقط: {nav}')
    check(await txt(pg, '#adHello') == 'مرحبًا أ. هيفاء خالد الثبيتي' and 'تابعي أثر مبادرتكِ وإنجازات المستفيدات بكل سهولة.' in await txt(pg, '.ad-hello-t'), 'الترحيب باسم المديرة والعبارة المعتمدة')
    check('2026' in await txt(pg, '#adUpd') and await pg.is_visible('[data-refresh]') and await pg.is_visible('[data-logout]'), 'تاريخ آخر تحديث وزر التحديث وزر الخروج')
    check('نسخة تجريبية — بيانات افتراضية' in await txt(pg, '.ad-demo'), 'عبارة «نسخة تجريبية — بيانات افتراضية»')
    check(await pg.is_visible('.ad-hello .ad-moe') and 'القيادة الذكية' in await txt(pg, '.ad-brand') and 'هيفاء خالد الثبيتي' in await txt(pg, '.ad-foot'), 'شعار الوزارة واسم المبادرة واسم المديرة')
    for s in ['analysis', 'records', 'reports', 'overview']:
        await sec(pg, s)
        ok = await pg.evaluate(f"() => document.querySelector('#adMain').dataset.sec === '{s}' && location.hash === '#/{s}' && document.querySelector('.ad-nav [data-sec={s}]').getAttribute('aria-current') === 'page'")
        check(ok, f'التنقل: قسم {s} مع الإشارة إلى القسم الحالي')
    await pg.click('[data-refresh]'); await pg.wait_for_timeout(300)
    check('تم تحديث البيانات' in await txt(pg, '#adToast') and await pg.evaluate("() => document.querySelector('#adMain').dataset.sec") == 'overview', 'زر التحديث يعيد تحميل البيانات ويبقى في القسم نفسه')
    await pg.click('[data-guide]'); await pg.wait_for_selector('#adDlg[open]')
    check(await pg.eval_on_selector_all('.ad-guide li', 'l => l.length') >= 4, 'دليل الاستخدام المختصر داخل اللوحة')
    await pg.click('.ad-dlg-close')

    # الحسابات لعدة تركيبات
    combos = [('all', 'all'), ('teach', 'all'), ('all', '30'), ('stud', '7'), ('admin', 'custom', '2026-11-10', '2026-11-30'), ('prin', 'month'), ('all', 'custom', '2026-12-05', '2026-11-20')]
    for cmb in combos:
        tr, per = cmb[0], cmb[1]; a, bb = (cmb[2], cmb[3]) if per == 'custom' else ('', '')
        f = {'track': tr, 'period': per, 'from': min(a, bb) if a else '', 'to': max(a, bb) if a else ''}
        tag = f'{tr}/{per}' + (f' {a}..{bb}' if a else '')
        await sec(pg, 'overview'); await setf(pg, tr, per, a, bb)
        rs = filt(rows, f, asof); s = summ(rs)
        k = await pg.evaluate("() => Object.fromEntries([...document.querySelectorAll('[data-kpi]')].map(e => [e.dataset.kpi, e.textContent.trim()]))")
        exp = {'total': str(s['total']), 'completed': str(s['completed']), 'certs': str(s['certs']), 'rate': '—' if s['rate'] is None else f"{num(s['rate'])}%", 'incomplete': str(s['incomplete'])}
        if s['n']: exp['diff'] = pts(s['diff'])
        check(all(k.get(x) == v for x, v in exp.items()), f'[{tag}] المؤشرات الرئيسية مطابقة للحساب المستقل {exp}')
        bars = await pg.evaluate("() => [...document.querySelectorAll('#adMain .ad-impact .ad-pp-bar i')].map(i => +i.dataset.v)")
        check((not s['n'] and bars == []) or bars == [s['pre'], s['post']], f'[{tag}] شريطا القبلي والبعدي = {s["pre"]} و{s["post"]}')
        tc = await pg.evaluate("() => [...document.querySelectorAll('.ad-counts li')].map(l => [...l.querySelectorAll('i')].map(i => +i.dataset.v))")
        check(tc == [[len([x for x in rs if x['track'] == t]), len([x for x in rs if x['track'] == t and x['status'] == 'completed'])] for t in TRACKS], f'[{tag}] توزيع المسارات مطابق')
        tl = await pg.evaluate("() => [...document.querySelectorAll('.ad-tl-c i')].reduce((s, i) => s + +i.dataset.v, 0)")
        check(tl == s['total'], f'[{tag}] مجموع النشاط الزمني = إجمالي المشاركات ({s["total"]})')
        await sec(pg, 'analysis')
        tiles = await pg.evaluate("() => Object.fromEntries([...document.querySelectorAll('[data-a]')].map(e => [e.dataset.a, e.textContent.trim()]))")
        et = {'pre': pc(s['pre']), 'post': pc(s['post']), 'diff': pts(s['diff']), 'up': str(s['up']) if s['n'] else '—', 'same': str(s['same']) if s['n'] else '—', 'down': str(s['down']) if s['n'] else '—'}
        check(tiles == et, f'[{tag}] التحليل العام مطابق {et}')
        groups = await pg.evaluate("() => [...document.querySelectorAll('.ad-groups .ad-group')].map(g => ({ n: +g.querySelector('[data-n]').textContent, v: [...g.querySelectorAll('.ad-pp-bar i')].map(i => +i.dataset.v) }))")
        exp_t = [summ([x for x in rs if x['track'] == t]) for t in TRACKS]; exp_a = by_app(rs)
        check([g['n'] for g in groups[:4]] == [x['n'] for x in exp_t] and all(g['v'] == ([x['pre'], x['post']] if x['n'] else []) for g, x in zip(groups[:4], exp_t)), f'[{tag}] تحليل المسارات مطابق')
        check([g['n'] for g in groups[4:]] == [x['n'] for x in exp_a] and all(g['v'] == ([x['pre'], x['post']] if x['n'] else []) for g, x in zip(groups[4:], exp_a)), f'[{tag}] تحليل التطبيقات الستة مطابق')
        rd = await txt(pg, '.ad-reading')
        lvl = await pg.get_attribute('.ad-reading', 'data-reading')
        if s['total'] == 0: ok = lvl == 'empty'
        elif s['n'] < 5: ok = lvl == 'insufficient' and 'ارتفع' not in rd and 'انخفض متوسط' not in rd
        else:
            want = 'ارتفع' if s['diff'] >= 2 else 'انخفض' if s['diff'] <= -2 else 'بقي متوسط النتائج متقاربًا'
            ok = lvl == 'ok' and want in rd and f'({s["n"]})' in rd and 'دليلًا قاطعًا' in rd
        check(ok, f'[{tag}] القراءة التحليلية تتبع النتائج ({lvl}، n={s["n"]}، فرق={s["diff"]})')
        await sec(pg, 'records')
        cnt = await txt(pg, '#adCount')
        check(cnt == str(s['total']), f'[{tag}] السجل يعرض {s["total"]} مشاركة')
        if SHOTS and tag == 'all/all':
            for sname in ['overview', 'analysis', 'records', 'reports']:
                await sec(pg, sname); await pg.screenshot(path=os.path.join(SHOTS, f'd-{sname}.png'), full_page=True)
    await setf(pg, 'all', 'all')

    # السجل: البحث والتصفية
    await sec(pg, 'records')
    norm = lambda t: re.sub('[أإآ]', 'ا', t).replace('ى', 'ي').replace('ة', 'ه')
    await pg.fill('#adSearch', 'ريم'); await pg.wait_for_timeout(150)
    check(await txt(pg, '#adCount') == str(sum(1 for x in rows if 'ريم' in norm(x['display_name']))), 'السجل: البحث بالاسم')
    check(await pg.evaluate("() => document.activeElement.id") == 'adSearch', 'السجل: يبقى التركيز في حقل البحث أثناء الكتابة')
    await pg.fill('#adSearch', 'اسم غير موجود'); await pg.wait_for_timeout(150)
    check('لا توجد نتائج مطابقة' in await txt(pg, '#adMain .ad-empty'), 'السجل: رسالة عدم وجود نتائج مطابقة')
    await pg.click('#adMain .ad-empty [data-clear]'); await pg.wait_for_timeout(150)
    check(await txt(pg, '#adCount') == str(len(rows)) and await pg.input_value('#adSearch') == '', 'السجل: زر مسح عوامل التصفية')
    await pg.select_option('#adDone', 'done'); await pg.select_option('#adCert', 'none'); await pg.wait_for_timeout(150)
    check(await txt(pg, '#adCount') == str(sum(1 for x in rows if x['status'] == 'completed' and x['certificate_status'] != 'valid')), 'السجل: التصفية بحالة الإتمام والشهادة معًا')
    await pg.select_option('#adDone', 'open'); await pg.select_option('#adCert', 'all'); await setf(pg, 'stud', '30')
    exp = sum(1 for x in filt(rows, {'track': 'stud', 'period': '30', 'from': '', 'to': ''}, asof) if x['status'] != 'completed')
    check(await txt(pg, '#adCount') == str(exp), 'السجل: التصفية بالمسار والفترة وحالة الإتمام')
    await pg.click('.ad-rtools [data-clear]'); await pg.wait_for_timeout(150)
    check(await pg.input_value('#adTrack') == 'all' and await pg.input_value('#adPeriod') == 'all' and await pg.input_value('#adDone') == 'all', 'السجل: المسح يعيد كل عوامل التصفية')
    vis = await pg.evaluate("() => document.querySelectorAll('.ad-table tbody tr').length")
    await pg.click('[data-more]'); await pg.wait_for_timeout(150)
    vis2 = await pg.evaluate("() => document.querySelectorAll('.ad-table tbody tr').length")
    check(vis == 20 and vis2 == 40, f'السجل: «عرض المزيد» ({vis} ثم {vis2})')
    # التفاصيل
    x = next(r for r in rows if r['status'] == 'completed' and r['certificate_status'] == 'valid')
    await pg.fill('#adSearch', x['display_name']); await pg.wait_for_timeout(150)
    await pg.click(f'[data-person="{x["id"]}"] >> visible=true'); await pg.wait_for_selector('#adDlg[open]')
    body = await txt(pg, '#adDlgBody')
    check(x['display_name'] in body and x['certificate_ref'] in body and f"{x['pre_percent']}%" in body and f"{x['post_percent']}%" in body, 'التفاصيل: الاسم والنتائج والرقم المرجعي')
    check(x['id'] not in body and 'token' not in body.lower() and await pg.evaluate("() => document.querySelectorAll('#adDlgBody input, #adDlgBody textarea, #adDlgBody [data-delete], #adDlgBody [data-edit]').length") == 0 and 'لا يمكن تعديل' in body, 'التفاصيل: قراءة فقط، دون رموز سرية أو معرّفات تقنية')
    await pg.keyboard.press('Escape'); await pg.wait_for_timeout(100)
    check(await pg.evaluate("() => !document.querySelector('#adDlg').open && document.activeElement.dataset.person !== undefined"), 'التفاصيل: الإغلاق بـ Esc وعودة التركيز إلى الاسم')
    await pg.click('.ad-rtools [data-clear]')

    # التقارير
    await sec(pg, 'reports')
    cards = await pg.eval_on_selector_all('.ad-report h2', 'h => h.map(x => x.textContent)')
    check(cards == ['التقرير الشامل للمبادرة', 'تقرير قياس الأثر', 'كشف المستفيدات', 'كشف الشهادات الصادرة'], 'التقارير: أربع بطاقات بالمسميات المطلوبة')
    check(await pg.evaluate("() => [...document.querySelectorAll('.ad-report')].every(r => r.querySelector('.ad-rp-d').textContent.length > 30)"), 'التقارير: وصف مختصر لكل تقرير')
    # [الإصدار النهائي] التحميل صار فعليًا: زر تحميل مفعّل لكل صيغة (يُختبر الملف نفسه في final_e2e_test.py)
    check(await pg.evaluate("() => [...document.querySelectorAll('.ad-rp-act [data-export]')].length === 5 && [...document.querySelectorAll('.ad-rp-act [data-export]')].every(b => !b.disabled)"), 'التقارير: زر تحميل مفعّل لكل صيغة (5)')
    s = summ(rows)
    for rid, fmt in [('full', 'PDF'), ('impact', 'PDF'), ('people', 'Excel'), ('certs', 'PDF'), ('certs', 'Excel')]:
        await pg.click(f'[data-preview="{rid}"][data-fmt="{fmt}"]'); await pg.wait_for_selector('#adDlg[open]')
        d = await txt(pg, '#adDlgBody')
        if rid == 'full': ok = all(t in d for t in ['التعريف بالمبادرة', 'أهداف المبادرة', 'وج للطفولة المبكرة', 'هيفاء خالد الثبيتي', 'إحصائيات الشهادات', 'القراءة التحليلية', 'التوصيات']) and await pg.evaluate("() => document.querySelectorAll('.rp-page').length") == 5 and await pg.is_visible('.rp-cover img')
        elif rid == 'impact': ok = all(t in d for t in ['نتائج القياس القبلي والبعدي', 'تحليل المسارات الأربعة', 'تحليل التطبيقات الستة', 'القراءة التحليلية'])
        elif rid == 'people': ok = await pg.evaluate("() => document.querySelectorAll('.xl-t tbody tr').length") == len(rows)
        else: ok = await pg.evaluate("() => document.querySelectorAll('.rp-table tbody tr, .xl-t tbody tr').length") == s['certs']
        check(ok and 'نسخة تجريبية' in d or (ok and rid in ('people', 'certs')), f'التقارير: معاينة {rid} {fmt} ببيانات اللوحة نفسها')
        if SHOTS and fmt == 'PDF' and rid == 'full': await pg.screenshot(path=os.path.join(SHOTS, 'd-preview-full.png'))
        if SHOTS and rid == 'people': await pg.screenshot(path=os.path.join(SHOTS, 'd-preview-people.png'))
        await pg.click('.ad-dlg-close')
    await sec(pg, 'overview'); await pg.click('.ad-quick [data-preview=full]'); await pg.wait_for_selector('#adDlg[open]')
    check('التقرير الشامل للمبادرة' in await txt(pg, '#dlgTitle'), 'الوصول السريع: زر «التقرير الشامل للمبادرة» بنقرة واحدة')
    await pg.click('.ad-dlg-close')
    await ctx.close()

async def t_narrative(b):
    ctx = await newctx(b); pg = await page(ctx, 'narr'); await login(pg)
    res = await pg.evaluate("""() => {
      const N = SL.admin.views.names(), R = SL.admin.narrative.reading;
      const S = (o) => Object.assign({ total: 20, completed: 12, incomplete: 8, n: 12, avgPre: 50, avgPost: 50, diff: 0, improved: 4, same: 4, sameFull: 0, declined: 4, certs: 10, completedNoCert: 2, rate: 60, stages: {started:0,pre:0,ack:0} }, o);
      const T = (d) => ['prin','teach','stud','admin'].map((t,i) => ({ track: t, total: 5, n: 4, avgPre: 50, avgPost: 50 + d[i], diff: d[i] }));
      const Ap = (p) => ['copilot','automate','lists','reading','whiteboard','notebook'].map((a,i) => ({ app: a, n: 6, avgPre: 50, avgPost: p[i], diff: p[i] - 50 }));
      const j = r => r.paragraphs.join(' ') + ' | ' + r.recs.join(' ');
      return {
        up: j(R(S({ avgPre: 50, avgPost: 70, diff: 20, improved: 9, declined: 1 }), T([5, 12, 3, 1]), Ap([60,62,58,80,85,55]), N)),
        flat: j(R(S({ avgPre: 60, avgPost: 61.2, diff: 1.2 }), T([1, 0, -1, 0.5]), Ap([60,60,60,60,60,60]), N)),
        down: j(R(S({ avgPre: 70, avgPost: 60, diff: -10, improved: 1, declined: 9 }), T([-5, -12, -3, -1]), Ap([60,62,58,70,65,40]), N)),
        tie: j(R(S({ avgPre: 50, avgPost: 60, diff: 10 }), T([8, 8, 3, 1]), Ap([70,90,58,90,85,55]), N)),
        few: R(S({ total: 6, n: 3, completed: 3, incomplete: 3 }), T([0,0,0,0]), Ap([0,0,0,0,0,0]), N),
        empty: R(S({ total: 0, n: 0 }), [], [], N),
        smalltrack: j(R(S({ avgPre: 50, avgPost: 70, diff: 20 }), T([5, 12, 3, 1]).map((t, i) => i === 0 ? Object.assign(t, { n: 2 }) : t), Ap([60,62,58,80,85,55]), N))
      };
    }""")
    check('ارتفع متوسط النتائج' in res['up'] and 'مسار المعلمة الذكية أكبر فرق' in res['up'] and 'Microsoft Whiteboard أعلى متوسط' in res['up'] and 'مزيد من الدعم لتطبيق OneNote Class Notebook' in res['up'], 'القراءة: حالة التحسن (المسار الأكبر فرقًا، وأعلى تطبيق، والتطبيق الذي يحتاج دعمًا)')
    check('متقاربًا' in res['flat'] and 'ارتفع' not in res['flat'] and 'تحسن في' not in res['flat'] and 'لم يسجّل أي مسار فرقًا إيجابيًا' in res['flat'] and 'تساوى' in res['flat'], 'القراءة: حالة الثبات دون عبارات نجاح، والتعادل في التطبيقات')
    check('انخفض متوسط النتائج' in res['down'] and 'يستدعي المراجعة' in res['down'] and 'ارتفع' not in res['down'] and 'مع انخفاض عن القياس القبلي' in res['down'], 'القراءة: حالة الانخفاض بلغة محايدة وتوصية بالمراجعة')
    check('وتساوى مسار المعلمة الذكية ومسار القيادة المدرسية' in res['tie'] or ('وتساوى' in res['tie'] and 'مسار القيادة المدرسية' in res['tie'] and 'مسار المعلمة الذكية' in res['tie']), 'القراءة: التعادل بين المسارين يُذكر صراحة')
    check(res['few']['level'] == 'insufficient' and 'غير كافٍ' not in ''.join(res['few']['paragraphs']) or ('أقل من الحد الأدنى' in res['few']['paragraphs'][0]), 'القراءة: عدم كفاية البيانات دون استنتاجات')
    check(res['empty']['level'] == 'empty' and not res['empty']['recs'], 'القراءة: انعدام المشاركات')
    check('لم تكتمل فيه 3 مشاركات على الأقل: مسار القيادة المدرسية' in res['smalltrack'], 'القراءة: استبعاد المسار ذي العينة الصغيرة مع ذكره')
    await ctx.close()

async def t_scenarios(b):
    ctx = await newctx(b, 390, 844, True); pg = await page(ctx, 'empty')
    await login(pg, UA + '?demo=empty')
    k = await pg.evaluate("() => Object.fromEntries([...document.querySelectorAll('[data-kpi]')].map(e => [e.dataset.kpi, e.textContent.trim()]))")
    check(k == {'total': '0', 'completed': '0', 'certs': '0', 'rate': '—', 'incomplete': '0'} and await pg.is_visible('.ad-tl .ad-nodata, #ov-time ~ .ad-nodata, .ad-card .ad-nodata'), 'بلا مشاركات: أصفار و«—» ورسائل واضحة دون أخطاء')
    await sec(pg, 'analysis'); check(await pg.get_attribute('.ad-reading', 'data-reading') == 'empty', 'بلا مشاركات: القراءة التحليلية توضح عدم توفر البيانات')
    await sec(pg, 'records'); check('لا توجد مشاركات' in await txt(pg, '.ad-empty'), 'بلا مشاركات: السجل يوضح ذلك')
    await sec(pg, 'reports'); await pg.click('[data-preview=people]'); await pg.wait_for_selector('#adDlg[open]')
    check('لا توجد بيانات' in await txt(pg, '#adDlgBody'), 'بلا مشاركات: معاينة الكشف فارغة بوضوح'); await pg.click('.ad-dlg-close')
    if SHOTS: await sec(pg, 'overview'); await pg.screenshot(path=os.path.join(SHOTS, 'm-empty-overview.png'), full_page=True)
    await ctx.close()
    ctx = await newctx(b); pg = await page(ctx, 'few'); await login(pg, UA + '?demo=few')
    check('غير كافٍ' in await txt(pg, '[data-short]'), 'نتائج غير كافية: تنبيه في بطاقة قياس الأثر')
    await sec(pg, 'analysis'); check(await pg.get_attribute('.ad-reading', 'data-reading') == 'insufficient', 'نتائج غير كافية: لا قراءة استنتاجية')
    check(await pg.eval_on_selector_all('.ad-warn', 'w => w.length') >= 1, 'نتائج غير كافية: تنبيه «العدد غير كافٍ للمقارنة» في المسارات')
    if SHOTS: await pg.screenshot(path=os.path.join(SHOTS, 'd-few-analysis.png'), full_page=True)
    await ctx.close()

async def t_sizes(b):
    for w, h in ((360, 740), (390, 844), (768, 1024), (1024, 768), (1440, 900)):
        mob = w < 700
        ctx = await newctx(b, w, h, mob); pg = await page(ctx, f'w{w}'); await login(pg)
        bad = []
        for s in ['overview', 'analysis', 'records', 'reports']:
            await sec(pg, s)
            if await pg.evaluate('() => document.documentElement.scrollWidth > innerWidth'): bad.append(s)
            if SHOTS and w == 390: await pg.screenshot(path=os.path.join(SHOTS, f'm-{s}.png'), full_page=True)
        await pg.click('[data-preview=full]'); await pg.wait_for_selector('#adDlg[open]')
        if await pg.evaluate("() => { const d = document.querySelector('#adDlgBody'); return d.scrollWidth > d.clientWidth + 1 }"): bad.append('preview')
        if SHOTS and w == 390: await pg.screenshot(path=os.path.join(SHOTS, 'm-preview-full.png'))
        await pg.click('.ad-dlg-close')
        await sec(pg, 'records')
        p = await pg.query_selector('.ad-name >> visible=true'); await p.click(); await pg.wait_for_selector('#adDlg[open]')
        if await pg.evaluate("() => { const d = document.querySelector('#adDlgBody'); return d.scrollWidth > d.clientWidth + 1 }"): bad.append('person')
        if SHOTS and w == 390: await pg.screenshot(path=os.path.join(SHOTS, 'm-person.png'))
        await pg.click('.ad-dlg-close')
        check(not bad, f'{w}px: لا تمرير أفقي في الأقسام والنوافذ{" — " + str(bad) if bad else ""}')
        small = await pg.evaluate("() => [...document.querySelectorAll('.ad-nav a, .ad-btn, .ad-bar-act button, select, input')].filter(e => e.offsetParent && e.getBoundingClientRect().height < 42).map(e => e.textContent.trim() || e.id)")
        check(not small, f'{w}px: الأزرار والحقول بارتفاع مريح (44px تقريبًا أو أكثر){" — " + str(small[:4]) if small else ""}')
        iconly = await pg.evaluate("() => [...document.querySelectorAll('button, a')].filter(e => e.offsetParent && !e.textContent.trim()).length")
        check(iconly == 0, f'{w}px: لا أزرار بأيقونة دون نص')
        await ctx.close()

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        await t_login(b); await t_main(b); await t_narrative(b); await t_scenarios(b); await t_sizes(b)
        await b.close()
    check(not ERR, f'لا أخطاء JavaScript ({len(ERR)})' + ('' if not ERR else ' — ' + ' | '.join(ERR[:5])))
    check(not EXT, f'لا طلبات خارجية ({len(EXT)})' + ('' if not EXT else ' — ' + ' | '.join(EXT[:5])))
    ok = sum(1 for c, _ in R if c)
    print(f'\nADMIN-PHASE1: {ok}/{len(R)}')
    sys.exit(0 if ok == len(R) else 1)

asyncio.run(main())
