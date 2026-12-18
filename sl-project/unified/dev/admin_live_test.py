"""
لوحة القيادة المدرسية · اختبار المرحلة الثانية (الربط الفعلي والحماية) محليًا
-----------------------------------------------------------------------------
فوق قاعدة PostgreSQL محلية نُفذ عليها 001 ثم 003، وخادم المحاكاة dev/mock_supabase.py
(واجهة PostgREST ومحاكاة Supabase Auth بحسابات وهمية). يتحقق من:
 1) الدخول بالبريد وكلمة المرور، ورسائل الخطأ العربية، وحساب غير مصرح له تُرفض بياناته من القاعدة.
 2) الأرقام المعروضة = حساب مستقل من القاعدة مباشرة (psql)، والجلب على دفعات كاملة.
 3) التحديث، وانقطاع الإنترنت، وتعذر الخادم، وانتهاء الجلسة وتجديدها، والخروج.
 4) استعادة كلمة المرور (طلب الرابط، وتعيين كلمة جديدة من رابط الاستعادة).
 5) لا بيانات افتراضية في النسخة الفعلية، ولا مفاتيح سرية، ولا وصول مباشر دون صلاحية.
التشغيل من مجلد sl-project:
    python3 -m http.server 8765 &   python3 unified/dev/mock_supabase.py &
    python3 unified/dev/admin_live_test.py [مجلد_اللقطات]
"""
import asyncio, json, os, re, subprocess, sys, urllib.request
from decimal import Decimal, ROUND_HALF_UP
from playwright.async_api import async_playwright
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import sltest as T

BASE = os.environ.get('SL_BASE', 'http://localhost:8765/'); UA = BASE + 'unified/admin/index.html'
API = T.API; KEY = T.KEY
SHOTS = sys.argv[1] if len(sys.argv) > 1 else None
if SHOTS: os.makedirs(SHOTS, exist_ok=True)
R, ERR, EXT = [], [], []
ADMIN = ('principal@example.test', 'Test-Pass-123', '00000000-0000-4000-8000-00000000aa01')
STAFF = ('staff@example.test', 'Staff-Pass-456', '00000000-0000-4000-8000-00000000bb02')
def check(c, label): R.append((bool(c), label)); print(('✔ ' if c else '✘ ') + label)

def http(path, body=None, token=None, method='POST'):
    h = {'apikey': KEY, 'Content-Type': 'application/json'}
    if token: h['Authorization'] = 'Bearer ' + token
    req = urllib.request.Request(API + path, data=None if body is None else json.dumps(body).encode(), method=method, headers=h)
    try:
        with urllib.request.urlopen(req, timeout=15) as r: return r.status, json.loads(r.read() or b'{}')
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read() or b'{}')
def psql(sql):
    return subprocess.run(['psql', '-h', '/tmp', '-p', '54329', '-U', 'postgres', '-d', 'postgres', '-X', '-q', '-tA', '-F', '|'], input=sql, capture_output=True, text=True).stdout.strip()
def r1(x):
    if x is None: return None
    q = Decimal(str(abs(x))).quantize(Decimal('0.1'), rounding=ROUND_HALF_UP)
    return float(q) * (1 if x >= 0 else -1)
def num(v): return None if v is None else (int(v) if float(v).is_integer() else v)

