-- =====================================================================
-- مبادرة «القيادة الذكية» · قاعدة البيانات · 002 اختبارات الحماية
-- ---------------------------------------------------------------------
-- يُشغَّل بعد 001_initial_schema.sql بالدور postgres (SQL Editor أو psql).
--
-- • كل شيء داخل معاملة واحدة تُلغى في النهاية: لا يبقى أي سجل اختبار.
-- • بيانات افتراضية فقط. حسابات Auth الثلاثة وهمية ومعرّفاتها ثابتة.
-- • الصلاحيات تُختبر بالأدوار الفعلية (anon و authenticated و service_role)
--   مع سياق JWT كما تضبطه Supabase (request.jwt.claims)، لا بالمالك وحده.
-- • آخر أمر يُنهي المعاملة عمدًا بخطأ يحمل الخلاصة:
--     SL-TESTS PASSED n/n  ← نجحت كل الاختبارات، ولم يُحفظ شيء
--     SL-TESTS FAILED …    ← أسماء الاختبارات الفاشلة
--   الخطأ هنا مقصود: يضمن التراجع حتى لو لم يُنفَّذ ROLLBACK، ويظهر
--   في SQL Editor. في psql يُعرض جدول النتائج كاملًا قبله.
-- =====================================================================

begin;

do $$ begin
  if to_regclass('public.participations') is null then
    raise exception 'SL: نفّذي 001_initial_schema.sql أولًا.';
  end if;
end $$;

-- ---------------------------------------------------------------------
-- أدوات الاختبار (مؤقتة، تختفي مع المعاملة)
-- ---------------------------------------------------------------------
create temp table t_results (ts timestamptz default clock_timestamp(), name text, ok boolean, detail text) on commit drop;
create temp table t_ctx (k text primary key, v text) on commit drop;
grant all on t_results, t_ctx to anon, authenticated, service_role;

create function pg_temp.chk(p_name text, p_ok boolean, p_detail text default null) returns void
language sql as $$ insert into pg_temp.t_results (name, ok, detail) values (p_name, coalesce(p_ok, false), p_detail) $$;

-- ينفذ أمرًا ويتوقع خطأ يطابق النمط (رمز SQLSTATE أو جزء من الرسالة)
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

-- حسابات Auth وهمية: مديرة مصرح لها، ومستخدمة عادية، ومستخدمة وضعت الدور في user_metadata (يجب ألا يُعتد به)
insert into auth.users (id, email, aud, role, raw_app_meta_data, raw_user_meta_data) values
  ('00000000-0000-4000-8000-00000000a001', 'principal@example.test', 'authenticated', 'authenticated', '{"sl_role":"principal"}', '{}'),
  ('00000000-0000-4000-8000-00000000b002', 'user@example.test',      'authenticated', 'authenticated', '{}', '{}'),
  ('00000000-0000-4000-8000-00000000c003', 'self@example.test',      'authenticated', 'authenticated', '{}', '{"sl_role":"principal"}');

-- =====================================================================
-- أ. رحلات افتراضية كاملة بالدور anon (كما سيستدعيها المتصفح)
--   A مسار prin: قبلي 2/6 ← بعدي 5/6 (تحسن)
--   B مسار teach: 4/6 ← 2/6 (انخفاض)
--   C مسار admin: 3/6 ← 3/6 (ثبات)
--   D مسار stud: 6/6 ← 6/6 (ثبات كامل)
--   E مسار teach: متوقفة بعد الإقرار (غير مكتملة)
-- =====================================================================
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);

do $$
declare r jsonb;
begin
  r := public.sl_start('prin', '  هيفاء   تجريبية  ');                      perform pg_temp.put('A', r->>'token');
  perform pg_temp.chk('تنظيف الاسم: المسافات الزائدة تُحذف', r->>'name' = 'هيفاء تجريبية', r->>'name');
  perform pg_temp.chk('الرمز السري 43 حرفًا base64url', (r->>'token') ~ '^[A-Za-z0-9_-]{43}$');
  r := public.sl_start('teach', 'نورة تجريبية');                            perform pg_temp.put('B', r->>'token');
  r := public.sl_start('admin', 'ريم تجريبية');                             perform pg_temp.put('C', r->>'token');
  r := public.sl_start('stud',  'لمى تجريبية');                             perform pg_temp.put('D', r->>'token');
  r := public.sl_start('teach', 'سارة تجريبية');                            perform pg_temp.put('E', r->>'token');

  r := public.sl_submit_pre(pg_temp.ctx('A'), '[1,2,1,0,1,0]');
  perform pg_temp.chk('التصحيح في الخادم: A قبلي 2/6 = 33%', (r->'pre'->>'correct')::int = 2 and (r->'pre'->>'percent')::int = 33, r->>'pre');
  perform pg_temp.chk('المقارنة حسب التطبيق: A قبلي [2,0,0]', r->'pre'->'by_app' = '[2,0,0]'::jsonb, r->'pre'->>'by_app');
  perform public.sl_acknowledge(pg_temp.ctx('A'));
  r := public.sl_submit_post(pg_temp.ctx('A'), '[2,0,1,0,1,0]');
  perform pg_temp.chk('A: بعدي 5/6 = 83%، الفرق +50، الحالة up',
    (r->'post'->>'percent')::int = 83 and (r->'result'->>'diff_points')::int = 50 and r->'result'->>'kind' = 'up' and r->>'status' = 'completed', r::text);

  perform public.sl_submit_pre(pg_temp.ctx('B'), '[2,1,0,0,0,0]');  perform public.sl_acknowledge(pg_temp.ctx('B'));
  r := public.sl_submit_post(pg_temp.ctx('B'), '[0,2,0,0,0,1]');
  perform pg_temp.chk('B: 67% ← 33%، الفرق −33، الحالة down',
    (r->'pre'->>'percent')::int = 67 and (r->'post'->>'percent')::int = 33 and (r->'result'->>'diff_points')::int = -33 and r->'result'->>'kind' = 'down', r->>'result');

  perform public.sl_submit_pre(pg_temp.ctx('C'), '[0,2,1,0,0,1]');  perform public.sl_acknowledge(pg_temp.ctx('C'));
  r := public.sl_submit_post(pg_temp.ctx('C'), '[1,0,2,0,1,0]');
  perform pg_temp.chk('C: 50% ← 50%، الفرق 0، الحالة same', (r->'result'->>'diff_points')::int = 0 and r->'result'->>'kind' = 'same', r->>'result');

  perform public.sl_submit_pre(pg_temp.ctx('D'), '[1,0,2,0,2,1]');  perform public.sl_acknowledge(pg_temp.ctx('D'));
  r := public.sl_submit_post(pg_temp.ctx('D'), '[2,1,0,2,1,0]');
  perform pg_temp.chk('D: 100% ← 100%، الحالة fullSame', r->'result'->>'kind' = 'fullSame' and (r->'post'->>'percent')::int = 100, r->>'result');

  perform public.sl_submit_pre(pg_temp.ctx('E'), '[0,0,0,0,0,0]');  perform public.sl_acknowledge(pg_temp.ctx('E'));
