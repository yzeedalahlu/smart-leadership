-- =====================================================================
-- مبادرة «القيادة الذكية» · قاعدة البيانات · 006 اختبارات الإصدار الرسمي للشهادات
-- ---------------------------------------------------------------------
-- يُشغَّل بعد 001 و003 و005 بالدور postgres (SQL Editor أو psql).
-- • معاملة واحدة تُلغى في النهاية: لا يبقى أي سجل اختبار.
-- • بيانات افتراضية فقط، وحسابات Auth وهمية بمعرّفات ثابتة.
-- • يختبر بالأدوار الفعلية: anon (المتصفح)، authenticated (المديرة وغيرها)،
--   service_role (دالة الخادم certificate-pdf)، والمالك (تجاوز الدوال).
-- • آخر أمر يُنهي المعاملة بخطأ مقصود يحمل الخلاصة:
--     SL-CERT-TESTS PASSED n/n   أو   SL-CERT-TESTS FAILED …
-- =====================================================================

begin;

do $$ begin
  if to_regprocedure('public.sl_certificate_reserve(text)') is null then
    raise exception 'SL: نفّذي 005_certificates_official.sql أولًا.';
  end if;
end $$;

create temp table t_results (ts timestamptz default clock_timestamp(), name text, ok boolean, detail text) on commit drop;
create temp table t_ctx (k text primary key, v text) on commit drop;
grant all on t_results, t_ctx to anon, authenticated, service_role;

create function pg_temp.chk(p_name text, p_ok boolean, p_detail text default null) returns void
language sql as $$ insert into pg_temp.t_results (name, ok, detail) values (p_name, coalesce(p_ok, false), p_detail) $$;
create function pg_temp.expect_error(p_name text, p_sql text, p_pattern text) returns void
language plpgsql as $$
begin
  begin
    execute p_sql;
  exception when others then
    perform pg_temp.chk(p_name, sqlstate ~ p_pattern or sqlerrm ~ p_pattern, sqlstate || ' ' || sqlerrm);
    return;
  end;
  perform pg_temp.chk(p_name, false, 'نجح الأمر ولم يُرفض: ' || p_sql);
end $$;
create function pg_temp.ctx(p_k text) returns text language sql as $$ select v from pg_temp.t_ctx where k = p_k $$;
create function pg_temp.put(p_k text, p_v text) returns void language sql as $$
  insert into pg_temp.t_ctx values (p_k, p_v) on conflict (k) do update set v = excluded.v $$;


insert into auth.users (id, email, aud, role, raw_app_meta_data, raw_user_meta_data) values
  ('00000000-0000-4000-8000-0000000006a1', 'principal6@example.test', 'authenticated', 'authenticated', '{"sl_role":"principal"}', '{}'),
  ('00000000-0000-4000-8000-0000000006b2', 'user6@example.test',      'authenticated', 'authenticated', '{}', '{}');

-- =====================================================================
-- أ. رحلات افتراضية بالدور anon
--   K1 prin مكتملة   K2 teach مكتملة   K3 stud بعد الإقرار   K4 admin مكتملة
-- =====================================================================
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select set_config('request.headers', '{"x-forwarded-for":"203.0.113.10"}', true);
do $$
declare r jsonb; k text;
begin
  r := public.sl_start('prin',  'شهادة أولى تجريبية');  perform pg_temp.put('K1', r->>'token');
  r := public.sl_start('teach', 'شهادة ثانية تجريبية'); perform pg_temp.put('K2', r->>'token');
  r := public.sl_start('stud',  'شهادة ثالثة تجريبية'); perform pg_temp.put('K3', r->>'token');
  r := public.sl_start('admin', 'شهادة رابعة تجريبية'); perform pg_temp.put('K4', r->>'token');
  foreach k in array array['K1','K2','K3','K4'] loop
    perform public.sl_submit_pre(pg_temp.ctx(k), '[2,1,0,0,1,2]');
    perform public.sl_acknowledge(pg_temp.ctx(k));
  end loop;
  foreach k in array array['K1','K2','K4'] loop
    perform public.sl_submit_post(pg_temp.ctx(k), '[0,2,1,1,2,0]');
  end loop;
end $$;

