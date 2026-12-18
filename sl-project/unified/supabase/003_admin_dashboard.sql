-- =====================================================================
-- مبادرة «القيادة الذكية» · قاعدة البيانات · 003 لوحة المديرة
-- ---------------------------------------------------------------------
-- ملف ترحيل صغير فوق 001 (لا يعيد إنشاء شيء، ولا يحذف جداول أو بيانات):
--   1) دالة قراءة واحدة للوحة: public.sl_admin_dashboard(...)
--      تعيد صفحات من سجل المشاركات بكل ما تحتاجه اللوحة: الحالة والتواريخ
--      ونتائج القياسين، ونتائج كل تطبيق لكل مشاركة (تُحسب عند الطلب من
--      الإجابات المخزنة ومفتاح الإجابات الخاص، دون نسخ أو أعمدة جديدة)،
--      وحالة الشهادة ورقمها وتاريخ إصدارها أو إلغائها.
--      • SECURITY DEFINER لأن نتائج التطبيقات تحتاج مفتاح الإجابات الخاص،
--        وأول ما تفعله التحقق من sl_private.is_admin() (حساب Auth يحمل
--        app_metadata.sl_role = principal، يُقرأ من auth.users لحظيًا).
--      • لا تعيد بصمة الرمز ولا الإجابات الخام ولا أي بيانات تقنية.
--      • صفحات بترتيب ثابت (تاريخ البدء ثم المعرّف) ومؤشر استكمال، فتجلب
--        الواجهة كل الصفحات قبل الحساب، ولا تُحسب إحصائية من صفحة واحدة.
--      • لا تخزن أي إحصائية؛ كل شيء يُحسب عند الطلب.
--   2) تشديد: حساب المديرة يقرأ جدول المشاركات دون عمود بصمة الرمز
--      (token_hash) ودون الإجابات الخام؛ لا تحتاجها اللوحة. service_role كما هو.
--   3) فهرس للصفحات (تاريخ البدء + المعرّف).
--   4) سد ثغرة في الإصدار: الشهادة التي ألغتها المديرة لا تستطيع المستفيدة
--      إعادة إصدارها لنفسها برمزها. sl_issue_certificate تبقى كما هي
--      (بعد الإتمام فقط، ومرة واحدة، وتعيد الشهادة نفسها عند التكرار)،
--      وتضاف قاعدة واحدة: لا إصدار ذاتي إذا كان للمشاركة سجل ملغى ولا سجل
--      ساري. إعادة الإصدار بعد الإلغاء تبقى للمديرة (تصحيح الاسم).
-- لا تغيير على بقية دوال الرحلة أو التحقق، ولا على RLS.
-- يُنفَّذ مرة واحدة بالدور postgres بعد 001 (SQL Editor)، داخل معاملة.
-- اختباراته: 004_admin_security_tests.sql (تنتهي بالتراجع).
-- التراجع عند الحاجة: 003_admin_dashboard_ROLLBACK.sql
-- =====================================================================

begin;

do $$
begin
  if to_regclass('public.participations') is null or to_regnamespace('sl_private') is null then
    raise exception 'SL: نفّذي 001_initial_schema.sql أولًا.';
  end if;
  if to_regprocedure('public.sl_admin_dashboard(integer, timestamp with time zone, uuid)') is not null then
    raise exception using
      message = 'SL: الترحيل 003 مُنفَّذ بالفعل، ولم يُنفَّذ شيء.',
      hint = 'لا حاجة لإعادة التنفيذ.';
  end if;
end $$;

-- ---------------------------------------------------------------------
-- 1) فهرس الصفحات: ترتيب ثابت بالأحدث أولًا
-- ---------------------------------------------------------------------
create index participations_started_id_idx on public.participations (started_at desc, id desc);

-- ---------------------------------------------------------------------
-- 2) دالة اللوحة
-- ---------------------------------------------------------------------
create function public.sl_admin_dashboard(
  p_limit integer default 500,
  p_before_started timestamptz default null,
  p_before_id uuid default null)
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_lim  integer := least(greatest(coalesce(p_limit, 500), 1), 1000);
  v_rows jsonb;
  v_n    integer;
  v_s    timestamptz;
  v_i    uuid;
