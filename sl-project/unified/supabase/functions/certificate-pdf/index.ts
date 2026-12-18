// @ts-nocheck
// دالة Supabase Edge: certificate-pdf — المنطق كله في handler.js (يُختبر محليًا في Node).
// النشر: supabase functions deploy certificate-pdf --no-verify-jwt
// الأسرار (Dashboard → Edge Functions → Secrets): SITE_URL و ALLOWED_ORIGINS،
// و SUPABASE_URL و SUPABASE_SERVICE_ROLE_KEY متاحان تلقائيًا (أو SL_SERVICE_KEY لمفتاح sb_secret_).
import { handle } from './handler.js';
Deno.serve(req => handle(req, Deno.env.toObject()));
