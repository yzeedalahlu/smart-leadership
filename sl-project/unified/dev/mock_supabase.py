"""
أداة تطوير واختبار فقط (لا تُنشر): خادم يحاكي واجهة Supabase REST (PostgREST)
لدوال RPC، فوق قاعدة PostgreSQL محلية نُفّذ عليها:
    supabase/LOCAL-ONLY-supabase-shim.sql  ثم  supabase/001_initial_schema.sql
كل طلب  POST /rest/v1/rpc/<fn>  يُنفَّذ فعليًا بالدور anon وسياق JWT كما في Supabase،
فتُختبر الدوال والقيود والصلاحيات الحقيقية نفسها، والاختلاف فقط في طبقة HTTP.
يحاكي من PostgREST: ترويسة apikey ورفض المفتاح المنشور في Authorization إن خالفه،
وCORS، وتحويل أخطاء RAISE إلى JSON {code, message, details, hint} بحالة 400،
ورفض الصلاحية 401، والدالة غير الموجودة 404.
أدوات الاختبار (هذا الخادم فقط):
  POST /__mock/fail   {"fn":"sl_submit_pre","mode":"drop|timeout|down","times":1,"delay":20}
        drop    ينفذ الدالة ثم يقطع الاتصال دون رد (حُفظ ولم تصل الاستجابة)
        timeout ينفذ الدالة ثم يتأخر في الرد أكثر من مهلة الواجهة
        down    يرد 503 دون تنفيذ
  POST /__mock/latency {"ms":800}
  GET  /__mock/log     أسماء الدوال المطلوبة وحالاتها (دون أي رموز أو أسماء)
  POST /__mock/reset   يمسح السجل والإعدادات
  POST /__mock/purge   يحذف بيانات الاختبار من القاعدة المحلية فقط
محاكاة Supabase Auth (GoTrue) للوحة المديرة — حسابات وهمية للاختبار فقط:
  POST /auth/v1/token?grant_type=password|refresh_token · POST /auth/v1/logout
  POST /auth/v1/recover · GET|PUT /auth/v1/user
  POST /__mock/user   {"email","password","id","admin":true|false}  حساب وهمي (ويُضاف إلى auth.users)
  POST /__mock/expire                                                 تنتهي كل الجلسات الحالية
  GET  /__mock/auth_log                                               أسماء العمليات وحالاتها فقط
  طلبات RPC بـ Authorization: Bearer <JWT> تُنفَّذ بالدور authenticated وسياق sub
  كما في Supabase؛ والجلسة المنتهية ترد 401 (PGRST301).
التشغيل:  python3 unified/dev/mock_supabase.py   (المنفذ 8799، والقاعدة /tmp:54329)
"""
import base64, hashlib, hmac, json, os, re, secrets, socket, subprocess, sys, threading, time, uuid
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

PORT = int(os.environ.get('SL_MOCK_PORT', '8799'))
KEY = os.environ.get('SL_MOCK_KEY', 'sb_publishable_LOCALTEST_only_not_a_real_key')
# مفتاح خادم وهمي (للاختبار المحلي فقط) يمثل sb_secret_ / service_role لدالة certificate-pdf
SERVICE_KEY = os.environ.get('SL_MOCK_SERVICE_KEY', 'sb_secret_LOCALTEST_only_not_a_real_key')
# ملف توقيع اصطناعي للاختبار يُقدَّم كأنه في مستودع Storage الخاص (لا توقيع حقيقي إطلاقًا)
SIGNATURE_FILE = os.environ.get('SL_MOCK_SIGNATURE', '')
PG = ['psql', '-h', os.environ.get('SL_PGHOST', '/tmp'), '-p', os.environ.get('SL_PGPORT', '54329'), '-U', 'postgres', '-d', 'postgres', '-X', '-q', '-tA', '-v', 'ON_ERROR_STOP=1']
LOCK = threading.Lock()
STATE = {'fail': [], 'latency': 0, 'log': [], 'users': {}, 'refresh': {}, 'issued': set(), 'dead': set(), 'auth_log': []}
JWT_SECRET = secrets.token_bytes(32)   # للاختبار المحلي فقط، يتجدد مع كل تشغيل
TTL = int(os.environ.get('SL_MOCK_TTL', '3600'))
b64 = lambda b: base64.urlsafe_b64encode(b).rstrip(b'=').decode()
def jwt_make(user):
    now = int(time.time())
    head = b64(json.dumps({'alg': 'HS256', 'typ': 'JWT'}).encode())
    body = b64(json.dumps({'sub': user['id'], 'role': 'authenticated', 'aud': 'authenticated', 'email': user['email'], 'iat': now, 'exp': now + TTL, 'jti': secrets.token_hex(8),   # رمز فريد دائمًا (لا يتطابق مع رمز منتهٍ صدر في الثانية نفسها)
                           'app_metadata': {'sl_role': 'principal'} if user['admin'] else {}}).encode())
    sig = b64(hmac.new(JWT_SECRET, f'{head}.{body}'.encode(), hashlib.sha256).digest())
    tok = f'{head}.{body}.{sig}'; STATE['issued'].add(tok)
    return tok
