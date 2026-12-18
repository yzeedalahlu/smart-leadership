-- =====================================================================
-- مبادرة «القيادة الذكية» · قاعدة البيانات · 004 اختبارات حماية لوحة المديرة
-- ---------------------------------------------------------------------
-- يُشغَّل بعد 001 و003 بالدور postgres (SQL Editor أو psql).
-- • معاملة واحدة تُلغى في النهاية: لا يبقى أي سجل اختبار.
-- • بيانات افتراضية فقط، وحسابات Auth وهمية بمعرّفات ثابتة.
-- • الصلاحيات تُختبر بالأدوار الفعلية (anon و authenticated و service_role)
--   وسياق JWT كما تضبطه Supabase، أي كما يصل استدعاء API مباشر.
-- • آخر أمر يُنهي المعاملة بخطأ مقصود يحمل الخلاصة:
--     SL-ADMIN-TESTS PASSED n/n   أو   SL-ADMIN-TESTS FAILED …
-- =====================================================================

begin;

do $$ begin
  if to_regprocedure('public.sl_admin_dashboard(integer, timestamp with time zone, uuid)') is null then
    raise exception 'SL: نفّذي 003_admin_dashboard.sql أولًا.';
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
-- إصدار الشهادة كما في حالة القاعدة: قبل 005 بالدالة المباشرة (بدور المتصل)،
-- وبعد 005 بالحجز ثم الاعتماد، وهو ما تفعله دالة الخادم certificate-pdf بعد نجاح التوليد.
create function pg_temp.issue_srv(p_token text) returns jsonb
language plpgsql security definer as $$
declare c jsonb;
begin
  c := public.sl_certificate_reserve(p_token);
  perform public.sl_certificate_finalize(p_token, c->>'ref_no');
  return public.sl_get(p_token);
end $$;
create function pg_temp.issue(p_token text) returns jsonb
language plpgsql as $$
begin
  if to_regprocedure('public.sl_certificate_reserve(text)') is null then
    return public.sl_issue_certificate(p_token);
  end if;
  return pg_temp.issue_srv(p_token);
end $$;
create function pg_temp.ctx(p_k text) returns text language sql as $$ select v from pg_temp.t_ctx where k = p_k $$;
create function pg_temp.put(p_k text, p_v text) returns void language sql as $$
  insert into pg_temp.t_ctx values (p_k, p_v) on conflict (k) do update set v = excluded.v $$;

-- حسابات وهمية: مديرة، ومستخدمة عادية، ومستخدمة وضعت الدور في user_metadata فقط
insert into auth.users (id, email, aud, role, raw_app_meta_data, raw_user_meta_data) values
  ('00000000-0000-4000-8000-0000000000a1', 'principal@example.test', 'authenticated', 'authenticated', '{"sl_role":"principal"}', '{}'),
  ('00000000-0000-4000-8000-0000000000b2', 'user@example.test',      'authenticated', 'authenticated', '{}', '{}'),
  ('00000000-0000-4000-8000-0000000000c3', 'self@example.test',      'authenticated', 'authenticated', '{}', '{"sl_role":"principal"}');