end $$;

-- =====================================================================
-- 1. القراءة بدور مجهول
-- =====================================================================
select pg_temp.expect_error('1.1 anon لا يقرأ المشاركات',            'select * from public.participations', '42501');
select pg_temp.expect_error('1.2 anon لا يقرأ سجلات الشهادات',       'select * from public.certificates', '42501');
select pg_temp.expect_error('1.3 anon لا يقرأ سجل المديرة',           'select * from public.sl_admin_participations', '42501');
select pg_temp.expect_error('1.4 anon لا يقرأ ملخص الأثر',            'select * from public.sl_admin_impact_summary', '42501');
select pg_temp.expect_error('1.5 anon لا يقرأ المقارنة حسب التطبيق',  'select * from public.sl_admin_impact_by_app', '42501');
select pg_temp.expect_error('1.6 anon لا يصل إلى مفتاح الإجابات',     $q$select sl_private.answer_key('1.0-phase1','prin','pre')$q$, '42501');
select pg_temp.expect_error('1.7 anon لا يصل إلى دالة صلاحية المديرة', 'select sl_private.is_admin()', '42501');

-- =====================================================================
-- 2. الإدخال دون صلاحية
-- =====================================================================
select pg_temp.expect_error('2.1 anon لا يُدخل مشاركة مباشرة',
  $q$insert into public.participations (display_name, track, token_hash) values ('اسم تجريبي', 'prin', sha256('x'))$q$, '42501');
select pg_temp.expect_error('2.2 anon لا يُصدر شهادة مباشرة',
  $q$insert into public.certificates (participation_id, name_on_cert, ref_no) select gen_random_uuid(), 'اسم تجريبي', 'SL-2026-AAAA-AAAA'$q$, '42501');
select pg_temp.expect_error('2.3 anon لا ينفذ دالة إلغاء الشهادة',     $q$select public.sl_admin_revoke_certificate('SL-2026-AAAA-AAAA','سبب تجريبي')$q$, '42501');

-- =====================================================================
-- 3 و4. التعديل والحذف دون صلاحية
-- =====================================================================
select pg_temp.expect_error('3.1 anon لا يعدّل مشاركة مباشرة',  $q$update public.participations set pre_correct = 6$q$, '42501');
select pg_temp.expect_error('3.2 anon لا يلغي شهادة مباشرة',    $q$update public.certificates set status = 'revoked'$q$, '42501');
select pg_temp.expect_error('4.1 anon لا يحذف المشاركات',       'delete from public.participations', '42501');
select pg_temp.expect_error('4.2 anon لا يحذف الشهادات',        'delete from public.certificates', '42501');
select pg_temp.expect_error('4.3 anon لا يفرغ الجدول (TRUNCATE)', 'truncate public.participations', '42501');

-- =====================================================================
-- 6 و8 و9 و10. المسار والإجابات والمراحل والشهادة عبر دوال الرحلة (anon)
-- =====================================================================
select pg_temp.expect_error('6.1 مسار غير صالح يُرفض',           $q$select public.sl_start('teacher', 'اسم تجريبي')$q$, 'SL:invalid_track');
select pg_temp.expect_error('6.2 مسار فارغ يُرفض',               $q$select public.sl_start(null, 'اسم تجريبي')$q$, 'SL:invalid_track');
select pg_temp.expect_error('6.3 تغيير المسار إلى قيمة غير صالحة', $q$select public.sl_update_setup(pg_temp.ctx('A'), 'x', null)$q$, 'SL:invalid_track');
select pg_temp.expect_error('6.4 اسم بكلمة واحدة يُرفض',         $q$select public.sl_start('prin', 'هيفاء')$q$, 'SL:invalid_name');
select pg_temp.expect_error('6.5 اسم بأكواد HTML يُرفض',          $q$select public.sl_start('prin', '<script>alert(1)</script> اسم')$q$, 'SL:invalid_name');
select pg_temp.expect_error('6.6 اسم بأرقام يُرفض',               $q$select public.sl_start('prin', 'اسم 123 تجريبي')$q$, 'SL:invalid_name');
select pg_temp.expect_error('6.7 اسم أطول من 60 حرفًا يُرفض',     $q$select public.sl_start('prin', repeat('اسم ', 21))$q$, 'SL:invalid_name');