-- ب. المتصفح لا يصل إلى الإصدار بأي طريق مباشر
select pg_temp.expect_error('A.1 anon لا ينفذ الحجز', $q$select public.sl_certificate_reserve(pg_temp.ctx('K1'))$q$, '42501');
select pg_temp.expect_error('A.2 anon لا ينفذ الاعتماد', $q$select public.sl_certificate_finalize(pg_temp.ctx('K1'), 'SL-2026-AAAA-AAAA')$q$, '42501');
select pg_temp.expect_error('A.3 anon لا ينفذ الإصدار المباشر القديم', $q$select public.sl_issue_certificate(pg_temp.ctx('K1'))$q$, '42501');
select pg_temp.chk('A.4 الحالة للمتصفح: certificate_state = none قبل الإصدار',
  public.sl_get(pg_temp.ctx('K1'))->>'certificate_state' = 'none');
reset role;

set local role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","sub":"00000000-0000-4000-8000-0000000006b2"}', true);
select pg_temp.expect_error('A.5 مستخدمة مسجلة لا تنفذ الحجز', $q$select public.sl_certificate_reserve(pg_temp.ctx('K1'))$q$, '42501');
select pg_temp.expect_error('A.6 مستخدمة مسجلة لا تنفذ الاعتماد', $q$select public.sl_certificate_finalize(pg_temp.ctx('K1'), 'x')$q$, '42501');
select pg_temp.expect_error('A.7 مستخدمة غير مديرة لا تقرأ سجل الشهادات', 'select public.sl_admin_certificates()', 'SL:forbidden|42501');
reset role;

-- =====================================================================
-- ج. الحجز والاعتماد بدور الخادم (service_role) كما تفعل certificate-pdf
-- =====================================================================
set local role service_role;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
select pg_temp.expect_error('B.1 لا حجز قبل الإتمام (بعد الإقرار)', $q$select public.sl_certificate_reserve(pg_temp.ctx('K3'))$q$, 'SL:not_completed');
select pg_temp.expect_error('B.2 لا حجز برمز غير صحيح', $q$select public.sl_certificate_reserve('AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA')$q$, 'SL:');
select pg_temp.expect_error('B.3 الإصدار المباشر القديم مسحوب حتى من الخادم', $q$select public.sl_issue_certificate(pg_temp.ctx('K1'))$q$, '42501');
do $$
declare a jsonb; b jsonb; f jsonb; g jsonb;
begin
  a := public.sl_certificate_reserve(pg_temp.ctx('K1'));
  perform pg_temp.put('K1_ref', a->>'ref_no');
  perform pg_temp.chk('B.4 الحجز: حالة قيد الإصدار، رقم بالصيغة المعتمدة، الاسم والمسار وتاريخ الإصدار',
    a->>'status' = 'pending' and a->>'ref_no' ~ '^SL-[0-9]{4}-[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$'
    and a->>'name' = 'شهادة أولى تجريبية' and a->>'track' = 'prin' and a->>'issued_at' is not null and a->>'completed_at' is not null, a::text);
  b := public.sl_certificate_reserve(pg_temp.ctx('K1'));
  perform pg_temp.chk('B.5 إعادة الحجز (انقطاع/إعادة محاولة) تعيد الرقم والتاريخ نفسيهما دون سجل جديد',
    b->>'ref_no' = a->>'ref_no' and b->>'issued_at' = a->>'issued_at'
    and (select count(*) from public.certificates c join public.participations p on p.id = c.participation_id where p.display_name = 'شهادة أولى تجريبية') = 1, b::text);
  perform pg_temp.chk('B.6 الشهادة المحجوزة لا تظهر للمتصفح شهادةً صادرة (certificate = null، الحالة pending)',
    public.sl_get(pg_temp.ctx('K1'))->'certificate' = 'null'::jsonb and public.sl_get(pg_temp.ctx('K1'))->>'certificate_state' = 'pending');
  begin
    perform public.sl_certificate_finalize(pg_temp.ctx('K1'), 'SL-2026-AAAA-AAAA');
    perform pg_temp.chk('B.7 لا اعتماد برقم غير محجوز لهذه المشاركة', false);
  exception when others then perform pg_temp.chk('B.7 لا اعتماد برقم غير محجوز لهذه المشاركة', sqlerrm = 'SL:certificate_not_reserved', sqlerrm); end;
  begin
    perform public.sl_certificate_finalize(pg_temp.ctx('K2'), a->>'ref_no');
    perform pg_temp.chk('B.8 لا اعتماد برقم مشاركة أخرى', false);
  exception when others then perform pg_temp.chk('B.8 لا اعتماد برقم مشاركة أخرى', sqlerrm = 'SL:certificate_not_reserved', sqlerrm); end;
  f := public.sl_certificate_finalize(pg_temp.ctx('K1'), lower(a->>'ref_no'));
  perform pg_temp.chk('B.9 الاعتماد بعد نجاح التوليد: سارية، والتاريخ لم يتغير', f->>'status' = 'valid' and f->>'issued_at' = a->>'issued_at', f::text);
  g := public.sl_certificate_finalize(pg_temp.ctx('K1'), a->>'ref_no');
  perform pg_temp.chk('B.10 الاعتماد المكرر لا يغير شيئًا', g->>'status' = 'valid' and g->>'ref_no' = a->>'ref_no');
  b := public.sl_certificate_reserve(pg_temp.ctx('K1'));
  perform pg_temp.chk('B.11 إعادة التنزيل: الحجز يعيد السارية برقمها وتاريخها دون إصدار جديد',
    b->>'status' = 'valid' and b->>'ref_no' = a->>'ref_no' and b->>'issued_at' = a->>'issued_at');
  perform pg_temp.chk('B.12 المتصفح يرى الشهادة السارية بعد الاعتماد',
    public.sl_get(pg_temp.ctx('K1'))->'certificate'->>'ref_no' = a->>'ref_no' and public.sl_get(pg_temp.ctx('K1'))->>'certificate_state' = 'valid');
  -- K2: حجز دون اعتماد (فشل التوليد) يبقى قيد الإصدار
  a := public.sl_certificate_reserve(pg_temp.ctx('K2'));
  perform pg_temp.put('K2_ref', a->>'ref_no');
  -- K4: سارية ثم تُلغى
  a := public.sl_certificate_reserve(pg_temp.ctx('K4'));
  perform public.sl_certificate_finalize(pg_temp.ctx('K4'), a->>'ref_no');
  perform pg_temp.put('K4_ref', a->>'ref_no');