-- =====================================================================
-- أ. رحلات افتراضية بالدور anon (كما يستدعيها المتصفح)
--   P1 prin مكتملة + شهادة      P2 teach مكتملة دون شهادة
--   P3 stud مكتملة + شهادة تُلغى  P4 admin بعد الإقرار
--   P5 teach بعد القبلي          P6 stud بدأت فقط
-- =====================================================================
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
do $$
declare r jsonb;
begin
  r := public.sl_start('prin',  'مشاركة أولى تجريبية');  perform pg_temp.put('P1', r->>'token');
  r := public.sl_start('teach', 'مشاركة ثانية تجريبية'); perform pg_temp.put('P2', r->>'token');
  r := public.sl_start('stud',  'مشاركة ثالثة تجريبية'); perform pg_temp.put('P3', r->>'token');
  r := public.sl_start('admin', 'مشاركة رابعة تجريبية'); perform pg_temp.put('P4', r->>'token');
  r := public.sl_start('teach', 'مشاركة خامسة تجريبية'); perform pg_temp.put('P5', r->>'token');
  r := public.sl_start('stud',  'مشاركة سادسة تجريبية'); perform pg_temp.put('P6', r->>'token');
  perform public.sl_submit_pre(pg_temp.ctx('P1'), '[1,2,1,0,1,0]'); perform public.sl_acknowledge(pg_temp.ctx('P1'));
  perform public.sl_submit_post(pg_temp.ctx('P1'), '[2,0,1,0,1,0]');
  perform public.sl_submit_pre(pg_temp.ctx('P2'), '[2,1,0,0,0,0]'); perform public.sl_acknowledge(pg_temp.ctx('P2'));
  perform public.sl_submit_post(pg_temp.ctx('P2'), '[0,2,0,0,0,1]');
  perform public.sl_submit_pre(pg_temp.ctx('P3'), '[1,0,2,0,2,1]'); perform public.sl_acknowledge(pg_temp.ctx('P3'));
  perform public.sl_submit_post(pg_temp.ctx('P3'), '[2,1,0,2,1,0]');
  perform public.sl_submit_pre(pg_temp.ctx('P4'), '[0,2,1,1,2,0]'); perform public.sl_acknowledge(pg_temp.ctx('P4'));
  perform public.sl_submit_pre(pg_temp.ctx('P5'), '[0,0,0,0,0,0]');
end $$;

-- =====================================================================
-- ب. قواعد إصدار الشهادة (من المتصفح برمز المشاركة، ويتحقق منها الخادم)
-- =====================================================================
do $$
declare r1 jsonb; r2 jsonb;
begin
  begin perform pg_temp.issue(pg_temp.ctx('P4')); perform pg_temp.chk('C.1 لا شهادة بعد الإقرار ودون القياس البعدي', false);
  exception when others then perform pg_temp.chk('C.1 لا شهادة بعد الإقرار ودون القياس البعدي', sqlerrm = 'SL:not_completed', sqlerrm); end;
  begin perform pg_temp.issue(pg_temp.ctx('P5')); perform pg_temp.chk('C.2 لا شهادة بعد القبلي فقط', false);
  exception when others then perform pg_temp.chk('C.2 لا شهادة بعد القبلي فقط', sqlerrm = 'SL:not_completed', sqlerrm); end;
  begin perform pg_temp.issue(pg_temp.ctx('P6')); perform pg_temp.chk('C.3 لا شهادة بعد البدء فقط', false);
  exception when others then perform pg_temp.chk('C.3 لا شهادة بعد البدء فقط', sqlerrm = 'SL:not_completed', sqlerrm); end;
  begin perform pg_temp.issue('AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'); perform pg_temp.chk('C.4 رمز غير صحيح لا يصدر شهادة', false);
  exception when others then perform pg_temp.chk('C.4 رمز غير صحيح لا يصدر شهادة', sqlerrm = 'SL:invalid_token', sqlerrm); end;
  r1 := pg_temp.issue(pg_temp.ctx('P1'));
  r2 := pg_temp.issue(pg_temp.ctx('P1'));
  perform pg_temp.chk('C.5 بعد الإتمام: شهادة برقم مرجعي صحيح وتاريخ إصدار',
    r1->'certificate'->>'ref_no' ~ '^SL-[0-9]{4}-[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$' and r1->'certificate'->>'issued_at' is not null, r1->>'certificate');
  perform pg_temp.chk('C.6 إعادة الطلب (إعادة التنزيل أو انقطاع الاتصال) تعيد الشهادة نفسها دون سجل جديد',
    r1->'certificate' = r2->'certificate', r2->>'certificate');
  perform pg_temp.put('P1_ref', r1->'certificate'->>'ref_no');
  r1 := pg_temp.issue(pg_temp.ctx('P3'));
  perform pg_temp.put('P3_ref', r1->'certificate'->>'ref_no');