do $$
declare r jsonb; t text;
begin
  r := public.sl_start('prin', 'ضحى تجريبية'); t := r->>'token'; perform pg_temp.put('F', t);
  -- 8. إجابات غير صالحة
  begin perform public.sl_submit_pre(t, '[1,2,0,2,0]');        perform pg_temp.chk('8.1 خمس إجابات تُرفض', false);
  exception when others then perform pg_temp.chk('8.1 خمس إجابات تُرفض', sqlerrm = 'SL:invalid_answers', sqlerrm); end;
  begin perform public.sl_submit_pre(t, '[1,2,0,2,0,3]');      perform pg_temp.chk('8.2 قيمة 3 تُرفض', false);
  exception when others then perform pg_temp.chk('8.2 قيمة 3 تُرفض', sqlerrm = 'SL:invalid_answers', sqlerrm); end;
  begin perform public.sl_submit_pre(t, '[1,2,0,2,0,-1]');     perform pg_temp.chk('8.3 قيمة سالبة تُرفض', false);
  exception when others then perform pg_temp.chk('8.3 قيمة سالبة تُرفض', sqlerrm = 'SL:invalid_answers', sqlerrm); end;
  begin perform public.sl_submit_pre(t, '["1",2,0,2,0,1]');    perform pg_temp.chk('8.4 نص بدل رقم يُرفض', false);
  exception when others then perform pg_temp.chk('8.4 نص بدل رقم يُرفض', sqlerrm = 'SL:invalid_answers', sqlerrm); end;
  begin perform public.sl_submit_pre(t, '[1.5,2,0,2,0,1]');    perform pg_temp.chk('8.5 كسر عشري يُرفض', false);
  exception when others then perform pg_temp.chk('8.5 كسر عشري يُرفض', sqlerrm = 'SL:invalid_answers', sqlerrm); end;
  begin perform public.sl_submit_pre(t, '[null,2,0,2,0,1]');   perform pg_temp.chk('8.6 قيمة فارغة تُرفض', false);
  exception when others then perform pg_temp.chk('8.6 قيمة فارغة تُرفض', sqlerrm = 'SL:invalid_answers', sqlerrm); end;
  begin perform public.sl_submit_pre(t, '{"a":1}');            perform pg_temp.chk('8.7 كائن بدل مصفوفة يُرفض', false);
  exception when others then perform pg_temp.chk('8.7 كائن بدل مصفوفة يُرفض', sqlerrm = 'SL:invalid_answers', sqlerrm); end;
  begin perform public.sl_submit_pre(t, '[[1],2,0,2,0,1]');    perform pg_temp.chk('8.8 مصفوفة متداخلة تُرفض', false);
  exception when others then perform pg_temp.chk('8.8 مصفوفة متداخلة تُرفض', sqlerrm = 'SL:invalid_answers', sqlerrm); end;
  -- 9. تجاوز المراحل
  begin perform public.sl_acknowledge(t);                       perform pg_temp.chk('9.1 الإقرار قبل القبلي يُرفض', false);
  exception when others then perform pg_temp.chk('9.1 الإقرار قبل القبلي يُرفض', sqlerrm = 'SL:pre_required', sqlerrm); end;
  begin perform public.sl_submit_post(t, '[2,0,1,0,1,2]');      perform pg_temp.chk('9.2 البعدي قبل القبلي يُرفض', false);
  exception when others then perform pg_temp.chk('9.2 البعدي قبل القبلي يُرفض', sqlerrm = 'SL:ack_required', sqlerrm); end;
  r := public.sl_update_setup(t, 'admin', null);
  perform pg_temp.chk('9.3 تغيير المسار مسموح قبل اعتماد القبلي', r->>'track' = 'admin');
  r := public.sl_submit_pre(t, '[0,2,1,1,2,0]');
  perform pg_temp.chk('9.4 التصحيح بمفتاح المسار الجديد (admin 6/6)', (r->'pre'->>'correct')::int = 6, r->>'pre');
  r := public.sl_submit_pre(t, '[0,2,1,1,2,0]');
  perform pg_temp.chk('9.5 إعادة إرسال القبلي نفسه تعيد النتيجة نفسها دون تغيير', r->>'status' = 'pre_submitted' and (r->'pre'->>'correct')::int = 6);
  begin perform public.sl_submit_pre(t, '[0,0,0,0,0,0]');       perform pg_temp.chk('9.6 اعتماد القبلي مرة ثانية بإجابات مختلفة يُرفض', false);
  exception when others then perform pg_temp.chk('9.6 اعتماد القبلي مرة ثانية بإجابات مختلفة يُرفض', sqlerrm = 'SL:pre_already_submitted', sqlerrm); end;
  begin perform public.sl_update_setup(t, 'prin', null);        perform pg_temp.chk('9.7 تغيير المسار بعد القبلي يُرفض', false);
  exception when others then perform pg_temp.chk('9.7 تغيير المسار بعد القبلي يُرفض', sqlerrm = 'SL:track_locked', sqlerrm); end;
  begin perform public.sl_submit_post(t, '[1,0,2,2,0,1]');      perform pg_temp.chk('9.8 البعدي قبل الإقرار يُرفض', false);
  exception when others then perform pg_temp.chk('9.8 البعدي قبل الإقرار يُرفض', sqlerrm = 'SL:ack_required', sqlerrm); end;
  -- 10. الشهادة قبل الإتمام
  begin perform pg_temp.issue(t);                 perform pg_temp.chk('10.1 لا شهادة قبل الإتمام (بعد القبلي)', false);
  exception when others then perform pg_temp.chk('10.1 لا شهادة قبل الإتمام (بعد القبلي)', sqlerrm = 'SL:not_completed', sqlerrm); end;
  begin perform pg_temp.issue(pg_temp.ctx('E'));  perform pg_temp.chk('10.2 لا شهادة قبل الإتمام (بعد الإقرار)', false);
  exception when others then perform pg_temp.chk('10.2 لا شهادة قبل الإتمام (بعد الإقرار)', sqlerrm = 'SL:not_completed', sqlerrm); end;
  -- الإقرار مكرر لا يغير وقته؛ والبعدي مكرر بالإجابات نفسها يعيد النتيجة
  r := public.sl_acknowledge(t); perform pg_temp.put('F_ack', r->>'ack_at');
  r := public.sl_acknowledge(t);
  perform pg_temp.chk('9.9 تكرار الإقرار لا يغير وقته', r->>'ack_at' = pg_temp.ctx('F_ack'));
  r := public.sl_submit_post(t, '[1,0,2,2,0,1]');
  r := public.sl_submit_post(t, '[1,0,2,2,0,1]');
  perform pg_temp.chk('9.10 إعادة إرسال البعدي نفسه لا تغير شيئًا', r->>'status' = 'completed' and (r->'post'->>'correct')::int = 6);
  begin perform public.sl_submit_post(t, '[0,0,0,0,0,0]');      perform pg_temp.chk('9.11 اعتماد البعدي مرة ثانية بإجابات مختلفة يُرفض', false);
  exception when others then perform pg_temp.chk('9.11 اعتماد البعدي مرة ثانية بإجابات مختلفة يُرفض', sqlerrm = 'SL:post_already_submitted', sqlerrm); end;