begin
  if not sl_private.is_admin() then
    raise exception using errcode = '42501', message = 'SL:forbidden';
  end if;
  if (p_before_started is null) <> (p_before_id is null) then
    raise exception using errcode = 'P0001', message = 'SL:invalid_cursor';
  end if;

  with page as (
    select p.*
      from public.participations p
     where p_before_started is null
        or (p.started_at, p.id) < (p_before_started, p_before_id)
     order by p.started_at desc, p.id desc
     limit v_lim + 1
  ), cut as (
    select * from page order by started_at desc, id desc limit v_lim
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'id',                 c.id,
           'display_name',       c.display_name,
           'track',              c.track,
           'status',             c.status,
           'started_at',         c.started_at,
           'pre_submitted_at',   c.pre_submitted_at,
           'ack_at',             c.ack_at,
           'completed_at',       c.completed_at,
           'pre_correct',        c.pre_correct,
           'pre_percent',        sl_private.pct(c.pre_correct),
           'post_correct',       c.post_correct,
           'post_percent',       sl_private.pct(c.post_correct),
           'diff_points',        sl_private.diff_points(c.pre_correct, c.post_correct),
           'result_kind',        sl_private.result_kind(c.pre_correct, c.post_correct),
           'pre_by_app',         case when c.pre_answers  is null then null
                                      else to_jsonb(sl_private.by_app(c.qbank_version, c.track, 'pre',  c.pre_answers)) end,
           'post_by_app',        case when c.post_answers is null then null
                                      else to_jsonb(sl_private.by_app(c.qbank_version, c.track, 'post', c.post_answers)) end,
           'certificate_status', case when v.id is not null then 'valid'
                                      when r.id is not null then 'revoked'
                                      else 'none' end,
           'certificate_ref',       v.ref_no,
           'certificate_issued_at', v.issued_at,
           'certificate_revoked_at', case when v.id is null then r.revoked_at end
         ) order by c.started_at desc, c.id desc), '[]'::jsonb),
         (select count(*) from page)
    into v_rows, v_n
    from cut c
    left join public.certificates v on v.participation_id = c.id and v.status = 'valid'
    left join lateral (select x.id, x.revoked_at from public.certificates x
                        where x.participation_id = c.id and x.status = 'revoked'
                        order by x.revoked_at desc limit 1) r on true;

  if v_n > v_lim then
    select (e->>'started_at')::timestamptz, (e->>'id')::uuid
      into v_s, v_i from jsonb_array_elements(v_rows) with ordinality as t(e, k) order by k desc limit 1;
  end if;

  return jsonb_build_object(
    'rows',  v_rows,
    'next',  case when v_n > v_lim then jsonb_build_object('started_at', v_s, 'id', v_i) end,
    'as_of', now());
end $$;

comment on function public.sl_admin_dashboard(integer, timestamptz, uuid) is
  'لوحة المديرة: صفحة من سجل المشاركات (الأحدث أولًا) بالنتائج ونتائج التطبيقات وحالة الشهادة. للمديرة فقط (is_admin). لا رموز ولا إجابات خام.';

revoke all on function public.sl_admin_dashboard(integer, timestamptz, uuid) from public, anon, authenticated, service_role;
grant execute on function public.sl_admin_dashboard(integer, timestamptz, uuid) to authenticated;

-- ---------------------------------------------------------------------
-- 3) تشديد: لا يقرأ حساب مسجل بصمة الرمز ولا الإجابات الخام (RLS يحصر الصفوف بالمديرة أصلًا)
-- ---------------------------------------------------------------------
revoke select on table public.participations from authenticated;
grant select (id, display_name, track, qbank_version, status,
              pre_correct, post_correct,
              started_at, pre_submitted_at, ack_at, post_submitted_at, completed_at)
  on table public.participations to authenticated;

-- ---------------------------------------------------------------------
-- 4) الإصدار الذاتي: لا يتجاوز إلغاء المديرة
-- ---------------------------------------------------------------------
create or replace function public.sl_issue_certificate(p_token text)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  r public.participations := sl_private.lock_by_token(p_token);
begin
  if r.status <> 'completed' then
    raise exception using errcode = 'P0001', message = 'SL:not_completed', hint = 'لا تصدر الشهادة قبل إتمام الرحلة.';
  end if;
  if not exists (select 1 from public.certificates c where c.participation_id = r.id and c.status = 'valid')
     and exists (select 1 from public.certificates c where c.participation_id = r.id and c.status = 'revoked') then
    raise exception using errcode = 'P0001', message = 'SL:certificate_revoked', hint = 'أُلغيت الشهادة؛ إعادة الإصدار عبر مديرة المدرسة.';
  end if;
  perform sl_private.issue_locked(r.id);
  return sl_private.state_json(r);
end $$;

commit;

-- =====================================================================
-- بعد التنفيذ: شغّلي 004_admin_security_tests.sql (ينتهي بالتراجع ولا يترك بيانات)،
-- وتوقعي في آخر سطر: SL-ADMIN-TESTS PASSED n/n
-- =====================================================================