end $$;
select pg_temp.expect_error('C.7 الاسم يُقفل بعد الإصدار (لا تغيير للاسم المطبوع برمز المشاركة)',
  $q$select public.sl_update_setup(pg_temp.ctx('P1'), null, 'اسم مختلف تجريبي')$q$, 'SL:name_locked');
select pg_temp.expect_error('C.8 anon لا يسجل شهادة مباشرة في الجدول',
  $q$insert into public.certificates (participation_id, name_on_cert, ref_no) select gen_random_uuid(), 'اسم تجريبي', 'SL-2026-AAAA-AAAA'$q$, '42501');
reset role;

-- قيد قاعدة البيانات: شهادة سارية واحدة لكل مشاركة حتى للمالك
select pg_temp.expect_error('C.9 حتى المالك لا يسجل شهادة سارية ثانية للمشاركة نفسها',
  $q$insert into public.certificates (participation_id, name_on_cert, ref_no)
     select c.participation_id, c.name_on_cert, 'SL-2026-ZZZZ-ZZZZ' from public.certificates c where c.ref_no = pg_temp.ctx('P1_ref')$q$, '23505');
select pg_temp.expect_error('C.10 حتى المالك لا يسجل شهادة لمشاركة غير مكتملة',
  $q$insert into public.certificates (participation_id, name_on_cert, ref_no)
     select id, display_name, 'SL-2026-YYYY-YYYY' from public.participations where display_name = 'مشاركة رابعة تجريبية'$q$, 'SL:not_completed');

-- المديرة تلغي شهادة P3، ثم لا تستطيع المستفيدة إعادة إصدارها بنفسها
set local role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","sub":"00000000-0000-4000-8000-0000000000a1"}', true);
do $$ begin perform public.sl_admin_revoke_certificate(pg_temp.ctx('P3_ref'), 'إلغاء تجريبي'); end $$;
reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select pg_temp.expect_error('C.11 الشهادة الملغاة لا تعيد المستفيدة إصدارها لنفسها',
  $q$select pg_temp.issue(pg_temp.ctx('P3'))$q$, 'SL:certificate_revoked');
select pg_temp.chk('C.12 التحقق العام يميز الملغاة', (public.sl_verify_certificate(pg_temp.ctx('P3_ref'))->>'status') = 'revoked');
select pg_temp.chk('C.13 التحقق العام يميز السارية', (public.sl_verify_certificate(pg_temp.ctx('P1_ref'))->>'status') = 'valid');
select pg_temp.chk('C.14 التحقق العام: رقم غير موجود = لم تصدر', (public.sl_verify_certificate('SL-2026-0000-0000')->>'found')::boolean = false);
reset role;

-- =====================================================================
-- 1. الزائر غير المسجل (anon) واستدعاء API المباشر
-- =====================================================================
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select pg_temp.expect_error('1.1 الزائر لا ينفذ دالة اللوحة',            'select public.sl_admin_dashboard()', '42501');
select pg_temp.expect_error('1.2 الزائر لا يقرأ المشاركات',              'select count(*) from public.participations', '42501');
select pg_temp.expect_error('1.3 الزائر لا يقرأ الشهادات',               'select count(*) from public.certificates', '42501');
select pg_temp.expect_error('1.4 الزائر لا يقرأ سجل المديرة',            'select count(*) from public.sl_admin_participations', '42501');
select pg_temp.expect_error('1.5 الزائر لا يلغي شهادة',                  $q$select public.sl_admin_revoke_certificate(pg_temp.ctx('P1_ref'), 'سبب تجريبي')$q$, '42501');
select pg_temp.expect_error('1.6 الزائر لا يصل إلى مفتاح الإجابات',      $q$select sl_private.by_app('1.0-phase1','prin','pre','{1,2,0,2,0,1}')$q$, '42501');
reset role;