end $$;
reset role;

-- =====================================================================
-- د. قفل الاسم منذ الحجز
-- =====================================================================
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select pg_temp.expect_error('C.1 لا تغيير للاسم بعد الحجز (قيد الإصدار)', $q$select public.sl_update_setup(pg_temp.ctx('K2'), null, 'اسم مختلف تجريبي')$q$, 'SL:name_locked');
select pg_temp.expect_error('C.2 لا تغيير للاسم بعد الإصدار', $q$select public.sl_update_setup(pg_temp.ctx('K1'), null, 'اسم مختلف تجريبي')$q$, 'SL:name_locked');
select pg_temp.chk('C.3 الاسم نفسه مقبول بعد الإصدار (لا تغيير)',
  public.sl_update_setup(pg_temp.ctx('K1'), null, 'شهادة أولى تجريبية')->>'name' = 'شهادة أولى تجريبية');

-- =====================================================================
-- هـ. التحقق العام: لا اسم، ولا يكشف المحجوزة، وحد للاستعلامات
-- =====================================================================
select set_config('request.headers', '{"x-forwarded-for":"203.0.113.20"}', true);
do $$
declare v jsonb;
begin
  v := public.sl_verify_certificate(pg_temp.ctx('K1_ref'));
  perform pg_temp.chk('D.1 التحقق من سارية: الحالة والمسار والتاريخ', v->>'found' = 'true' and v->>'status' = 'valid' and v->>'track' = 'prin' and v->>'issued_on' is not null, v::text);
  perform pg_temp.chk('D.2 التحقق لا يعيد الاسم ولا النتائج', not (v ? 'name') and not (v ? 'name_on_cert') and not (v ? 'pre') and not (v ? 'post') and not (v ? 'ref_no'), v::text);
  v := public.sl_verify_certificate(pg_temp.ctx('K2_ref'));
  perform pg_temp.chk('D.3 الشهادة قيد الإصدار لا تُعد صادرة في التحقق', v->>'found' = 'false', v::text);
  v := public.sl_verify_certificate('SL-2026-0000-0000');
  perform pg_temp.chk('D.4 رقم غير موجود: غير موجود', v->>'found' = 'false');
  v := public.sl_verify_certificate('سطر عشوائي'' or 1=1 --');
  perform pg_temp.chk('D.5 مدخل عشوائي أو حقن: غير موجود دون خطأ', v->>'found' = 'false');
  v := public.sl_verify_certificate('  ' || lower(pg_temp.ctx('K1_ref')) || ' ');
  perform pg_temp.chk('D.6 الرقم بأحرف صغيرة ومسافات يُقبل', v->>'found' = 'true');
