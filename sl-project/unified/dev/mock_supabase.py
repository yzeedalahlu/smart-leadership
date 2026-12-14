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
التشغيل:  python3 unified/dev/mock_supabase.py   (المنفذ 8799، والقاعدة /tmp:54329)
"""
import json, os, re, socket, subprocess, sys, threading, time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

PORT = int(os.environ.get('SL_MOCK_PORT', '8799'))
KEY = os.environ.get('SL_MOCK_KEY', 'sb_publishable_LOCALTEST_only_not_a_real_key')
PG = ['psql', '-h', os.environ.get('SL_PGHOST', '/tmp'), '-p', os.environ.get('SL_PGPORT', '54329'), '-U', 'postgres', '-d', 'postgres', '-X', '-q', '-tA', '-v', 'ON_ERROR_STOP=1']
LOCK = threading.Lock()
STATE = {'fail': [], 'latency': 0, 'log': []}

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

def run(fn, args):
    params, vars_ = [], {}
    for i, (pname, ptype) in enumerate(SIGS[fn]):
        if pname not in args: continue
        v = args[pname]
        if v is None: params.append(f'{pname} => NULL::{ptype}'); continue
        vars_[f'a{i}'] = json.dumps(v, ensure_ascii=False) if ptype == 'jsonb' else str(v)
        params.append(f"{pname} => :'a{i}'::{ptype}")
    unknown = set(args) - {p for p, _ in SIGS[fn]}
    if unknown: return 404, {'code': 'PGRST202', 'message': 'Could not find the function', 'details': None, 'hint': None}
    sql = ("\\set VERBOSITY verbose\nbegin;\nset local role anon;\n"
           "select set_config('request.jwt.claims', '{\"role\":\"anon\"}', true) \\g /dev/null\n"
           f"select public.{fn}({', '.join(params)});\ncommit;\n")
    r = psql(sql, vars_)
    if r.returncode == 0:
        return 200, json.loads(r.stdout.strip().splitlines()[-1])
    m = re.search(r'ERROR:\s+([0-9A-Z]{5}):\s*(.*)', r.stderr)
    code, msg = (m.group(1), m.group(2).strip()) if m else ('XX000', 'internal error')
    hint = re.search(r'HINT:\s*(.*)', r.stderr); det = re.search(r'DETAIL:\s*(.*)', r.stderr)
    status = 401 if code == '42501' else 409 if code == '23505' else 400
    return status, {'code': code, 'message': msg, 'details': det.group(1) if det else None, 'hint': hint.group(1) if hint else None}

class H(BaseHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'
    def log_message(self, *a): pass
    def cors(self):
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Headers', 'apikey, authorization, content-type, x-client-info, prefer')
        self.send_header('Access-Control-Allow-Methods', 'POST, GET, OPTIONS')
    def reply(self, status, body):
        data = json.dumps(body, ensure_ascii=False).encode()
        self.send_response(status); self.cors()
        self.send_header('Content-Type', 'application/json; charset=utf-8'); self.send_header('Content-Length', str(len(data)))
        self.end_headers(); self.wfile.write(data)
    def do_OPTIONS(self):
        self.send_response(204); self.cors(); self.send_header('Content-Length', '0'); self.end_headers()
    def body(self):
        n = int(self.headers.get('Content-Length') or 0)
        return json.loads(self.rfile.read(n) or b'{}')
    def do_GET(self):
        if self.path == '/__mock/log':
            with LOCK: return self.reply(200, STATE['log'])
        self.reply(404, {'message': 'not found'})
    def do_POST(self):
        if self.path.startswith('/__mock/'):
            b = self.body(); what = self.path[8:]
            with LOCK:
                if what == 'fail': STATE['fail'].append(dict(b, times=b.get('times', 1)))
                elif what == 'latency': STATE['latency'] = int(b.get('ms', 0))
                elif what == 'reset': STATE.update(fail=[], latency=0, log=[])
                elif what == 'purge':
                    psql('delete from public.certificates; delete from public.participations;')
            return self.reply(200, {'ok': True})
        m = re.fullmatch(r'/rest/v1/rpc/([a-z_]+)', self.path)
        if not m: return self.reply(404, {'message': 'not found'})
        fn = m.group(1)
        key = self.headers.get('apikey'); auth = self.headers.get('Authorization')
        if key != KEY: return self.reply(401, {'message': 'Invalid API key'})
        if auth and auth != 'Bearer ' + KEY and not auth.startswith('Bearer eyJ'): return self.reply(401, {'message': 'Invalid JWT'})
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
        status, body = run(fn, args)
        with LOCK: STATE['log'].append({'fn': fn, 'status': status, 'code': body.get('message') if status != 200 else None, 'mode': mode and mode['mode']})
        if mode and mode['mode'] == 'drop':            # حُفظ في القاعدة، ولم تصل الاستجابة
            self.connection.shutdown(socket.SHUT_RDWR); self.close_connection = True; return
        if mode and mode['mode'] == 'timeout':
            time.sleep(mode.get('delay', 20))
        self.reply(status, body)

if __name__ == '__main__':
    print(f'mock Supabase RPC on http://localhost:{PORT} ({len(SIGS)} functions)', flush=True)
    ThreadingHTTPServer(('127.0.0.1', PORT), H).serve_forever()
