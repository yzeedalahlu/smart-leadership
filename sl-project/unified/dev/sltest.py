"""
أدوات مشتركة لاختبارات المنصة الموحدة بعد الربط بقاعدة البيانات (أداة تطوير، لا تُنشر).
- use_mock(ctx): يوجّه js/config.js في المتصفح إلى خادم المحاكاة المحلي (dev/mock_supabase.py)
  داخل الاختبار فقط؛ ملف config.js في المستودع يبقى فارغًا.
- key_sets(): مفتاح الإجابات مقروءًا من supabase/001_initial_schema.sql (لا من الواجهة)،
  ليختار الاختبار إجابات صحيحة أو خاطئة عمدًا.
- withkey(sets): يضيف المفتاح إلى نسخة الأسئلة المعروضة في الاختبار فقط.
- rpc(): استدعاء مباشر لخادم المحاكاة من الاختبار (لتهيئة رحلة في مرحلة معينة).
- seed(pg, role, name, stage): رحلة حقيقية في القاعدة المحلية حتى المرحلة المطلوبة،
  ثم فتحها في المتصفح برمزها فقط، فتستعيد المنصة كل شيء من الخادم.
"""
import json, os, re, urllib.request

API = os.environ.get('SL_MOCK_URL', 'http://localhost:8799')
KEY = os.environ.get('SL_MOCK_KEY', 'sb_publishable_LOCALTEST_only_not_a_real_key')
HERE = os.path.dirname(os.path.abspath(__file__))
SQL = os.path.join(HERE, '..', 'supabase', '001_initial_schema.sql')
STATE_KEY = 'sl-unified-state'

CERT_URL = os.environ.get('SL_CERT_URL', 'http://127.0.0.1:8798/')   # dev/cert_function_server.mjs (دالة الخادم محليًا)
def config_js(url=API, key=KEY, timeout=4000):
    return f"window.SL_CONFIG={{SUPABASE_URL:{json.dumps(url)},SUPABASE_PUBLISHABLE_KEY:{json.dumps(key)},TIMEOUT_MS:{timeout},CERTIFICATE_URL:{json.dumps(CERT_URL)}}};"

async def use_mock(ctx, timeout=4000, url=API, key=KEY):
    body = config_js(url, key, timeout)
    await ctx.route('**/js/config.js', lambda r: r.fulfill(body=body, content_type='application/javascript'))

def key_sets():
    s = open(SQL, encoding='utf-8').read()
    out = {}
    for t, p, k in re.findall(r"'1\.0-phase1/(\w+)/(\w+)'\s+then '\{([0-9,]+)\}'", s):
        out.setdefault(t, {})[p] = [int(x) for x in k.split(',')]
    return out
KEYS = key_sets()

def withkey(sets):
    for t, phases in sets.items():
        for p, qs in phases.items():
            for i, q in enumerate(qs): q['answer'] = KEYS[t][p][i]
    return sets

def rpc(fn, **args):
    req = urllib.request.Request(f'{API}/rest/v1/rpc/{fn}', data=json.dumps(args).encode(), method='POST',
                                 headers={'apikey': KEY, 'Content-Type': 'application/json'})
    try:
        with urllib.request.urlopen(req, timeout=10) as r: return json.loads(r.read())
    except urllib.error.HTTPError as e:
        return json.loads(e.read())

def issue(token, origin='http://localhost:8765'):
    """[الإصدار الرسمي] إصدار الشهادة عبر دالة الخادم (dev/cert_function_server.mjs) كما في المنصة؛
    الإصدار المباشر من المتصفح (sl_issue_certificate) لم يعد متاحًا بعد الترحيل 005."""
    req = urllib.request.Request(CERT_URL, data=json.dumps({'token': token}).encode(), method='POST', headers={'Content-Type': 'application/json', 'Origin': origin})
    with urllib.request.urlopen(req, timeout=60) as r: return {'ref': r.headers.get('X-SL-Ref'), 'issued': r.headers.get('X-SL-Issued'), 'pdf': r.read()}

def mock(what, **body):
    req = urllib.request.Request(f'{API}/__mock/{what}', data=json.dumps(body).encode(), method='POST', headers={'Content-Type': 'application/json'})
    with urllib.request.urlopen(req, timeout=10) as r: return json.loads(r.read())

def mock_log():
    with urllib.request.urlopen(f'{API}/__mock/log', timeout=10) as r: return json.loads(r.read())

def answers(role, ph, pattern):
    """pattern: قائمة True/False لكل سؤال (صحيح أو خطأ عمدًا)"""
    k = KEYS[role][ph]
    return [k[i] if ok else (k[i] + 1) % 3 for i, ok in enumerate(pattern)]

def maybe_purge(limit=45):
    """حد الإنشاء في القاعدة 60 رحلة في الدقيقة؛ في الاختبارات الطويلة تُحذف بيانات الاختبار
    المحلية قبل بلوغه (القاعدة المحلية فقط، عبر خادم المحاكاة)."""
    if sum(1 for x in mock_log() if x['fn'] == 'sl_start') >= limit:
        mock('purge'); mock('reset')

def make_journey(role, name, stage, pre=None, post=None):
    maybe_purge()
    r = rpc('sl_start', p_track=role, p_name=name); tok = r['token']
    if stage in ('booklet', 'post', 'result', 'cert'):
        rpc('sl_submit_pre', p_token=tok, p_answers=answers(role, 'pre', pre or [True, False, True, False, False, False]))
    if stage in ('post', 'result', 'cert'): rpc('sl_acknowledge', p_token=tok)
    if stage in ('result', 'cert'):
        rpc('sl_submit_post', p_token=tok, p_answers=answers(role, 'post', post or [True, True, True, True, False, False]))
    return tok

def state_for(token, role, name, stage):
    ph = lambda: {'answers': [None] * 6, 'cursor': -1, 'reviewing': False, 'submittedAt': None, 'correct': None, 'percent': None, 'byApp': None}
    j = {'token': token, 'track': role, 'name': name, 'status': 'started', 'startedAt': None, 'completedAt': None,
         'pre': ph(), 'booklet': {'ackAt': None, 'page': None}, 'post': ph(), 'result': None, 'last': stage}
    return {'v': 3, 'mode': 'journey', 'screen': stage, 'journey': j, 'browse': {'track': None, 'page': None}}

async def open_token(pg, url, token, role, name, stage):
    """يضع الرمز فقط (مع حالة محلية دنيا) ثم يفتح الشاشة؛ المنصة تستعيد الباقي من الخادم"""
    await pg.goto(url)
    await pg.evaluate(f"s=>sessionStorage.setItem('{STATE_KEY}', s)", json.dumps(state_for(token, role, name, stage), ensure_ascii=False))
    await pg.goto(url + '#/' + stage); await pg.reload()
    await pg.wait_for_function("!document.querySelector('.u-sync')", timeout=8000)

async def seed(pg, url, role, name, stage, **kw):
    tok = make_journey(role, name, stage, **kw)
    await open_token(pg, url, tok, role, name, stage)
    return tok