def jwt_read(tok):
    try:
        h, b, sg = tok.split('.')
        if not hmac.compare_digest(sg, b64(hmac.new(JWT_SECRET, f'{h}.{b}'.encode(), hashlib.sha256).digest())): return None, 'bad'
        c = json.loads(base64.urlsafe_b64decode(b + '=' * (-len(b) % 4)))
    except Exception: return None, 'bad'
    if c['exp'] < time.time() or tok in STATE['dead']: return None, 'expired'
    return c, None
def session(user):
    rt = secrets.token_urlsafe(24); STATE['refresh'][rt] = user['email']
    return {'access_token': jwt_make(user), 'token_type': 'bearer', 'expires_in': TTL, 'expires_at': int(time.time()) + TTL, 'refresh_token': rt,
            'user': {'id': user['id'], 'email': user['email'], 'app_metadata': {'sl_role': 'principal'} if user['admin'] else {}}}

def psql(sql, vars_=None):
    cmd = PG[:]
    for k, v in (vars_ or {}).items(): cmd += ['-v', f'{k}={v}']
    return subprocess.run(cmd, input=sql, capture_output=True, text=True)

def signatures():
    r = psql("select proname, coalesce(array_to_json(proargnames), '[]'), array_to_json(proargtypes::regtype[]::text[]) "
             "from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and proname like 'sl\\_%'")
    out = {}
    for line in r.stdout.strip().splitlines():
        name, names, types = line.split('|')
        out[name] = list(zip(json.loads(names), json.loads(types)))
    return out
SIGS = signatures()

def run(fn, args, claims=None, service=False, headers=None):
    params, vars_ = [], {}
    for i, (pname, ptype) in enumerate(SIGS[fn]):
        if pname not in args: continue
        v = args[pname]
        if v is None: params.append(f'{pname} => NULL::{ptype}'); continue
        vars_[f'a{i}'] = json.dumps(v, ensure_ascii=False) if ptype == 'jsonb' else str(v)
        params.append(f"{pname} => :'a{i}'::{ptype}")
    unknown = set(args) - {p for p, _ in SIGS[fn]}
    if unknown: return 404, {'code': 'PGRST202', 'message': 'Could not find the function', 'details': None, 'hint': None}
    role = 'service_role' if service else 'authenticated' if claims else 'anon'
    vars_['claims'] = json.dumps({'role': role, 'sub': claims['sub'], 'email': claims['email']} if claims else {'role': role})
    vars_['hdrs'] = json.dumps(headers or {})
    sql = (f"\\set VERBOSITY verbose\nbegin;\nset local role {role};\n"
           "select set_config('request.jwt.claims', :'claims', true) \\g /dev/null\n"
           "select set_config('request.headers', :'hdrs', true) \\g /dev/null\n"
           f"select public.{fn}({', '.join(params)});\ncommit;\n")
    r = psql(sql, vars_)
    if r.returncode == 0:
        return 200, json.loads(r.stdout.strip().splitlines()[-1])
    m = re.search(r'ERROR:\s+([0-9A-Z]{5}):\s*(.*)', r.stderr)
    code, msg = (m.group(1), m.group(2).strip()) if m else ('XX000', 'internal error')
    hint = re.search(r'HINT:\s*(.*)', r.stderr); det = re.search(r'DETAIL:\s*(.*)', r.stderr)
    status = (403 if claims else 401) if code == '42501' else 409 if code == '23505' else 400
    return status, {'code': code, 'message': msg, 'details': det.group(1) if det else None, 'hint': hint.group(1) if hint else None}