end $$;

-- =====================================================================
-- 11 و12. الشهادات: عدم التكرار
-- =====================================================================
do $$
declare r1 jsonb; r2 jsonb; n int;
begin
  r1 := pg_temp.issue(pg_temp.ctx('A'));
  r2 := pg_temp.issue(pg_temp.ctx('A'));
  perform pg_temp.chk('11.1 إصدار الشهادة بعد الإتمام برقم مرجعي صحيح الصيغة',
    r1->'certificate'->>'ref_no' ~ '^SL-[0-9]{4}-[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$', r1->'certificate'->>'ref_no');
  perform pg_temp.chk('11.2 تكرار طلب الإصدار (تحديث الصفحة) يعيد الشهادة نفسها',
    r1->'certificate'->>'ref_no' = r2->'certificate'->>'ref_no');
  perform pg_temp.put('A_ref', r1->'certificate'->>'ref_no');
  perform pg_temp.issue(pg_temp.ctx('B'));
  perform pg_temp.issue(pg_temp.ctx('D'));
  begin perform public.sl_update_setup(pg_temp.ctx('A'), null, 'هيفاء معدلة');
        perform pg_temp.chk('11.3 لا تعديل للاسم من المستفيدة بعد صدور الشهادة', false);
  exception when others then perform pg_temp.chk('11.3 لا تعديل للاسم من المستفيدة بعد صدور الشهادة', sqlerrm = 'SL:name_locked', sqlerrm); end;
end $$;

-- =====================================================================
-- 14. عزل المشاركات: كل رمز يصل إلى مشاركته فقط
-- =====================================================================
do $$
declare ra jsonb; rb jsonb;
begin
  ra := public.sl_get(pg_temp.ctx('A')); rb := public.sl_get(pg_temp.ctx('B'));
  perform pg_temp.chk('14.1 رمز A يعيد بيانات A فقط', ra->>'name' = 'هيفاء تجريبية' and ra->>'track' = 'prin' and ra::text not like '%نورة%');
  perform pg_temp.chk('14.2 رمز B يعيد بيانات B فقط', rb->>'name' = 'نورة تجريبية' and rb::text not like '%هيفاء%');
  perform pg_temp.chk('14.3 الحالة المعادة لا تتضمن معرّف المشاركة ولا الرمز ولا بصمته',
    not (ra ? 'id') and not (ra ? 'token') and not (ra ? 'token_hash'));
  begin perform public.sl_get('AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'); perform pg_temp.chk('14.4 رمز مختلق يُرفض', false);
  exception when others then perform pg_temp.chk('14.4 رمز مختلق يُرفض', sqlerrm = 'SL:invalid_token', sqlerrm); end;
  begin perform public.sl_get(left(pg_temp.ctx('A'), 42) || 'x'); perform pg_temp.chk('14.5 رمز معدل بحرف واحد يُرفض', false);
  exception when others then perform pg_temp.chk('14.5 رمز معدل بحرف واحد يُرفض', sqlerrm = 'SL:invalid_token', sqlerrm); end;
  begin perform public.sl_get('هيفاء تجريبية'); perform pg_temp.chk('14.6 الاسم وحده لا يفتح أي مشاركة', false);
  exception when others then perform pg_temp.chk('14.6 الاسم وحده لا يفتح أي مشاركة', sqlerrm = 'SL:invalid_token', sqlerrm); end;
  begin perform public.sl_submit_pre(null, '[0,0,0,0,0,0]'); perform pg_temp.chk('14.7 الطلب دون رمز يُرفض', false);
  exception when others then perform pg_temp.chk('14.7 الطلب دون رمز يُرفض', sqlerrm = 'SL:invalid_token', sqlerrm); end;