-- =====================================================================
-- 2. حساب مسجل غير مصرح له
-- =====================================================================
set local role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","sub":"00000000-0000-4000-8000-0000000000b2"}', true);
select pg_temp.expect_error('2.1 حساب مسجل غير إداري: دالة اللوحة مرفوضة', 'select public.sl_admin_dashboard()', 'SL:forbidden');
select pg_temp.chk('2.2 حساب مسجل غير إداري: صفر مشاركات (RLS)', (select count(*) from public.participations) = 0);
select pg_temp.chk('2.3 حساب مسجل غير إداري: صفر شهادات (RLS)', (select count(*) from public.certificates) = 0);
select pg_temp.expect_error('2.4 حساب مسجل غير إداري لا يلغي شهادة',     $q$select public.sl_admin_revoke_certificate(pg_temp.ctx('P1_ref'), 'سبب تجريبي')$q$, 'SL:forbidden');
select pg_temp.expect_error('2.5 حساب مسجل غير إداري لا يصحح اسمًا',     $q$select public.sl_admin_correct_name(gen_random_uuid(), 'اسم تجريبي', 'سبب')$q$, 'SL:forbidden');
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","sub":"00000000-0000-4000-8000-0000000000c3","user_metadata":{"sl_role":"principal"},"app_metadata":{"sl_role":"principal"}}', true);
select pg_temp.expect_error('2.6 الدور في user_metadata أو JWT مزور لا يفتح اللوحة (يُقرأ من auth.users)', 'select public.sl_admin_dashboard()', 'SL:forbidden');
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated"}', true);
select pg_temp.expect_error('2.7 جلسة بلا هوية (منتهية أو ناقصة) لا تفتح اللوحة', 'select public.sl_admin_dashboard()', 'SL:forbidden');
reset role;
set local role service_role;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
select pg_temp.expect_error('2.8 service_role ليس مديرة: لا ينفذ دالة اللوحة', 'select public.sl_admin_dashboard()', '42501');
reset role;