def seed():
    T.mock('purge'); T.mock('reset')
    for em, pw, uid in (ADMIN, STAFF): T.mock('user', email=em, password=pw, id=uid, admin=em == ADMIN[0])
    plan = [('prin', 'cert', [True, False, True, False, False, False], [True, True, True, True, False, False]),
            ('prin', 'result', [True, True, False, False, False, False], [True, True, True, False, False, False]),
            ('teach', 'cert', [False, False, True, True, False, False], [True, True, True, True, True, False]),
            ('teach', 'cert', [True, True, True, True, True, True], [True, True, True, True, True, True]),
            ('teach', 'result', [True, True, True, False, False, False], [True, False, False, False, False, False]),
            ('stud', 'cert', [False, True, False, True, False, True], [True, True, False, True, True, True]),
            ('stud', 'result', [True, False, True, False, True, False], [True, False, True, False, True, False]),
            ('admin', 'cert', [False, False, False, True, True, False], [True, True, True, True, True, False]),
            ('admin', 'post', None, None), ('stud', 'booklet', None, None), ('teach', 'started', None, None)]
    names = ['أسماء تجريبية', 'بشرى تجريبية', 'جنى تجريبية', 'دعاء تجريبية', 'رنا تجريبية', 'سمر تجريبية', 'عفاف تجريبية', 'غدير تجريبية', 'فدوى تجريبية', 'كوثر تجريبية', 'منال تجريبية']
    toks = []
    for (tr, stage, pre, post), nm in zip(plan, names):
        tok = T.make_journey(tr, nm, 'result' if stage == 'cert' else stage, pre=pre, post=post)
        if stage == 'cert': T.issue(tok)   # [الإصدار الرسمي] عبر دالة الخادم
        toks.append(tok)
    st, ses = http('/auth/v1/token?grant_type=password', {'email': ADMIN[0], 'password': ADMIN[1]})
    ref = psql("select c.ref_no from certificates c join participations p on p.id = c.participation_id where p.display_name = 'سمر تجريبية'")
    http('/rest/v1/rpc/sl_admin_revoke_certificate', {'p_ref': ref, 'p_reason': 'إلغاء تجريبي'}, ses['access_token'])
    return toks

def expected():
    rows = [l.split('|') for l in psql("select p.track, p.status, coalesce(p.pre_correct::text,''), coalesce(p.post_correct::text,''), "
                                        "(select count(*) from certificates c where c.participation_id = p.id and c.status = 'valid') from participations p").splitlines()]
    c = [x for x in rows if x[1] == 'completed']
    pre = r1(sum(int(x[2]) * 100 / 6 for x in c) / len(c)); post = r1(sum(int(x[3]) * 100 / 6 for x in c) / len(c))
    return dict(total=str(len(rows)), completed=str(len(c)), certs=str(sum(int(x[4]) for x in rows)),
                rate=f"{num(r1(100 * len(c) / len(rows)))}%", incomplete=str(len(rows) - len(c)), pre=pre, post=post,
                tracks=[[sum(1 for x in rows if x[0] == t), sum(1 for x in rows if x[0] == t and x[1] == 'completed')] for t in ['prin', 'teach', 'stud', 'admin']])
def by_app_db():
    out = psql("set role service_role; select set_config('request.jwt.claims','{\"role\":\"service_role\"}',false) \\g /dev/null\n"
               "select app, sum(completed), round(sum(avg_pre_of_2 * completed) / sum(completed) * 50, 1), round(sum(avg_post_of_2 * completed) / sum(completed) * 50, 1) from sl_admin_impact_by_app group by app")
    return {l.split('|')[0]: (int(l.split('|')[1]), float(l.split('|')[2]), float(l.split('|')[3])) for l in out.splitlines() if l}

async def newctx(b, w=1366, h=900, mobile=False, page_size=None):
    ctx = await b.new_context(viewport={'width': w, 'height': h}, is_mobile=mobile, has_touch=mobile, locale='ar-SA')
    await T.use_mock(ctx)
    if page_size: await ctx.add_init_script(f'window.SL_ADMIN_PAGE = {page_size};')
    return ctx
async def page(ctx, tag):
    pg = await ctx.new_page()
    pg.on('pageerror', lambda e: ERR.append(f'{tag}: {e}'))
    # المتصفح يسجل كل رد 4xx في Console؛ ردود الرفض المقصودة (401/403/400) ليست أخطاء JavaScript
    pg.on('console', lambda m: m.type == 'error' and 'Failed to load resource' not in m.text and ERR.append(f'{tag} console: {m.text}'))
    pg.on('request', lambda r: None if (r.url.startswith(BASE) or r.url.startswith(API) or r.url.startswith('data:')) else EXT.append(r.url))
    return pg
async def login(pg, who=ADMIN, url=UA):
    await pg.goto(url); await pg.wait_for_selector('#lgEmail')
    await pg.fill('#lgEmail', who[0]); await pg.fill('#lgPass', who[1]); await pg.click('#lgForm button[type=submit]')