end $$;

-- التحقق العام من الشهادة: لا يكشف الاسم ولا النتائج
do $$
declare v jsonb;
begin
  v := public.sl_verify_certificate(pg_temp.ctx('A_ref'));
  perform pg_temp.chk('V.1 التحقق العام: صالحة مع المسار والتاريخ فقط دون الاسم أو النتائج',
    v->>'status' = 'valid' and v->>'track' = 'prin' and v::text not like '%هيفاء%' and not (v ? 'pre') and not (v ? 'name'), v::text);
  v := public.sl_verify_certificate(pg_temp.ctx('A_ref'), 'هيفاء  تجريبية');
  perform pg_temp.chk('V.2 مطابقة الاسم يعيد نعم/لا فقط', (v->>'name_matches')::boolean is true, v::text);
  v := public.sl_verify_certificate('SL-2026-ZZZZ-ZZZZ');
  perform pg_temp.chk('V.3 رقم غير موجود', (v->>'found')::boolean is false);
end $$;

reset role;

-- =====================================================================
-- 5. مستخدم مسجل غير إداري
-- =====================================================================
set local role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","sub":"00000000-0000-4000-8000-00000000b002"}', true);
select pg_temp.chk('5.1 مستخدمة مسجلة غير إدارية: صفر مشاركات رغم وجودها',   (select count(*) from public.participations) = 0);
select pg_temp.chk('5.2 مستخدمة مسجلة غير إدارية: صفر شهادات',              (select count(*) from public.certificates) = 0);
select pg_temp.chk('5.3 مستخدمة مسجلة غير إدارية: سجل المديرة فارغ',         (select count(*) from public.sl_admin_participations) = 0);
select pg_temp.chk('5.4 مستخدمة مسجلة غير إدارية: ملخص الأثر بلا أرقام',     (select coalesce(sum(participations), 0) from public.sl_admin_impact_summary) = 0);
select pg_temp.chk('5.5 مستخدمة مسجلة غير إدارية: المقارنة حسب التطبيق فارغة', (select count(*) from public.sl_admin_impact_by_app) = 0);
select pg_temp.expect_error('5.6 مستخدمة مسجلة غير إدارية لا تلغي شهادة',  $q$select public.sl_admin_revoke_certificate(pg_temp.ctx('A_ref'), 'سبب تجريبي')$q$, 'SL:forbidden');
select pg_temp.expect_error('5.7 مستخدمة مسجلة غير إدارية لا تصحح اسمًا', $q$select public.sl_admin_correct_name(gen_random_uuid(), 'اسم تجريبي', 'سبب')$q$, 'SL:forbidden');
select pg_temp.expect_error('5.8 مستخدمة مسجلة لا تعدّل المشاركات',        $q$update public.participations set display_name = 'اسم آخر'$q$, '42501');
select pg_temp.expect_error('5.9 مستخدمة مسجلة لا تحذف المشاركات',         'delete from public.participations', '42501');
select pg_temp.expect_error('5.10 مستخدمة مسجلة لا تصل إلى مفتاح الإجابات', $q$select sl_private.answer_key('1.0-phase1','prin','pre')$q$, '42501');
select pg_temp.expect_error('5.11 مستخدمة مسجلة لا تصل إلى التصحيح',       $q$select sl_private.score('1.0-phase1','prin','pre','{1,2,0,2,0,1}')$q$, '42501');
reset role;

-- الدور في user_metadata (يعدّله المستخدم بنفسه) لا يمنح صلاحية
set local role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","sub":"00000000-0000-4000-8000-00000000c003","user_metadata":{"sl_role":"principal"},"app_metadata":{"sl_role":"principal"}}', true);
select pg_temp.chk('5.12 الدور في user_metadata أو في JWT مزور لا يمنح الوصول (يُقرأ من auth.users)', (select count(*) from public.participations) = 0);
reset role;

-- =====================================================================
-- 13. الوصول الإداري المصرح به
-- =====================================================================
set local role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","sub":"00000000-0000-4000-8000-00000000a001"}', true);
select pg_temp.chk('13.1 المديرة ترى كل المشاركات (6)', (select count(*) from public.participations) = 6);
select pg_temp.chk('13.2 المديرة ترى الشهادات (3)',      (select count(*) from public.certificates) = 3);
select pg_temp.chk('13.3 سجل المشاركات: الاسم والنتائج والحالة والرقم المرجعي',
  (select pre_percent = 33 and post_percent = 83 and diff_points = 50 and result_kind = 'up' and certificate_status = 'valid' and certificate_ref = pg_temp.ctx('A_ref')
     from public.sl_admin_participations where display_name = 'هيفاء تجريبية'));