end $$;
-- الحد لكل عنوان: 20 في الدقيقة (5 استُهلكت أعلاه)
do $$
declare n int := 0; ok boolean := true;
begin
  for i in 1..15 loop
    perform public.sl_verify_certificate('SL-2026-0000-0000'); n := n + 1;
  end loop;
  begin
    perform public.sl_verify_certificate('SL-2026-0000-0000');
    ok := false;
  exception when others then ok := sqlerrm = 'SL:busy'; end;
  perform pg_temp.chk('D.7 الاستعلام الحادي والعشرون من العنوان نفسه خلال دقيقة يُرفض (SL:busy)', ok);
end $$;
select set_config('request.headers', '{"x-forwarded-for":"198.51.100.7, 10.0.0.1"}', true);
select pg_temp.chk('D.8 عنوان آخر لا يتأثر بحد غيره', public.sl_verify_certificate(pg_temp.ctx('K1_ref'))->>'found' = 'true');
select set_config('request.headers', '', true);
select pg_temp.chk('D.8b دون عنوان معروف: لا يُحجب الجميع بحد عنوان واحد (25 استعلامًا تمر، والحد الإجمالي قائم)',
  (select count(*) = 25 from (select public.sl_verify_certificate('SL-2026-0000-0000') from generate_series(1, 25)) x));
select pg_temp.expect_error('D.9 anon لا يقرأ سجل الاستعلامات', 'select count(*) from sl_private.verify_hits', '42501');
reset role;

select pg_temp.chk('D.10 سجل الاستعلامات لا يحفظ العنوان: بصمة 32 بايتًا فقط',
  (select bool_and(octet_length(client) = 32) from sl_private.verify_hits)
  and (select count(*) from information_schema.columns where table_schema = 'sl_private' and table_name = 'verify_hits') = 2);
insert into sl_private.verify_hits (client) select extensions.digest(g::text, 'sha256') from generate_series(1, 600) g;
set local role anon;
select set_config('request.headers', '{"x-forwarded-for":"192.0.2.99"}', true);
select pg_temp.expect_error('D.11 الحد الإجمالي يمنع استخراج السجل من عناوين كثيرة', $q$select public.sl_verify_certificate('SL-2026-0000-0000')$q$, 'SL:busy');
reset role;
delete from sl_private.verify_hits;

-- =====================================================================
-- و. الإلغاء والتصحيح الإداري
-- =====================================================================
set local role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","sub":"00000000-0000-4000-8000-0000000006a1"}', true);
do $$
declare r jsonb; pid uuid;
begin
  r := public.sl_admin_revoke_certificate(pg_temp.ctx('K4_ref'), 'إلغاء تجريبي');
  perform pg_temp.chk('E.1 المديرة تلغي شهادة سارية', r->>'status' = 'revoked');
  select id into pid from public.participations where display_name = 'شهادة ثانية تجريبية';
  r := public.sl_admin_correct_name(pid, 'شهادة ثانية مصححة', 'تصحيح تجريبي');
  perform pg_temp.chk('E.2 تصحيح الاسم على شهادة قيد الإصدار: تُلغى المحجوزة وتصدر سارية بالاسم الجديد',
    (r->>'reissued')::boolean and r->>'status' = 'valid' and r->>'ref_no' <> pg_temp.ctx('K2_ref')
    and (select status from public.certificates where ref_no = pg_temp.ctx('K2_ref')) = 'revoked'
    and (select name_on_cert from public.certificates where ref_no = r->>'ref_no') = 'شهادة ثانية مصححة', r::text);
  perform pg_temp.put('K2_ref2', r->>'ref_no');
end $$;
reset role;

set local role service_role;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
select pg_temp.expect_error('E.3 الإلغاء لا يُتجاوز: لا حجز جديد لمشاركة أُلغيت شهادتها', $q$select public.sl_certificate_reserve(pg_temp.ctx('K4'))$q$, 'SL:certificate_revoked');
select pg_temp.chk('E.4 بعد التصحيح: الحجز يعيد الشهادة الجديدة بالاسم المصحح',
  (select r->>'ref_no' = pg_temp.ctx('K2_ref2') and r->>'name' = 'شهادة ثانية مصححة' and r->>'status' = 'valid'
     from (select public.sl_certificate_reserve(pg_temp.ctx('K2')) r) x));
