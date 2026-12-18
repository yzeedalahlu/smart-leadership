// =====================================================================
// أداة تطوير واختبار فقط (لا تُنشر): تشغيل دالة الخادم certificate-pdf
// محليًا في Node 22 بالشيفرة نفسها التي تُنشر في Supabase Edge (handler.js)،
// فوق المحاكي المحلي (dev/mock_supabase.py) وخادم الملفات الثابتة للموقع.
//   SL_FN_PORT=8798 SITE_URL=http://localhost:8765/unified node dev/cert_function_server.mjs
// يستخدم مفتاح الخادم الوهمي للمحاكي فقط، وتوقيعًا اصطناعيًا يقدّمه المحاكي.
// =====================================================================
import http from 'node:http';
import { handle } from '../supabase/functions/certificate-pdf/handler.js';

const env = {
  SUPABASE_URL: process.env.SUPABASE_URL || 'http://127.0.0.1:8799',
  SL_SERVICE_KEY: process.env.SL_MOCK_SERVICE_KEY || 'sb_secret_LOCALTEST_only_not_a_real_key',
  SITE_URL: process.env.SITE_URL || 'http://localhost:8765/unified',
  ALLOWED_ORIGINS: process.env.ALLOWED_ORIGINS || 'http://localhost:8765,http://127.0.0.1:8765'
};
const PORT = Number(process.env.SL_FN_PORT || 8798);
const FAIL = { render: 0 };   // حقن فشل التوليد للاختبار: POST /__fn/fail {"render":1}

http.createServer(async (req, res) => {
  const chunks = []; for await (const c of req) chunks.push(c);
  const body = Buffer.concat(chunks);
  if (req.url === '/__fn/fail') { Object.assign(FAIL, JSON.parse(body.toString() || '{}')); res.writeHead(200); return res.end('{}'); }
  const headers = new Headers(); for (const [k, v] of Object.entries(req.headers)) headers.set(k, Array.isArray(v) ? v.join(',') : v);
  const r = new Request('http://localhost' + req.url, { method: req.method, headers, body: ['GET', 'HEAD', 'OPTIONS'].includes(req.method) ? undefined : body });
  let out;
  if (FAIL.render > 0 && req.method === 'POST') {
    FAIL.render--;
    out = await handle(r, env, { render: async () => { throw new Error('simulated render failure'); } });   // فشل التوليد بعد الحجز
  } else out = await handle(r, env);
  const h = {}; out.headers.forEach((v, k) => { h[k] = v; });
  res.writeHead(out.status, h);
  res.end(Buffer.from(await out.arrayBuffer()));
}).listen(PORT, '127.0.0.1', () => console.log('certificate-pdf (local) on http://127.0.0.1:' + PORT));