select pg_temp.chk('13.4 ملخص المجموع: 6 مشاركات، 5 مكتملة، 3 شهادات سارية',
  (select participations = 6 and completed = 5 and valid_certificates = 3 and completion_rate = 83.3 from public.sl_admin_impact_summary where track is null),
  (select row_to_json(s)::text from public.sl_admin_impact_summary s where track is null));
-- المكتملات: A 2→5، B 4→2، C 3→3، D 6→6، F 6→6 ⇒ قبلي 21/30=70.0%، بعدي 22/30=73.3%، فرق +3.3
select pg_temp.chk('13.5 متوسطات الأثر من المكتملات فقط، وحالات التحسن والثبات والانخفاض',
  (select avg_pre_percent = 70.0 and avg_post_percent = 73.3 and mean_diff_points = 3.3
          and improved = 1 and unchanged = 3 and unchanged_full = 2 and declined = 1
     from public.sl_admin_impact_summary where track is null),
  (select row_to_json(s)::text from public.sl_admin_impact_summary s where track is null));
select pg_temp.chk('13.6 قياس الأثر لكل مسار (teach: مشاركتان، واحدة مكتملة)',
  (select participations = 2 and completed = 1 and avg_pre_percent = 66.7 and avg_post_percent = 33.3 from public.sl_admin_impact_summary where track = 'teach'));
select pg_temp.chk('13.7 المقارنة حسب التطبيق (prin: Copilot قبل 2 وبعد 2)',
  (select avg_pre_of_2 = 2 and avg_post_of_2 = 2 from public.sl_admin_impact_by_app where track = 'prin' and app = 'copilot'));
select pg_temp.expect_error('13.8 حتى المديرة لا تعدّل المشاركات مباشرة', $q$update public.participations set pre_correct = 6$q$, '42501');
select pg_temp.expect_error('13.9 حتى المديرة لا تحذف المشاركات',          'delete from public.participations', '42501');

do $$
declare r jsonb; pid uuid; n int;
begin
  select id into pid from public.participations where display_name = 'هيفاء تجريبية';
  r := public.sl_admin_correct_name(pid, 'هيفاء خالد تجريبية', 'تصحيح إملائي');
  perform pg_temp.chk('13.10 المديرة تصحح الاسم: يُلغى القديم وتصدر شهادة جديدة برقم جديد',
    (r->>'reissued')::boolean and r->>'ref_no' <> pg_temp.ctx('A_ref'), r::text);
  select count(*) into n from public.certificates where participation_id = pid;
  perform pg_temp.chk('13.11 السجل القديم محفوظ ملغى، وشهادة سارية واحدة فقط',
    n = 2 and (select count(*) from public.certificates where participation_id = pid and status = 'valid') = 1
          and (select status from public.certificates where ref_no = pg_temp.ctx('A_ref')) = 'revoked');
  perform pg_temp.put('A_ref2', r->>'ref_no');
  r := public.sl_admin_revoke_certificate(r->>'ref_no', 'إلغاء تجريبي');
  perform pg_temp.chk('13.12 المديرة تلغي شهادة', r->>'status' = 'revoked');
end $$;
reset role;

-- =====================================================================
-- 7 و10 و11 و12. قيود قاعدة البيانات نفسها (حتى للمالك الذي يتجاوز الدوال)
-- =====================================================================
select pg_temp.expect_error('7.1 نتيجة 7 من 6 مرفوضة بالقيد',
  $q$insert into public.participations (display_name, track, token_hash, status, pre_answers, pre_correct, pre_submitted_at)
     values ('اسم تجريبي', 'prin', sha256('t6'), 'pre_submitted', '{1,2,0,2,0,1}', 7, now())$q$, '23514');
select pg_temp.expect_error('7.2 درجة لا تطابق تصحيح الإجابات مرفوضة',
  $q$insert into public.participations (display_name, track, token_hash, status, pre_answers, pre_correct, pre_submitted_at)
     values ('اسم تجريبي', 'prin', sha256('t7'), 'pre_submitted', '{1,2,0,2,0,1}', 2, now())$q$, '23514');
select pg_temp.expect_error('7.3 نتيجة سالبة مرفوضة',
  $q$insert into public.participations (display_name, track, token_hash, status, pre_answers, pre_correct, pre_submitted_at)
     values ('اسم تجريبي', 'prin', sha256('t8'), 'pre_submitted', '{0,0,0,0,0,0}', -1, now())$q$, '23514');
select pg_temp.expect_error('6.8 مسار غير صالح مرفوض بالقيد',
  $q$insert into public.participations (display_name, track, token_hash) values ('اسم تجريبي', 'xx', sha256('t9'))$q$, '23514');
select pg_temp.expect_error('8.9 إجابات بقيمة 5 مرفوضة بالقيد',
  $q$insert into public.participations (display_name, track, token_hash, status, pre_answers, pre_correct, pre_submitted_at)
     values ('اسم تجريبي', 'prin', sha256('t10'), 'pre_submitted', '{5,0,0,0,0,0}', 0, now())$q$, '23514');
select pg_temp.expect_error('9.12 الرجوع بالحالة (acknowledged ← started) مرفوض',
  $q$update public.participations set status = 'started' where display_name = 'سارة تجريبية'$q$, 'SL:invalid_transition');
select pg_temp.expect_error('9.12ب الإتمام دون قياس بعدي مرفوض',
  $q$update public.participations set status = 'completed' where display_name = 'سارة تجريبية'$q$, '23514');