reset role;

set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select set_config('request.headers', '{"x-forwarded-for":"203.0.113.30"}', true);
select pg_temp.chk('E.5 التحقق يعرض الملغاة بحالتها', public.sl_verify_certificate(pg_temp.ctx('K4_ref'))->>'status' = 'revoked');
select pg_temp.chk('E.6 الحالة للمتصفح بعد الإلغاء: revoked ولا شهادة', 
  public.sl_get(pg_temp.ctx('K4'))->>'certificate_state' = 'revoked' and public.sl_get(pg_temp.ctx('K4'))->'certificate' = 'null'::jsonb);
reset role;

-- =====================================================================
-- ز. لوحة المديرة وسجل الشهادات
-- =====================================================================
set local role service_role;
select public.sl_certificate_reserve(pg_temp.ctx('K1'));   -- لا أثر (سارية)
reset role;
-- K5: مكتملة ومحجوزة فقط لاختبار ظهور «قيد الإصدار»
set local role anon;
do $$ declare r jsonb; begin
  r := public.sl_start('teach', 'شهادة خامسة تجريبية'); perform pg_temp.put('K5', r->>'token');
  perform public.sl_submit_pre(r->>'token', '[2,1,0,0,1,2]'); perform public.sl_acknowledge(r->>'token');
  perform public.sl_submit_post(r->>'token', '[0,2,1,1,2,0]');
end $$;
reset role;
set local role service_role;
select public.sl_certificate_reserve(pg_temp.ctx('K5'));
reset role;

set local role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","sub":"00000000-0000-4000-8000-0000000006a1"}', true);
select pg_temp.chk('F.1 اللوحة تميز قيد الإصدار عن السارية والملغاة',
  (select jsonb_object_agg(e->>'display_name', e->>'certificate_status') from jsonb_array_elements(public.sl_admin_dashboard()->'rows') e
    where e->>'display_name' like 'شهادة%تجريبية' or e->>'display_name' = 'شهادة ثانية مصححة')
  = '{"شهادة أولى تجريبية":"valid","شهادة ثانية مصححة":"valid","شهادة ثالثة تجريبية":"none","شهادة رابعة تجريبية":"revoked","شهادة خامسة تجريبية":"pending"}'::jsonb,
  (select jsonb_object_agg(e->>'display_name', e->>'certificate_status')::text from jsonb_array_elements(public.sl_admin_dashboard()->'rows') e));
select pg_temp.chk('F.2 عرض المشاركات يميز قيد الإصدار',
  (select certificate_status from public.sl_admin_participations where display_name = 'شهادة خامسة تجريبية') = 'pending'
  and (select certificate_status from public.sl_admin_participations where display_name = 'شهادة رابعة تجريبية') = 'revoked');
select pg_temp.chk('F.3 سجل الشهادات للمديرة: كل السجلات بحالاتها (سارية 2، ملغاة 2، قيد الإصدار 1)',
  (select count(*) filter (where e->>'status' = 'valid') = 2 and count(*) filter (where e->>'status' = 'revoked') = 2
          and count(*) filter (where e->>'status' = 'pending') = 1
     from jsonb_array_elements(public.sl_admin_certificates()->'rows') e
    where e->>'name_on_cert' like 'شهادة%'));
select pg_temp.chk('F.4 سجل الشهادات بلا رموز أو إجابات أو معرفات داخلية',
  (select bool_and(not (e ? 'token_hash') and not (e ? 'participation_id') and not (e ? 'id') and not (e ? 'answers'))
     from jsonb_array_elements(public.sl_admin_certificates()->'rows') e));
select pg_temp.chk('F.5 سجل الشهادات محدود الحجم وصفحاته صحيحة',
  jsonb_array_length(public.sl_admin_certificates(2, 0)->'rows') = 2 and (public.sl_admin_certificates(2, 0)->>'next_offset')::int = 2
  and jsonb_array_length(public.sl_admin_certificates(100000, 0)->'rows') <= 1000);
reset role;

-- =====================================================================
-- ح. قيود القاعدة حتى للمالك
-- =====================================================================
select pg_temp.expect_error('G.1 حتى المالك لا يُدرج شهادة سارية مباشرة',
  $q$insert into public.certificates (participation_id, name_on_cert, ref_no, status)
     select id, display_name, 'SL-2026-ZZZZ-ZZZ1', 'valid' from public.participations where display_name = 'شهادة ثالثة تجريبية'$q$, 'SL:not_completed|SL:invalid_certificate_status');