-- =====================================================================
-- 3. المديرة المصرح لها: القراءة الكاملة الصحيحة
-- =====================================================================
set local role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","sub":"00000000-0000-4000-8000-0000000000a1"}', true);
do $$
declare d jsonb; rows jsonb; one jsonb; bad int;
begin
  d := public.sl_admin_dashboard();
  rows := d->'rows';
  perform pg_temp.chk('3.1 المديرة تقرأ كل المشاركات (6) في صفحة واحدة دون مؤشر استكمال',
    jsonb_array_length(rows) = 6 and d->'next' = 'null'::jsonb and d->>'as_of' is not null, jsonb_array_length(rows)::text);
  perform pg_temp.chk('3.2 لا رموز ولا بصمات ولا إجابات خام في البيانات',
    not exists (select 1 from jsonb_array_elements(rows) e where e ?| array['token', 'token_hash', 'pre_answers', 'post_answers', 'qbank_version'])
    and d::text !~ '[0-9a-f]{64}');
  -- مطابقة كل صف لعرض 001 (sl_admin_participations)
  select count(*) into bad
    from jsonb_array_elements(rows) e
    join public.sl_admin_participations v on v.id = (e->>'id')::uuid
   where (e->>'pre_percent')::int is distinct from v.pre_percent
      or (e->>'post_percent')::int is distinct from v.post_percent
      or (e->>'diff_points')::int is distinct from v.diff_points
      or e->>'result_kind' is distinct from v.result_kind
      or e->>'certificate_status' is distinct from v.certificate_status
      or e->>'certificate_ref' is distinct from v.certificate_ref
      or e->>'status' is distinct from v.status
      or e->>'display_name' is distinct from v.display_name
      or (e->>'started_at')::timestamptz is distinct from v.started_at;
  perform pg_temp.chk('3.3 كل صف يطابق عرض المديرة في 001 (النسب والفرق والحالة والشهادة)', bad = 0, bad::text);
  -- نتائج التطبيقات: مجموعها = عدد الصحيح، ومتوسطاتها = العرض sl_admin_impact_by_app
  select count(*) into bad from jsonb_array_elements(rows) e
   where (e->'pre_by_app' <> 'null'::jsonb and (select sum(x::int) from jsonb_array_elements_text(e->'pre_by_app') x) <> (e->>'pre_correct')::int)
      or (e->'post_by_app' <> 'null'::jsonb and (select sum(x::int) from jsonb_array_elements_text(e->'post_by_app') x) <> (e->>'post_correct')::int)
      or ((e->'pre_by_app' = 'null'::jsonb) <> (e->'pre_correct' = 'null'::jsonb));
  perform pg_temp.chk('3.4 نتائج كل تطبيق لكل مشاركة متسقة مع الدرجة الكلية', bad = 0, bad::text);
  select count(*) into bad from public.sl_admin_impact_by_app v
   where round(v.avg_pre_of_2, 2) is distinct from (
           select round(avg((e->'pre_by_app'->>(k::int - 1))::numeric), 2)
             from jsonb_array_elements(rows) e, (values ('prin','copilot',1),('prin','automate',2),('prin','lists',3),('admin','copilot',1),('admin','automate',2),('admin','lists',3),('teach','reading',1),('teach','whiteboard',2),('teach','notebook',3),('stud','reading',1),('stud','whiteboard',2),('stud','notebook',3)) t(tr, app, k)
            where e->>'track' = v.track and e->>'status' = 'completed' and t.tr = v.track and t.app = v.app)
      or round(v.avg_post_of_2, 2) is distinct from (
           select round(avg((e->'post_by_app'->>(k::int - 1))::numeric), 2)
             from jsonb_array_elements(rows) e, (values ('prin','copilot',1),('prin','automate',2),('prin','lists',3),('admin','copilot',1),('admin','automate',2),('admin','lists',3),('teach','reading',1),('teach','whiteboard',2),('teach','notebook',3),('stud','reading',1),('stud','whiteboard',2),('stud','notebook',3)) t(tr, app, k)
            where e->>'track' = v.track and e->>'status' = 'completed' and t.tr = v.track and t.app = v.app);
  perform pg_temp.chk('3.5 متوسطات التطبيقات من الصفوف = عرض المقارنة حسب التطبيق (9 صفوف)', bad = 0 and (select count(*) from public.sl_admin_impact_by_app) = 9, bad::text);
  one := (select x from jsonb_array_elements(rows) x where x->>'certificate_ref' = pg_temp.ctx('P1_ref'));
  perform pg_temp.chk('3.6 الشهادة السارية: الرقم وتاريخ الإصدار من سجل الشهادات',
    one->>'certificate_status' = 'valid'
    and (one->>'certificate_issued_at')::timestamptz = (select issued_at from public.certificates where ref_no = pg_temp.ctx('P1_ref')), one::text);
  one := (select x from jsonb_array_elements(rows) x where x->>'display_name' = 'مشاركة ثالثة تجريبية');
  perform pg_temp.chk('3.7 الشهادة الملغاة: الحالة «revoked» وتاريخ الإلغاء، دون رقم مرجعي ساري',
    one->>'certificate_status' = 'revoked' and one->'certificate_ref' = 'null'::jsonb and one->>'certificate_revoked_at' is not null, one::text);
  one := (select x from jsonb_array_elements(rows) x where x->>'display_name' = 'مشاركة ثانية تجريبية');
  perform pg_temp.chk('3.8 المكتملة دون شهادة: «none»', one->>'certificate_status' = 'none' and one->'certificate_issued_at' = 'null'::jsonb, one::text);
  one := (select x from jsonb_array_elements(rows) x where x->>'display_name' = 'مشاركة سادسة تجريبية');
  perform pg_temp.chk('3.9 المشاركة التي بدأت فقط: لا نتائج ولا شهادة',
    one->'pre_correct' = 'null'::jsonb and one->'pre_by_app' = 'null'::jsonb and one->>'certificate_status' = 'none', one::text);
end $$;