select pg_temp.expect_error('9.12ج القفز بمرحلتين (pre_submitted ← completed) مرفوض',
  $q$insert into public.participations (display_name, track, token_hash) values ('اسم تجريبي', 'prin', sha256('t13'));
     update public.participations set status = 'pre_submitted', pre_answers = '{1,2,0,2,0,1}', pre_correct = 6, pre_submitted_at = now()
      where token_hash = sha256('t13');
     update public.participations set status = 'completed', ack_at = now(), post_answers = '{2,0,1,0,1,2}', post_correct = 6,
            post_submitted_at = now(), completed_at = now() where token_hash = sha256('t13')$q$, 'SL:invalid_transition');
select pg_temp.expect_error('9.13 مشاركة مكتملة دون إقرار مرفوضة بالقيد',
  $q$insert into public.participations (display_name, track, token_hash, status, pre_answers, pre_correct, pre_submitted_at,
       post_answers, post_correct, post_submitted_at, completed_at)
     values ('اسم تجريبي', 'prin', sha256('t11'), 'completed', '{1,2,0,2,0,1}', 6, now(), '{2,0,1,0,1,2}', 6, now(), now())$q$, '23514');
select pg_temp.expect_error('9.14 تاريخ اعتماد قبل تاريخ البدء مرفوض',
  $q$insert into public.participations (display_name, track, token_hash, status, started_at, pre_answers, pre_correct, pre_submitted_at)
     values ('اسم تجريبي', 'prin', sha256('t12'), 'pre_submitted', now(), '{1,2,0,2,0,1}', 6, now() - interval '1 day')$q$, '23514');
select pg_temp.expect_error('9.15 تعديل قياس معتمد مرفوض بالمشغل',
  $q$update public.participations set pre_answers = '{1,2,0,2,0,1}', pre_correct = 6 where display_name = 'نورة تجريبية'$q$, 'SL:pre_locked');
select pg_temp.expect_error('9.16 تغيير المسار بعد القبلي مرفوض بالمشغل',
  $q$update public.participations set track = 'stud' where display_name = 'نورة تجريبية'$q$, 'SL:track_locked');
select pg_temp.expect_error('10.3 إدخال شهادة لمشاركة غير مكتملة مرفوض',
  $q$insert into public.certificates (participation_id, name_on_cert, ref_no)
     select id, display_name, 'SL-2026-TEST-0001' from public.participations where display_name = 'سارة تجريبية'$q$, 'SL:not_completed');
select pg_temp.expect_error('11.4 شهادة سارية ثانية للمشاركة نفسها مرفوضة',
  $q$insert into public.certificates (participation_id, name_on_cert, ref_no)
     select id, display_name, 'SL-2026-TEST-0002' from public.participations where display_name = 'نورة تجريبية'$q$, '23505');
select pg_temp.expect_error('12.1 تكرار الرقم المرجعي مرفوض',
  $q$insert into public.certificates (participation_id, name_on_cert, ref_no)
     select id, display_name, (select ref_no from public.certificates c join public.participations q on q.id = c.participation_id where q.display_name = 'نورة تجريبية')
       from public.participations where display_name = 'ريم تجريبية'$q$, '23505');
select pg_temp.expect_error('12.2 رقم مرجعي بصيغة غير صحيحة مرفوض',
  $q$insert into public.certificates (participation_id, name_on_cert, ref_no)
     select id, display_name, 'SL-1' from public.participations where display_name = 'ريم تجريبية'$q$, '23514');
select pg_temp.expect_error('12.3 سجل الشهادة لا يُعدل (تغيير الاسم)',
  $q$update public.certificates set name_on_cert = 'اسم مختلف' where status = 'valid'$q$, 'SL:certificate_immutable');
select pg_temp.expect_error('12.4 الشهادة الملغاة لا تعود سارية',
  $q$update public.certificates set status = 'valid', revoked_at = null, revoke_reason = null where ref_no = pg_temp.ctx('A_ref')$q$, 'SL:certificate_immutable');
select pg_temp.expect_error('12.5 لا حذف لمشاركة لها سجل شهادة (حفظ التاريخ)',
  $q$delete from public.participations where display_name = 'نورة تجريبية'$q$, '23503');

-- =====================================================================
-- service_role: يتجاوز RLS، لكنه لا يملك كتابة مباشرة؛ الكتابة عبر الدوال
-- =====================================================================
set local role service_role;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
select pg_temp.chk('S.1 service_role يقرأ للتصدير (يتجاوز RLS)', (select count(*) from public.participations) = 6);
select pg_temp.expect_error('S.2 service_role لا يُدخل مباشرة',
  $q$insert into public.participations (display_name, track, token_hash) values ('اسم تجريبي', 'prin', sha256('s1'))$q$, '42501');
select pg_temp.expect_error('S.3 service_role لا يعدّل مباشرة', $q$update public.participations set post_correct = 6$q$, '42501');
select pg_temp.expect_error('S.4 service_role لا يحذف',          'delete from public.certificates', '42501');
select pg_temp.expect_error('S.5 service_role لا يصل إلى مفتاح الإجابات', $q$select sl_private.answer_key('1.0-phase1','prin','pre')$q$, '42501');
select pg_temp.expect_error('S.6 service_role ليس مديرة: لا يلغي شهادة', $q$select public.sl_admin_revoke_certificate('SL-2026-AAAA-AAAA', 'سبب')$q$, '42501');
reset role;