select pg_temp.expect_error('G.2 حتى المالك لا يحجز شهادة ثانية نشطة للمشاركة نفسها',
  $q$insert into public.certificates (participation_id, name_on_cert, ref_no)
     select participation_id, name_on_cert, 'SL-2026-ZZZZ-ZZZ2' from public.certificates where ref_no = pg_temp.ctx('K1_ref')$q$, '23505');
select pg_temp.expect_error('G.3 لا رجوع من السارية إلى قيد الإصدار',
  $q$update public.certificates set status = 'pending' where ref_no = pg_temp.ctx('K1_ref')$q$, 'SL:certificate_immutable');
select pg_temp.expect_error('G.4 لا تغيير للاسم مع الاعتماد',
  $q$update public.certificates c set status = 'valid', name_on_cert = 'اسم آخر' from public.participations p
     where p.id = c.participation_id and p.display_name = 'شهادة خامسة تجريبية' and c.status = 'pending'$q$, 'SL:certificate_immutable');
select pg_temp.expect_error('G.5 لا إحياء لشهادة ملغاة',
  $q$update public.certificates set status = 'valid', revoked_at = null, revoke_reason = null where ref_no = pg_temp.ctx('K4_ref')$q$, 'SL:certificate_immutable');
select pg_temp.expect_error('G.6 حالة غير معروفة مرفوضة بالقيد',
  $q$update public.certificates set status = 'draft' where ref_no = pg_temp.ctx('K1_ref')$q$, '23514|SL:certificate_immutable');

-- =====================================================================
-- ط. الصلاحيات والتعريفات
-- =====================================================================
select pg_temp.chk('H.1 الحجز والاعتماد: SECURITY DEFINER بمسار بحث فارغ، ولـ service_role وحده',
  (select bool_and(prosecdef and 'search_path=""' = any(proconfig)) from pg_proc
    where oid in ('public.sl_certificate_reserve(text)'::regprocedure, 'public.sl_certificate_finalize(text, text)'::regprocedure, 'public.sl_admin_certificates(integer, integer)'::regprocedure, 'public.sl_verify_certificate(text, text)'::regprocedure))
  and has_function_privilege('service_role', 'public.sl_certificate_reserve(text)', 'execute')
  and has_function_privilege('service_role', 'public.sl_certificate_finalize(text, text)', 'execute')
  and not has_function_privilege('anon', 'public.sl_admin_certificates(integer, integer)', 'execute')
  and has_function_privilege('anon', 'public.sl_verify_certificate(text, text)', 'execute'));
select pg_temp.chk('H.2 الفهرس الفريد: شهادة نشطة واحدة (قيد الإصدار أو سارية) لكل مشاركة',
  exists (select 1 from pg_indexes where schemaname = 'public' and indexname = 'certificates_one_active_uq' and indexdef ~ 'UNIQUE')
  and to_regclass('public.certificates_one_valid_uq') is null);
select pg_temp.chk('H.3 القيمة الافتراضية لحالة الشهادة: pending',
  (select column_default from information_schema.columns where table_schema = 'public' and table_name = 'certificates' and column_name = 'status') like '''pending''%');
select pg_temp.chk('H.4 سجل الاستعلامات خاص: لا صلاحية عليه لأي دور خارجي',
  not has_table_privilege('anon', 'sl_private.verify_hits', 'select') and not has_table_privilege('authenticated', 'sl_private.verify_hits', 'select')
  and not has_table_privilege('service_role', 'sl_private.verify_hits', 'insert'));

-- =====================================================================
-- النتيجة
-- =====================================================================
select row_number() over (order by ts) as "#", case when ok then 'PASS' else 'FAIL' end as result, name, detail
  from pg_temp.t_results order by ts;

do $$
declare total int; failed int; names text;
begin
  select count(*), count(*) filter (where not ok), string_agg(name, ' | ') filter (where not ok)
    into total, failed, names from pg_temp.t_results;
  if failed > 0 then
    raise exception 'SL-CERT-TESTS FAILED: % of % — %', failed, total, names;
  end if;
  raise exception 'SL-CERT-TESTS PASSED %/% — تراجع مقصود عن كل بيانات الاختبار، ولم يُحفظ شيء.', total, total;
end $$;