class H(BaseHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'
    def log_message(self, *a): pass
    def cors(self):
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Headers', 'apikey, authorization, content-type, x-client-info, prefer')
        self.send_header('Access-Control-Allow-Methods', 'POST, GET, PUT, OPTIONS')
    def reply(self, status, body):
        data = json.dumps(body, ensure_ascii=False).encode()
        self.send_response(status); self.cors()
        self.send_header('Content-Type', 'application/json; charset=utf-8'); self.send_header('Content-Length', str(len(data)))
        self.end_headers(); self.wfile.write(data)
    def do_OPTIONS(self):
        self.send_response(204); self.cors(); self.send_header('Content-Length', '0'); self.end_headers()
    def raw(self):   # يُقرأ الجسم مرة واحدة دائمًا، حتى عند الرد المبكر (اتصال keep-alive سليم)
        if not hasattr(self, '_raw'):
            n = int(self.headers.get('Content-Length') or 0); self._raw = self.rfile.read(n) if n else b''
        return self._raw
    def body(self):
        return json.loads(self.raw() or b'{}')
    def do_GET(self):
        if self.path == '/__mock/log':
            with LOCK: return self.reply(200, STATE['log'])
        if self.path == '/__mock/auth_log':
            with LOCK: return self.reply(200, STATE['auth_log'])
        if self.path == '/auth/v1/user': return self.auth_user('GET')
        if self.path.startswith('/storage/v1/object/'):
            # مستودع خاص: بمفتاح الخادم فقط (كما في Supabase Storage لمستودع غير عام)
            if self.headers.get('apikey') != SERVICE_KEY: return self.reply(400 if not self.headers.get('apikey') else 403, {'statusCode': '403', 'error': 'Unauthorized'})
            with LOCK: STATE['log'].append({'fn': 'storage', 'status': 200 if SIGNATURE_FILE else 404})
            if self.path != '/storage/v1/object/sl-private/signature.png' or not SIGNATURE_FILE or not os.path.exists(SIGNATURE_FILE):
                return self.reply(404, {'statusCode': '404', 'error': 'not_found'})
            data = open(SIGNATURE_FILE, 'rb').read()
            self.send_response(200); self.send_header('Content-Type', 'image/png'); self.send_header('Content-Length', str(len(data))); self.end_headers(); self.wfile.write(data); return
        self.reply(404, {'message': 'not found'})
    def bearer(self):
        a = self.headers.get('Authorization') or ''
        return a[7:] if a.startswith('Bearer eyJ') else None
    def alog(self, op, status):
        with LOCK: STATE['auth_log'].append({'op': op, 'status': status})
    def auth_user(self, method):
        if self.headers.get('apikey') != KEY: return self.reply(401, {'message': 'Invalid API key'})
        c, err = jwt_read(self.bearer() or 'x.y.z')
        if not c: self.alog('user', 401); return self.reply(401, {'code': 401, 'error_code': 'session_expired' if err == 'expired' else 'bad_jwt', 'msg': 'invalid JWT'})
        u = next((x for x in STATE['users'].values() if x['id'] == c['sub']), None)
        if method == 'PUT':
            b = self.body()
            if not isinstance(b.get('password'), str) or len(b['password']) < 8:
                self.alog('update_password', 422); return self.reply(422, {'code': 422, 'error_code': 'weak_password', 'msg': 'Password should be at least 8 characters.'})
            u['password'] = b['password']; self.alog('update_password', 200)
        return self.reply(200, {'id': u['id'], 'email': u['email'], 'app_metadata': {'sl_role': 'principal'} if u['admin'] else {}})
    def do_PUT(self):
        self.__dict__.pop('_raw', None); self.raw()
        if self.path == '/auth/v1/user': return self.auth_user('PUT')
        self.reply(404, {'message': 'not found'})
    def do_POST(self):
        self.__dict__.pop('_raw', None); self.raw()
        if self.path.startswith('/auth/v1/'):
            if self.headers.get('apikey') != KEY: return self.reply(401, {'message': 'Invalid API key'})
            b = self.body(); path = self.path[9:]
            with LOCK:
                if path == 'token?grant_type=password':
                    u = STATE['users'].get(str(b.get('email', '')).strip().lower())
                    if not u or u['password'] != b.get('password'):
                        STATE['auth_log'].append({'op': 'password', 'status': 400})
                        return self.reply(400, {'code': 400, 'error_code': 'invalid_credentials', 'msg': 'Invalid login credentials'})
                    STATE['auth_log'].append({'op': 'password', 'status': 200}); return self.reply(200, session(u))
                if path == 'token?grant_type=refresh_token':
                    em = STATE['refresh'].pop(str(b.get('refresh_token', '')), None)
                    if not em:
                        STATE['auth_log'].append({'op': 'refresh', 'status': 400})
                        return self.reply(400, {'code': 400, 'error_code': 'refresh_token_not_found', 'msg': 'Invalid Refresh Token'})
                    STATE['auth_log'].append({'op': 'refresh', 'status': 200}); return self.reply(200, session(STATE['users'][em]))
                if path == 'logout':
                    c, _ = jwt_read(self.bearer() or 'x.y.z')
                    if c:
                        for k in [k for k, v in STATE['refresh'].items() if v == c['email']]: del STATE['refresh'][k]
                    STATE['auth_log'].append({'op': 'logout', 'status': 204})
                    self.send_response(204); self.cors(); self.send_header('Content-Length', '0'); self.end_headers(); return
                if path.startswith('recover'):
                    STATE['auth_log'].append({'op': 'recover', 'status': 200}); return self.reply(200, {})
            return self.reply(404, {'message': 'not found'})
        if self.path.startswith('/__mock/'):
            b = self.body(); what = self.path[8:]
            with LOCK:
                if what == 'fail': STATE['fail'].append(dict(b, times=b.get('times', 1)))
                elif what == 'latency': STATE['latency'] = int(b.get('ms', 0))
                elif what == 'reset': STATE.update(fail=[], latency=0, log=[])
                elif what == 'user':
                    em = b['email'].strip().lower(); uid = b.get('id') or str(uuid.uuid4())
                    STATE['users'][em] = {'id': uid, 'email': em, 'password': b['password'], 'admin': bool(b.get('admin'))}
                    meta = '{"sl_role":"principal"}' if b.get('admin') else '{}'
                    psql(f"insert into auth.users (id, email, aud, role, raw_app_meta_data) values ('{uid}', '{em}', 'authenticated', 'authenticated', '{meta}') "
                         f"on conflict (id) do update set raw_app_meta_data = excluded.raw_app_meta_data;")
                elif what == 'expire':
                    STATE['dead'] |= STATE['issued']
                    if b.get('refresh'): STATE['refresh'].clear()
                elif what == 'purge':
                    psql('delete from public.certificates; delete from public.participations; '
                         "do $$ begin if to_regclass('sl_private.verify_hits') is not null then delete from sl_private.verify_hits; end if; end $$;")
            return self.reply(200, {'ok': True})
        m = re.fullmatch(r'/rest/v1/rpc/([a-z_]+)', self.path)
        if not m: return self.reply(404, {'message': 'not found'})
        fn = m.group(1)
        key = self.headers.get('apikey'); auth = self.headers.get('Authorization')
        service = key == SERVICE_KEY and key != KEY
        if key != KEY and not service: return self.reply(401, {'message': 'Invalid API key'})
        if auth and auth != 'Bearer ' + key and not auth.startswith('Bearer eyJ'): return self.reply(401, {'message': 'Invalid JWT'})
        claims = None
        if self.bearer():
            claims, err = jwt_read(self.bearer())
            if not claims:
                with LOCK: STATE['log'].append({'fn': fn, 'status': 401, 'code': 'PGRST301', 'mode': None})
                return self.reply(401, {'code': 'PGRST301', 'message': 'JWT expired' if err == 'expired' else 'JWSError', 'details': None, 'hint': None})
        if fn not in SIGS: return self.reply(404, {'code': 'PGRST202', 'message': 'Could not find the function'})
        try: args = self.body()
        except Exception: return self.reply(400, {'code': 'PGRST102', 'message': 'Invalid JSON'})
        mode = None
        with LOCK:
            for f in STATE['fail']:
                if f['fn'] == fn and f['times'] > 0: f['times'] -= 1; mode = f; break
            lat = STATE['latency']
        if lat: time.sleep(lat / 1000)
        if mode and mode['mode'] == 'down':
            with LOCK: STATE['log'].append({'fn': fn, 'status': 503, 'mode': 'down'})
            return self.reply(503, {'message': 'Service Unavailable'})
        # كما يمرر PostgREST الترويسات إلى request.headers (عنوان العميل لحد التحقق)
        hdrs = {'x-forwarded-for': self.headers.get('X-Forwarded-For') or self.client_address[0]}
        status, body = run(fn, args, None if service else claims, service, hdrs)
        with LOCK: STATE['log'].append({'fn': fn, 'status': status, 'code': body.get('message') if status != 200 else None, 'mode': mode and mode['mode']})
        if mode and mode['mode'] == 'drop':            # حُفظ في القاعدة، ولم تصل الاستجابة
            self.connection.shutdown(socket.SHUT_RDWR); self.close_connection = True; return
        if mode and mode['mode'] == 'timeout':
            time.sleep(mode.get('delay', 20))
        self.reply(status, body)

if __name__ == '__main__':
    print(f'mock Supabase RPC on http://localhost:{PORT} ({len(SIGS)} functions)', flush=True)
    ThreadingHTTPServer(('127.0.0.1', PORT), H).serve_forever()