-- =====================================================================
-- فحوص البنية والصلاحيات من الفهارس
-- =====================================================================
select pg_temp.chk('P.1 RLS مفعّل على الجدولين',
  (select bool_and(relrowsecurity) from pg_class where oid in ('public.participations'::regclass, 'public.certificates'::regclass)));
select pg_temp.chk('P.2 لا سياسة لـ anon أو public على الجدولين',
  not exists (select 1 from pg_policies where schemaname = 'public' and tablename in ('participations', 'certificates')
                and (roles && '{anon,public}'::name[])));
select pg_temp.chk('P.3 لا سياسات كتابة (INSERT/UPDATE/DELETE/ALL)',
  not exists (select 1 from pg_policies where schemaname = 'public' and tablename in ('participations', 'certificates') and cmd <> 'SELECT'));
select pg_temp.chk('P.4 anon لا يملك أي صلاحية على الجداول والعروض',
  not exists (select 1 from information_schema.role_table_grants where grantee in ('anon', 'PUBLIC')
               and table_schema = 'public' and table_name in ('participations', 'certificates', 'sl_admin_participations', 'sl_admin_impact_summary', 'sl_admin_impact_by_app')));
-- P.5 النطاق: دوال المبادرة فقط = كل دوال sl_private، ودوال public التي تبدأ بـ sl_.
-- دوال يضيفها Supabase نفسه في public (مثل rls_auto_enable بإعداد search_path=pg_catalog)
-- ليست من المبادرة ولا تدخل في الفحص. الشرط لدوال المبادرة لم يُخفَّف: search_path فارغ تمامًا.
-- ويُشترط وجود دوال SECURITY DEFINER للمبادرة فعلًا (12 دالة في 001، و13 بعد الترحيل 003
-- الذي يضيف sl_admin_dashboard)، حتى لا ينجح الفحص على نطاق فارغ.
select pg_temp.chk('P.5 كل دوال SECURITY DEFINER للمبادرة (sl_private و public.sl_*) بمسار بحث ثابت فارغ',
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where p.prosecdef and (n.nspname = 'sl_private' or (n.nspname = 'public' and p.proname like 'sl\_%')))
      = 12 + (to_regproc('public.sl_admin_dashboard') is not null)::int + 3 * (to_regproc('public.sl_certificate_reserve') is not null)::int
  and not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
               where p.prosecdef
                 and (n.nspname = 'sl_private' or (n.nspname = 'public' and p.proname like 'sl\_%'))
                 and not ('search_path=""' = any(coalesce(p.proconfig, '{}')))),
  (select string_agg(n.nspname || '.' || p.proname || ' ' || coalesce(array_to_string(p.proconfig, ','), '-'), '; ')
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where p.prosecdef and (n.nspname = 'sl_private' or (n.nspname = 'public' and p.proname like 'sl\_%'))
      and not ('search_path=""' = any(coalesce(p.proconfig, '{}')))));
select pg_temp.chk('P.6 anon لا ينفذ أي دالة في sl_private',
  not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
               where n.nspname = 'sl_private' and has_function_privilege('anon', p.oid, 'execute')));
select pg_temp.chk('P.7 anon ينفذ دوال الرحلة والتحقق فقط',
  (select array_agg(p.proname::text order by p.proname) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname like 'sl\_%' and has_function_privilege('anon', p.oid, 'execute'))
  = case when to_regproc('public.sl_certificate_reserve') is null
         then '{sl_acknowledge,sl_get,sl_issue_certificate,sl_start,sl_submit_post,sl_submit_pre,sl_update_setup,sl_verify_certificate}'::text[]
         else '{sl_acknowledge,sl_get,sl_start,sl_submit_post,sl_submit_pre,sl_update_setup,sl_verify_certificate}'::text[] end);   -- بعد 005 لا إصدار مباشر من المتصفح
select pg_temp.chk('P.8 الرمز السري لا يُخزَّن: لا عمود نصي للرمز، والبصمة 32 بايتًا',
  not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'participations' and column_name ~ '^token$')
  and (select bool_and(octet_length(token_hash) = 32) from public.participations));
select pg_temp.chk('P.9 لا أعمدة لبيانات شخصية زائدة (بريد، جوال، هوية، IP، جهاز)',
  not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name in ('participations', 'certificates')
               and column_name ~* '(mail|phone|mobile|national|ip_?addr|device|user_agent|birth)'));
select pg_temp.chk('P.10 الجدولان ليسا في نشر Realtime',
  not exists (select 1 from pg_publication_tables where schemaname = 'public' and tablename in ('participations', 'certificates')));

-- =====================================================================
-- حد الإغراق: 60 رحلة جديدة في الدقيقة (آخر الاختبارات لأنه يملأ الحد)
-- =====================================================================
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
do $$
declare i int := 0;
begin
  loop
    i := i + 1;
    perform public.sl_start('stud', 'طالبة تجريبية');
    exit when i > 70;
  end loop;
  perform pg_temp.chk('R.1 حد الإغراق يعمل', false, 'لم يتوقف الإنشاء');
exception when others then
  perform pg_temp.chk('R.1 حد الإغراق يوقف الإنشاء بعد 60 رحلة في الدقيقة', sqlerrm = 'SL:busy', sqlerrm || ' بعد ' || i);
end $$;
reset role;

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
    raise exception 'SL-TESTS FAILED: % of % — %', failed, total, names;
  end if;
  raise exception 'SL-TESTS PASSED %/% — تراجع مقصود عن كل بيانات الاختبار، ولم يُحفظ شيء.', total, total;
end $$;

rollback;