-- الصفحات: ترتيب ثابت، ولا تكرار ولا فقد
do $$
declare d jsonb; seen text[] := '{}'; s timestamptz; i uuid; pages int := 0;
begin
  loop
    d := public.sl_admin_dashboard(2, s, i);
    pages := pages + 1;
    seen := seen || array(select x->>'id' from jsonb_array_elements(d->'rows') x);
    exit when d->'next' = 'null'::jsonb or pages > 10;
    s := (d->'next'->>'started_at')::timestamptz; i := (d->'next'->>'id')::uuid;
  end loop;
  perform pg_temp.chk('3.10 الجلب على دفعات (2 في كل صفحة): كل المشاركات مرة واحدة بالترتيب نفسه',
    pages = 3 and cardinality(seen) = 6 and (select count(distinct x) from unnest(seen) x) = 6
    and seen = array(select x->>'id' from jsonb_array_elements(public.sl_admin_dashboard(100)->'rows') x), pages::text);
  perform pg_temp.chk('3.11 حد الدفعة مضبوط (0 ← 1، 5000 ← 1000 على الأكثر)',
    jsonb_array_length(public.sl_admin_dashboard(0)->'rows') = 1 and jsonb_array_length(public.sl_admin_dashboard(5000)->'rows') = 6);
end $$;
select pg_temp.expect_error('3.12 مؤشر صفحة ناقص مرفوض', $q$select public.sl_admin_dashboard(10, now(), null)$q$, 'SL:invalid_cursor');

-- =====================================================================
-- 4. لا تعديل ولا حذف حتى من حساب المديرة، وحماية الأعمدة التقنية
-- =====================================================================
select pg_temp.expect_error('4.1 المديرة لا تعدّل الدرجات',          'update public.participations set pre_correct = 6', '42501');
select pg_temp.expect_error('4.2 المديرة لا تحذف المشاركات',          'delete from public.participations', '42501');
select pg_temp.expect_error('4.3 المديرة لا تضيف مشاركات',            $q$insert into public.participations (display_name, track, token_hash) values ('اسم تجريبي','prin',sha256('x'))$q$, '42501');
select pg_temp.expect_error('4.4 المديرة لا تعدّل الشهادات مباشرة',  $q$update public.certificates set status = 'valid'$q$, '42501');
select pg_temp.expect_error('4.5 المديرة لا تحذف الشهادات',           'delete from public.certificates', '42501');
select pg_temp.expect_error('4.6 المديرة لا تقرأ بصمات الرموز',       'select token_hash from public.participations', '42501');
select pg_temp.expect_error('4.7 المديرة لا تقرأ الإجابات الخام مباشرة', 'select pre_answers from public.participations', '42501');
select pg_temp.chk('4.8 المديرة تقرأ الأعمدة المسموحة', (select count(display_name) from public.participations) = 6);
select pg_temp.expect_error('4.9 المديرة لا تصل إلى مفتاح الإجابات', $q$select sl_private.answer_key('1.0-phase1','prin','pre')$q$, '42501');
reset role;

-- =====================================================================
-- 5. سلامة البنية: RLS، والصلاحيات، ودوال SECURITY DEFINER
-- =====================================================================
select pg_temp.chk('5.1 RLS مفعّل على الجدولين',
  (select bool_and(relrowsecurity) from pg_class where oid in ('public.participations'::regclass, 'public.certificates'::regclass)));
select pg_temp.chk('5.2 سياستان فقط، للقراءة، للدور authenticated، بشرط is_admin',
  (select count(*) = 2 and bool_and(cmd = 'SELECT' and roles = '{authenticated}' and qual like '%is_admin%')
     from pg_policies where schemaname = 'public' and tablename in ('participations', 'certificates')));
select pg_temp.chk('5.3 دالة اللوحة: SECURITY DEFINER ومسار بحث فارغ',
  (select prosecdef and 'search_path=""' = any(proconfig) from pg_proc where oid = 'public.sl_admin_dashboard(integer, timestamptz, uuid)'::regprocedure));