txt = lambda pg, s: pg.eval_on_selector(s, 'e => e.textContent.trim()')
async def kpis(pg):
    return await pg.evaluate("() => Object.fromEntries([...document.querySelectorAll('[data-kpi]')].map(e => [e.dataset.kpi, e.textContent.trim()]))")
def dash_calls(): return sum(1 for x in T.mock_log() if x['fn'] == 'sl_admin_dashboard')

async def main():
    toks = seed()
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        # ---------- الدخول والرفض ----------
        ctx = await newctx(b, 390, 844, True); pg = await page(ctx, 'login')
        await pg.goto(UA); await pg.wait_for_selector('#lgEmail')
        check(await pg.is_hidden('#lgDemo') and not await pg.query_selector('#adScenario'), 'النسخة الفعلية: لا عبارة تجريبية ولا أداة تبديل البيانات')
        await login(pg, (ADMIN[0], 'wrong-pass'))
        await pg.wait_for_function("() => document.querySelector('#lgErr').textContent.length > 0")
        check('غير صحيحة' in await txt(pg, '#lgErr'), 'كلمة مرور خاطئة: رسالة عربية واضحة')
        check('sl-admin-session' not in await pg.evaluate('() => JSON.stringify({...sessionStorage})'), 'كلمة مرور خاطئة: لا جلسة محفوظة')
        if SHOTS: await pg.screenshot(path=os.path.join(SHOTS, 'm-login-error.png'))
        await login(pg, STAFF)
        await pg.wait_for_function("() => document.querySelector('#lgNotice').textContent.includes('غير مصرح')")
        check(await pg.is_visible('#adLogin') and await pg.eval_on_selector('#adApp', 'e => e.querySelectorAll("[data-kpi]").length') == 0,
              'حساب مسجل غير مصرح له: قاعدة البيانات ترفض البيانات، وتظهر رسالة «غير مصرح» دون أي أرقام')
        check('sl-admin-session' not in await pg.evaluate('() => JSON.stringify({...sessionStorage})'), 'حساب غير مصرح له: تُمحى الجلسة')
        if SHOTS: await pg.screenshot(path=os.path.join(SHOTS, 'm-login-forbidden.png'))
        await ctx.close()

        # ---------- المديرة: البيانات الفعلية على دفعات ----------
        ctx = await newctx(b, page_size=4); pg = await page(ctx, 'admin')
        T.mock('reset'); T.mock('latency', ms=700)
        await login(pg)
        await pg.wait_for_selector('#adMain .ad-state.loading', timeout=5000)
        check('جارٍ تحميل البيانات' in await txt(pg, '#adMain'), 'حالة التحميل واضحة أثناء جلب البيانات')
        if SHOTS: await pg.screenshot(path=os.path.join(SHOTS, 'd-loading.png'))
        await pg.wait_for_selector('#adMain .ad-kpis', timeout=20000); T.mock('latency', ms=0)
        E = expected(); n = int(E['total'])
        k = await kpis(pg)
        check(all(k[x] == E[x] for x in ['total', 'completed', 'certs', 'rate', 'incomplete']), f'المؤشرات = القاعدة مباشرة: {k}')
        calls = dash_calls()
        check(calls == -(-n // 4), f'الجلب على دفعات من 4: {calls} طلبات لـ {n} مشاركة، والإحصائيات من كامل البيانات')
        check(not await pg.query_selector('.ad-demo') and 'بيانات افتراضية' not in await txt(pg, 'body'), 'لا شريط «نسخة تجريبية» في النسخة الفعلية')
        bars = await pg.evaluate("() => [...document.querySelectorAll('#adMain .ad-impact .ad-pp-bar i')].map(i => +i.dataset.v)")
        check(bars == [E['pre'], E['post']], f'القياس القبلي والبعدي = القاعدة ({E["pre"]} ← {E["post"]})')
        tc = await pg.evaluate("() => [...document.querySelectorAll('.ad-counts li')].map(l => [...l.querySelectorAll('i')].map(i => +i.dataset.v))")
        check(tc == E['tracks'], 'توزيع المسارات = القاعدة')
        check('بدء المشاركة' in await txt(pg, '#adPeriodHint'), 'توضيح أن الفترة تُحسب بتاريخ بدء المشاركة')
        if SHOTS: await pg.screenshot(path=os.path.join(SHOTS, 'd-live-overview.png'), full_page=True)
        await pg.click('[data-sec=analysis]')
        ba = by_app_db()
        groups = await pg.evaluate("() => [...document.querySelectorAll('.ad-groups.apps .ad-group')].map(g => ({ n: +g.querySelector('[data-n]').textContent, v: [...g.querySelectorAll('.ad-pp-bar i')].map(i => +i.dataset.v) }))")
        apps = ['copilot', 'automate', 'lists', 'reading', 'whiteboard', 'notebook']
        ok = all(g['n'] == ba[a][0] and abs(g['v'][0] - ba[a][1]) <= .15 and abs(g['v'][1] - ba[a][2]) <= .15 for g, a in zip(groups, apps) if a in ba)
        check(ok and len(ba) == 6, f'تحليل التطبيقات الستة = عرض المقارنة حسب التطبيق في القاعدة ({ba})')
        rd = await txt(pg, '.ad-reading')
        check('المشاركات المكتملة' in rd and 'دليلًا قاطعًا' in rd and 'حجم العينة صغير' in rd, 'القراءة التحليلية: «المشاركات»، والتنبيه إلى صغر العينة، وعدم السببية')
        check('قواعد وصفية' in await pg.eval_on_selector('.ad-explain', 'e => e.textContent'), 'توضيح أن الحدود قواعد وصفية لا معايير إحصائية رسمية')
        # السجل والتفاصيل
        await pg.click('[data-sec=records]'); await pg.fill('#adSearch', 'جنى'); await pg.wait_for_timeout(150)
        check(await txt(pg, '#adCount') == '1', 'البحث بالاسم في البيانات الفعلية')
        ref, iss = psql("select c.ref_no, to_char(c.issued_at at time zone 'Asia/Riyadh','YYYY-MM-DD') from certificates c join participations p on p.id = c.participation_id where p.display_name = 'جنى تجريبية' and c.status = 'valid'").split('|')
        await pg.click('.ad-name >> visible=true'); await pg.wait_for_selector('#adDlg[open]')
        body = await txt(pg, '#adDlgBody')
        check(ref in body and 'صادرة' in body, 'التفاصيل: الشهادة الصادرة ورقمها المرجعي من القاعدة')
        await pg.keyboard.press('Escape')
        await pg.fill('#adSearch', 'سمر'); await pg.wait_for_timeout(150)
        check('ملغاة' in await txt(pg, '#adMain .ad-rcards, #adMain .ad-table'), 'الشهادة الملغاة تظهر «ملغاة» لا «صادرة»')
        await pg.click('.ad-rtools [data-clear]')
        await pg.click('[data-sec=reports]'); await pg.click('[data-preview=certs][data-fmt=Excel]'); await pg.wait_for_selector('#adDlg[open]')
        rows = await pg.evaluate("() => [...document.querySelectorAll('.xl-t tbody tr')].map(r => r.textContent)")
        check(len(rows) == int(E['certs']) and any(ref in r and iss in r for r in rows), 'كشف الشهادات: العدد والرقم المرجعي وتاريخ الإصدار من القاعدة')
        await pg.click('.ad-dlg-close')

        # ---------- التحديث ----------
        await pg.click('[data-sec=overview]')
        upd1 = await txt(pg, '#adUpd')
        T.make_journey('stud', 'هالة تجريبية', 'started')
        await pg.wait_for_timeout(1100)
        await pg.evaluate("() => document.querySelector('#adToast').textContent = ''")
        await pg.click('[data-refresh]'); await pg.wait_for_function("() => document.querySelector('#adToast').textContent.includes('تم تحديث')")
        k = await kpis(pg)
        check(k['total'] == str(n + 1), f'زر التحديث يجلب المشاركة الجديدة ({k["total"]})')

        # ---------- انقطاع الإنترنت وتعذر الخادم ----------
        await ctx.set_offline(True)
        await pg.click('[data-refresh]'); await pg.wait_for_selector('#adMain .ad-state.error')
        s = await txt(pg, '#adMain')
        check('لا يوجد اتصال بالإنترنت' in s and await pg.is_visible('[data-retry]') and not await pg.query_selector('[data-kpi]'), 'انقطاع الإنترنت: رسالة واضحة وزر إعادة المحاولة، ولا أرقام قديمة أو افتراضية')
        if SHOTS: await pg.screenshot(path=os.path.join(SHOTS, 'd-offline.png'))
        await ctx.set_offline(False)
        await pg.click('[data-retry]'); await pg.wait_for_selector('#adMain .ad-kpis')
        check((await kpis(pg))['total'] == str(n + 1), 'إعادة المحاولة بعد عودة الاتصال تعرض البيانات')
        T.mock('fail', fn='sl_admin_dashboard', mode='down', times=1)
        await pg.click('[data-refresh]'); await pg.wait_for_selector('#adMain .ad-state.error')
        s = await txt(pg, '#adMain')
        check('تعذّر تحميل البيانات' in s and 'SQL' not in s and '503' not in s, 'تعذر الخادم: رسالة عربية بسيطة دون تفاصيل تقنية')
        await pg.click('[data-retry]'); await pg.wait_for_selector('#adMain .ad-kpis')
        check(True, 'إعادة المحاولة بعد تعذر الخادم تنجح')

        # ---------- انتهاء الجلسة ----------
        T.mock('expire')   # تنتهي رموز الدخول الحالية، ويبقى رمز التجديد صالحًا
        await pg.evaluate("() => document.querySelector('#adToast').textContent = ''")
        await pg.click('[data-refresh]'); await pg.wait_for_function("() => document.querySelector('#adToast').textContent.includes('تم تحديث')")
        check(any(x['op'] == 'refresh' and x['status'] == 200 for x in json.loads(urllib.request.urlopen(API + '/__mock/auth_log').read())), 'انتهاء رمز الدخول: تُجدد الجلسة تلقائيًا دون إزعاج المديرة')
        T.mock('expire', refresh=True)
        await pg.click('[data-refresh]'); await pg.wait_for_selector('#lgNotice:has-text("انتهت جلسة الدخول")')
        check(await pg.is_visible('#adLogin') and await pg.eval_on_selector('#adApp', 'e => e.innerHTML') == '', 'انتهاء الجلسة كليًا: العودة إلى الدخول برسالة واضحة، دون بيانات ظاهرة')
        if SHOTS: await pg.screenshot(path=os.path.join(SHOTS, 'd-session-expired.png'))
        # ---------- الخروج ----------
        await login(pg); await pg.wait_for_selector('#adMain .ad-kpis', timeout=20000)
        await pg.click('[data-logout]'); await pg.wait_for_selector('#lgNotice:has-text("تم تسجيل الخروج")')
        log = json.loads(urllib.request.urlopen(API + '/__mock/auth_log').read())
        check(log[-1]['op'] == 'logout' and 'sl-admin-session' not in await pg.evaluate('() => JSON.stringify({...sessionStorage})'), 'تسجيل الخروج: إنهاء الجلسة في الخادم ومحوها من المتصفح')
        await pg.reload(); await pg.wait_for_selector('#lgEmail')
        check(await pg.is_visible('#adLogin') and not await pg.query_selector('[data-kpi]'), 'بعد الخروج: إعادة تحميل الصفحة لا تعرض أي بيانات')
        await ctx.close()

        # ---------- الاستعادة ----------
        ctx = await newctx(b, 390, 844, True); pg = await page(ctx, 'recover')
        await pg.goto(UA); await pg.wait_for_selector('#lgEmail')
        await pg.click('#lgForgot'); await pg.fill('#lgResetEmail', ADMIN[0]); await pg.click('#lgResetForm button[type=submit]')
        await pg.wait_for_function("() => document.querySelector('#lgResetMsg').textContent.length > 0")
        m = await txt(pg, '#lgResetMsg')
        log = json.loads(urllib.request.urlopen(API + '/__mock/auth_log').read())
        check(log[-1]['op'] == 'recover' and 'إذا كان هذا البريد مسجلًا' in m, 'استعادة كلمة المرور: طلب رابط من Supabase، ورسالة لا تكشف وجود الحساب')
        st_, ses = http('/auth/v1/token?grant_type=password', {'email': ADMIN[0], 'password': ADMIN[1]})
        await pg.goto("about:blank"); await pg.goto(UA + f"#access_token={ses['access_token']}&refresh_token=x&expires_in=3600&type=recovery")
        await pg.wait_for_selector('#lgNewForm:not([hidden])')
        check('access_token' not in pg.url, 'رابط الاستعادة: يُزال رمز الدخول من الرابط فورًا')
        await pg.fill('#lgNew1', 'short'); await pg.fill('#lgNew2', 'short'); await pg.click('#lgNewForm button[type=submit]')
        check('8 أحرف' in await txt(pg, '#lgNewErr'), 'كلمة مرور جديدة قصيرة: رسالة واضحة')
        await pg.fill('#lgNew1', 'New-Pass-789'); await pg.fill('#lgNew2', 'New-Pass-780'); await pg.click('#lgNewForm button[type=submit]')
        check('غير متطابقتين' in await txt(pg, '#lgNewErr'), 'كلمتا مرور غير متطابقتين: رسالة واضحة')
        if SHOTS: await pg.screenshot(path=os.path.join(SHOTS, 'm-new-password.png'))
        await pg.fill('#lgNew2', 'New-Pass-789'); await pg.click('#lgNewForm button[type=submit]')
        await pg.wait_for_selector('#lgNotice:has-text("تم تعيين كلمة المرور")')
        await login(pg, (ADMIN[0], 'New-Pass-789')); await pg.wait_for_selector('#adMain .ad-kpis', timeout=20000)
        check(True, 'تعيين كلمة المرور الجديدة ثم الدخول بها')
        if SHOTS: await pg.screenshot(path=os.path.join(SHOTS, 'm-live-overview.png'), full_page=True)
        await pg.click('[data-logout]'); await ctx.close()
        T.mock('user', email=ADMIN[0], password=ADMIN[1], id=ADMIN[2], admin=True)

        # ---------- واجهة API المباشرة ----------
        s1, b1 = http('/rest/v1/rpc/sl_admin_dashboard', {})
        _, stf = http('/auth/v1/token?grant_type=password', {'email': STAFF[0], 'password': STAFF[1]})
        s2, b2 = http('/rest/v1/rpc/sl_admin_dashboard', {}, stf['access_token'])
        s3, b3 = http('/rest/v1/rpc/sl_admin_dashboard', {}, 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.forged')
        check(s1 == 401 and s2 == 403 and b2.get('message') == 'SL:forbidden' and s3 == 401, f'استدعاء API مباشر: دون جلسة {s1}، حساب غير مصرح {s2}، رمز مزور {s3}')
        _, adm = http('/auth/v1/token?grant_type=password', {'email': ADMIN[0], 'password': ADMIN[1]})
        s4, b4 = http('/rest/v1/rpc/sl_admin_dashboard', {'p_limit': 1000}, adm['access_token'])
        txt_all = json.dumps(b4, ensure_ascii=False)
        check(s4 == 200 and not any(t in txt_all for t in toks) and not re.search(r'[0-9a-f]{64}', txt_all) and 'answers' not in txt_all, 'بيانات المديرة لا تحوي رموز المشاركات ولا بصماتها ولا الإجابات الخام')
        await b.close()

    # ---------- لا مفاتيح سرية في ملفات اللوحة ----------
    root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
    leak = []
    for d, _, fs in os.walk(os.path.join(root, 'admin')):
        for f in fs:
            t = open(os.path.join(d, f), encoding='utf-8', errors='ignore').read()
            if re.search(r'sb_secret_|service_role[_ ]?key|eyJhbGciOi[A-Za-z0-9_-]{20,}', t): leak.append(f)
    check(not leak, f'لا مفاتيح سرية ولا رموز في ملفات اللوحة {leak}')
    T.mock('purge'); T.mock('reset')
    psql("delete from auth.users where email like '%@example.test';")
    check(not ERR, f'لا أخطاء JavaScript ({len(ERR)})' + ('' if not ERR else ' — ' + ' | '.join(ERR[:5])))
    check(not EXT, f'لا طلبات خارجية ({len(EXT)})' + ('' if not EXT else ' — ' + ' | '.join(EXT[:5])))
    ok = sum(1 for c, _ in R if c)
    print(f'\nADMIN-LIVE: {ok}/{len(R)}')
    sys.exit(0 if ok == len(R) else 1)

asyncio.run(main())