select pg_temp.chk('5.4 دالة اللوحة: التنفيذ للدور authenticated فقط (لا anon ولا PUBLIC ولا service_role)',
  has_function_privilege('authenticated', 'public.sl_admin_dashboard(integer, timestamptz, uuid)', 'execute')
  and not has_function_privilege('anon', 'public.sl_admin_dashboard(integer, timestamptz, uuid)', 'execute')
  and not has_function_privilege('service_role', 'public.sl_admin_dashboard(integer, timestamptz, uuid)', 'execute')
  and not exists (select 1 from information_schema.routine_privileges where routine_name = 'sl_admin_dashboard' and grantee = 'PUBLIC'));
select pg_temp.chk('5.5 كل دوال SECURITY DEFINER للمبادرة (13، و16 بعد 005) بمسار بحث فارغ',
  (select count(*) = 13 + 3 * (to_regproc('public.sl_certificate_reserve') is not null)::int and bool_and('search_path=""' = any(coalesce(p.proconfig, '{}')))
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where p.prosecdef and (n.nspname = 'sl_private' or (n.nspname = 'public' and p.proname like 'sl\_%'))));
select pg_temp.chk('5.6 anon لا ينفذ أي دالة إدارية',
  not has_function_privilege('anon', 'public.sl_admin_revoke_certificate(text, text)', 'execute')
  and not has_function_privilege('anon', 'public.sl_admin_correct_name(uuid, text, text)', 'execute'));
select pg_temp.chk('5.7 حساب مسجل لا يملك صلاحية على عمود بصمة الرمز ولا الإجابات',
  not has_column_privilege('authenticated', 'public.participations', 'token_hash', 'select')
  and not has_column_privilege('authenticated', 'public.participations', 'pre_answers', 'select')
  and not has_column_privilege('authenticated', 'public.participations', 'post_answers', 'select'));
select pg_temp.chk('5.8 لا كتابة مباشرة لأي دور خارجي على الجدولين',
  not exists (select 1 from information_schema.role_table_grants
               where table_schema = 'public' and table_name in ('participations', 'certificates')
                 and grantee in ('anon', 'authenticated', 'service_role', 'PUBLIC')
                 and privilege_type in ('INSERT', 'UPDATE', 'DELETE', 'TRUNCATE')));
select pg_temp.chk('5.9 لا مفاتيح أو أسرار مكتوبة في دوال المبادرة',
  not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
               where (n.nspname = 'sl_private' or (n.nspname = 'public' and p.proname like 'sl\_%'))
                 and p.prosrc ~* '(sb_secret_|service_role_key|eyJhbGci|-----BEGIN)'));
select pg_temp.chk('5.10 الإصدار: قبل 005 للمتصفح برمز المشاركة، وبعده لدالة الخادم فقط (لا anon ولا authenticated)',
  case when to_regproc('public.sl_certificate_reserve') is null then has_function_privilege('anon', 'public.sl_issue_certificate(text)', 'execute')
       else not has_function_privilege('anon', 'public.sl_issue_certificate(text)', 'execute')
        and not has_function_privilege('authenticated', 'public.sl_issue_certificate(text)', 'execute')
        and not has_function_privilege('anon', 'public.sl_certificate_reserve(text)', 'execute')
        and not has_function_privilege('anon', 'public.sl_certificate_finalize(text, text)', 'execute')
        and not has_function_privilege('authenticated', 'public.sl_certificate_finalize(text, text)', 'execute') end
  and (select prosecdef and 'search_path=""' = any(proconfig) from pg_proc where oid = 'public.sl_issue_certificate(text)'::regprocedure));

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
    raise exception 'SL-ADMIN-TESTS FAILED: % of % — %', failed, total, names;
  end if;
  raise exception 'SL-ADMIN-TESTS PASSED %/% — تراجع مقصود عن كل بيانات الاختبار، ولم يُحفظ شيء.', total, total;
end $$;
