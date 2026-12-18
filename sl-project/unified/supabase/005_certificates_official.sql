-- =====================================================================
-- مبادرة «القيادة الذكية» · قاعدة البيانات · 005 الإصدار الرسمي للشهادات
-- ---------------------------------------------------------------------
-- يُنفَّذ مرة واحدة بالدور postgres بعد 001 و003، داخل معاملة. لا يحذف بيانات.
-- الهدف: ربط تسجيل الإصدار النهائي بنجاح توليد الشهادة الموقعة في الخادم.
--
-- 1) حالة «قيد الإصدار» (pending) للشهادة:
--      الحجز  ← sl_certificate_reserve(token): يتحقق من الإتمام وعدم الإلغاء،
--               ويحجز رقمًا مرجعيًا وتاريخ إصدار بساعة الخادم، ويقفل الاسم.
--      التوليد ← دالة الخادم certificate-pdf تولّد PDF الموقّع.
--      الاعتماد ← sl_certificate_finalize(token, ref): بعد نجاح التوليد فقط،
--               فتصبح الشهادة «سارية» (valid). الفشل يُبقيها «قيد الإصدار»،
--               وإعادة المحاولة تعيد الرقم نفسه دون سجل جديد.
--    الدالتان للدور service_role فقط (دالة الخادم)، فلا يستطيع المتصفح أو أي
--    استدعاء API مباشر تسجيل شهادة سارية دون المرور بالتوليد.
-- 2) سحب sl_issue_certificate من المتصفح (anon/authenticated): كانت تسجل
--    الشهادة سارية مباشرة دون توليد. تبقى للمعاملات الإدارية الداخلية فقط.
-- 3) شهادة نشطة واحدة (قيد الإصدار أو سارية) لكل مشاركة: فهرس فريد جزئي.
-- 4) قفل الاسم منذ الحجز، وتصحيح الاسم الإداري يلغي النشطة ويحجز جديدة.
-- 5) التحقق العام: لا يكشف «قيد الإصدار»، وحد للاستعلامات المتكررة لكل
--    عنوان (بصمة غير قابلة للعكس، لا العنوان نفسه) وحد إجمالي.
-- 6) قائمة الشهادات للمديرة (السارية والملغاة وقيد الإصدار) لكشف الشهادات.
-- 7) تحديث عرض المديرة ودالة اللوحة لتمييز «قيد الإصدار».
-- اختباراته: 006_certificates_security_tests.sql · التراجع: 005_certificates_official_ROLLBACK.sql
-- =====================================================================

begin;

do $$
begin
  if to_regprocedure('public.sl_admin_dashboard(integer, timestamp with time zone, uuid)') is null then
    raise exception 'SL: نفّذي 003_admin_dashboard.sql أولًا.';
  end if;
  if to_regprocedure('public.sl_certificate_reserve(text)') is not null then
    raise exception using message = 'SL: الترحيل 005 مُنفَّذ بالفعل، ولم يُنفَّذ شيء.';
  end if;
end $$;

-- ---------------------------------------------------------------------
-- 1) الحالة الجديدة والقيود
-- ---------------------------------------------------------------------
alter table public.certificates drop constraint certificates_status_ck;
alter table public.certificates add constraint certificates_status_ck check (status in ('pending', 'valid', 'revoked'));
alter table public.certificates drop constraint certificates_revoke_ck;
alter table public.certificates add constraint certificates_revoke_ck check (
     (status in ('pending', 'valid') and revoked_at is null and revoke_reason is null)
  or (status = 'revoked' and revoked_at is not null and revoke_reason is not null and revoked_at >= issued_at));

alter table public.certificates alter column status set default 'pending';
drop index public.certificates_one_valid_uq;
create unique index certificates_one_active_uq on public.certificates (participation_id) where status in ('pending', 'valid');

comment on column public.certificates.status is 'pending: محجوزة قيد التوليد · valid: سارية بعد نجاح توليد الشهادة الموقعة · revoked: ملغاة';

-- المشغل: الإدراج قيد الإصدار فقط، والانتقالات المسموحة: pending ← valid، pending/valid ← revoked
create or replace function sl_private.certificates_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  st text;
begin
  if tg_op = 'INSERT' then
    select p.status into st from public.participations p where p.id = new.participation_id for share;
    if st is distinct from 'completed' then
      raise exception using errcode = 'P0001', message = 'SL:not_completed', hint = 'لا تصدر شهادة قبل إتمام المشاركة.';
    end if;
    if new.status <> 'pending' then
      raise exception using errcode = 'P0001', message = 'SL:invalid_certificate_status';
    end if;
    new.issued_at := now();
    return new;
  end if;
  if new.id = old.id and new.participation_id = old.participation_id and new.name_on_cert = old.name_on_cert
     and new.ref_no = old.ref_no and new.issued_at = old.issued_at and new.template_version = old.template_version then
    if old.status = 'pending' and new.status = 'valid' and new.revoked_at is null then
      return new;
    end if;
    if old.status in ('pending', 'valid') and new.status = 'revoked' then
      new.revoked_at := now();
      return new;
    end if;
  end if;
  raise exception using errcode = 'P0001', message = 'SL:certificate_immutable', hint = 'سجل الشهادة ثابت؛ المسموح فقط اعتماد المحجوزة أو الإلغاء.';
end $$;

-- الحجز الداخلي (المشاركة مقفلة): يعيد النشطة إن وُجدت، وإلا يحجز رقمًا جديدًا
create or replace function sl_private.issue_locked(p_participation uuid)
returns public.certificates
language plpgsql
set search_path = ''
as $$
declare
  c public.certificates;
  v_name text;
  v_constraint text;
begin
  select * into c from public.certificates x where x.participation_id = p_participation and x.status in ('pending', 'valid');
  if found then return c; end if;
  select p.display_name into v_name from public.participations p where p.id = p_participation;
  for attempt in 1..5 loop
    begin
      insert into public.certificates (participation_id, name_on_cert, ref_no, status)
      values (p_participation, v_name, sl_private.new_ref_no(), 'pending')
      returning * into c;
      return c;
    exception when unique_violation then
      get stacked diagnostics v_constraint = constraint_name;
      if v_constraint = 'certificates_ref_uq' then
        continue;
      end if;
      select * into c from public.certificates x where x.participation_id = p_participation and x.status in ('pending', 'valid');
      if found then return c; end if;
      raise;
    end;
  end loop;
  raise exception using errcode = 'P0001', message = 'SL:ref_generation_failed';
end $$;

-- ---------------------------------------------------------------------
-- 2) الحجز والاعتماد (لدالة الخادم فقط)
-- ---------------------------------------------------------------------
create function public.sl_certificate_reserve(p_token text)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  r public.participations := sl_private.lock_by_token(p_token);
  c public.certificates;
begin
  if r.status <> 'completed' then
    raise exception using errcode = 'P0001', message = 'SL:not_completed', hint = 'لا تصدر الشهادة قبل إتمام الرحلة.';
  end if;
  if not exists (select 1 from public.certificates x where x.participation_id = r.id and x.status in ('pending', 'valid'))
     and exists (select 1 from public.certificates x where x.participation_id = r.id and x.status = 'revoked') then
    raise exception using errcode = 'P0001', message = 'SL:certificate_revoked', hint = 'أُلغيت الشهادة؛ إعادة الإصدار عبر مديرة المدرسة.';
  end if;
  c := sl_private.issue_locked(r.id);
  return jsonb_build_object('ref_no', c.ref_no, 'name', c.name_on_cert, 'track', r.track, 'status', c.status,
                            'issued_at', c.issued_at, 'completed_at', r.completed_at, 'template_version', c.template_version);
end $$;

create function public.sl_certificate_finalize(p_token text, p_ref text)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  r public.participations := sl_private.lock_by_token(p_token);
  c public.certificates;
begin
  select * into c from public.certificates x
   where x.participation_id = r.id and x.ref_no = upper(btrim(coalesce(p_ref, ''))) and x.status in ('pending', 'valid');
  if not found then
    raise exception using errcode = 'P0001', message = 'SL:certificate_not_reserved';
  end if;
  if c.status = 'pending' then
    update public.certificates set status = 'valid' where id = c.id returning * into c;
  end if;
  return jsonb_build_object('ref_no', c.ref_no, 'status', c.status, 'issued_at', c.issued_at);
end $$;

comment on function public.sl_certificate_reserve(text) is 'حجز الشهادة (قيد الإصدار) بعد التحقق من الإتمام وعدم الإلغاء. لدالة الخادم certificate-pdf فقط.';
comment on function public.sl_certificate_finalize(text, text) is 'اعتماد الشهادة المحجوزة بعد نجاح توليد PDF الموقّع. لدالة الخادم فقط.';

-- الإصدار المباشر القديم: لم يعد متاحًا للمتصفح
create or replace function public.sl_issue_certificate(p_token text)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
begin
  raise exception using errcode = 'P0001', message = 'SL:use_certificate_service',
    hint = 'الإصدار الرسمي عبر دالة الخادم certificate-pdf فقط.';
end $$;

-- ---------------------------------------------------------------------
-- 3) الحالة للمتصفح، وقفل الاسم، والتصحيح الإداري
-- ---------------------------------------------------------------------
create or replace function sl_private.state_json(p public.participations)
returns jsonb
language sql stable
set search_path = ''
as $$
  select jsonb_build_object(
    'track', p.track,
    'name', p.display_name,
    'status', p.status,
    'qbank_version', p.qbank_version,
    'started_at', p.started_at,
    'pre_submitted_at', p.pre_submitted_at,
    'ack_at', p.ack_at,
    'post_submitted_at', p.post_submitted_at,
    'completed_at', p.completed_at,
    'pre', case when p.pre_correct is null then null else jsonb_build_object(
        'answers', to_jsonb(p.pre_answers), 'correct', p.pre_correct, 'percent', sl_private.pct(p.pre_correct),
        'by_app', to_jsonb(sl_private.by_app(p.qbank_version, p.track, 'pre', p.pre_answers))) end,
    'post', case when p.post_correct is null then null else jsonb_build_object(
        'answers', to_jsonb(p.post_answers), 'correct', p.post_correct, 'percent', sl_private.pct(p.post_correct),
        'by_app', to_jsonb(sl_private.by_app(p.qbank_version, p.track, 'post', p.post_answers))) end,
    'result', case when p.status <> 'completed' then null else jsonb_build_object(
        'diff_points', sl_private.diff_points(p.pre_correct, p.post_correct),
        'kind', sl_private.result_kind(p.pre_correct, p.post_correct)) end,
    'apps', to_jsonb(sl_private.track_apps(p.track)),
    'certificate', (select jsonb_build_object('ref_no', c.ref_no, 'name', c.name_on_cert, 'issued_at', c.issued_at,
                                              'template_version', c.template_version)
                      from public.certificates c
                     where c.participation_id = p.id and c.status = 'valid'),
    'certificate_state', coalesce(
        (select c.status from public.certificates c where c.participation_id = p.id and c.status in ('pending', 'valid')),
        (select 'revoked' from public.certificates c where c.participation_id = p.id and c.status = 'revoked' limit 1),
        'none'))
$$;

create or replace function public.sl_update_setup(p_token text, p_track text default null, p_name text default null)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  r public.participations := sl_private.lock_by_token(p_token);
  v_name text;
begin
  if p_track is not null and p_track is distinct from r.track then
    if p_track not in ('prin', 'teach', 'admin', 'stud') then
      raise exception using errcode = 'P0001', message = 'SL:invalid_track';
    end if;
    if r.status <> 'started' then
      raise exception using errcode = 'P0001', message = 'SL:track_locked';
    end if;
    update public.participations set track = p_track where id = r.id;
  end if;
  if p_name is not null then
    v_name := sl_private.clean_name(p_name);
    if sl_private.name_error(v_name) is not null then
      raise exception using errcode = 'P0001', message = 'SL:invalid_name', detail = sl_private.name_error(v_name);
    end if;
    if v_name is distinct from r.display_name then
      if exists (select 1 from public.certificates c where c.participation_id = r.id and c.status in ('pending', 'valid')) then
        raise exception using errcode = 'P0001', message = 'SL:name_locked', hint = 'صدرت الشهادة أو حُجزت؛ تصحيح الاسم عبر مديرة المدرسة.';
      end if;
      update public.participations set display_name = v_name where id = r.id;
    end if;
  end if;
  select * into r from public.participations p where p.id = r.id;
  return sl_private.state_json(r);
end $$;

create or replace function public.sl_admin_correct_name(p_participation uuid, p_new_name text, p_reason text)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_name text := sl_private.clean_name(p_new_name);
  had boolean;
  c public.certificates;
begin
  if not sl_private.is_admin() then
    raise exception using errcode = '42501', message = 'SL:forbidden';
  end if;
  if sl_private.name_error(v_name) is not null then
    raise exception using errcode = 'P0001', message = 'SL:invalid_name', detail = sl_private.name_error(v_name);
  end if;
  perform 1 from public.participations p where p.id = p_participation for update;
  if not found then
    raise exception using errcode = 'P0001', message = 'SL:participation_not_found';
  end if;
  update public.certificates x
     set status = 'revoked', revoke_reason = coalesce(nullif(btrim(p_reason), ''), 'تصحيح الاسم'), revoked_at = now()
   where x.participation_id = p_participation and x.status in ('pending', 'valid');
  had := found;
  update public.participations set display_name = v_name where id = p_participation;
  if had then
    -- إجراء إداري مخوَّل: تُسجَّل الشهادة الجديدة سارية مباشرة، وتنزّلها المستفيدة
    -- موقّعة بالاسم المصحح من صفحة النتائج (الحجز يعيد السارية، والاعتماد لا يغيّرها).
    c := sl_private.issue_locked(p_participation);
    update public.certificates set status = 'valid' where id = c.id and status = 'pending' returning * into c;
  end if;
  return jsonb_build_object('name', v_name, 'reissued', had, 'ref_no', c.ref_no, 'status', c.status);
end $$;

create or replace function public.sl_admin_revoke_certificate(p_ref text, p_reason text)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  c public.certificates;
begin
  if not sl_private.is_admin() then
    raise exception using errcode = '42501', message = 'SL:forbidden';
  end if;
  update public.certificates x
     set status = 'revoked', revoke_reason = btrim(p_reason), revoked_at = now()
   where x.ref_no = upper(btrim(p_ref)) and x.status in ('pending', 'valid')
  returning * into c;
  if not found then
    raise exception using errcode = 'P0001', message = 'SL:certificate_not_found';
  end if;
  return jsonb_build_object('ref_no', c.ref_no, 'status', c.status, 'revoked_at', c.revoked_at);
end $$;

-- ---------------------------------------------------------------------
-- 4) التحقق العام: لا يكشف «قيد الإصدار»، مع حد للاستعلامات المتكررة
-- ---------------------------------------------------------------------
create table sl_private.verify_hits (
  ts      timestamptz not null default now(),
  client  bytea       not null            -- بصمة SHA-256 لعنوان الطلب مع ملح يومي؛ لا يُحفظ العنوان
);
create index verify_hits_ts_idx on sl_private.verify_hits (ts);
create index verify_hits_client_idx on sl_private.verify_hits (client, ts);
revoke all on table sl_private.verify_hits from public, anon, authenticated, service_role;

create or replace function public.sl_verify_certificate(p_ref text, p_name text default null)
returns jsonb
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  c record;
  h json := nullif(current_setting('request.headers', true), '')::json;
  ip text := coalesce(nullif(h ->> 'cf-connecting-ip', ''), nullif(btrim(split_part(h ->> 'x-forwarded-for', ',', 1)), ''), nullif(h ->> 'x-real-ip', ''), 'unknown');
  k bytea := extensions.digest(ip || '|' || to_char(now() at time zone 'UTC', 'YYYY-MM-DD') || '|sl-verify', 'sha256');
begin
  delete from sl_private.verify_hits where ts < now() - interval '10 minutes';
  -- إن لم يصل عنوان الطلب (ip = 'unknown') يُطبَّق الحد الإجمالي وحده، حتى لا يُحجب الجميع معًا
  if (ip <> 'unknown' and (select count(*) from sl_private.verify_hits where client = k and ts > now() - interval '1 minute') >= 20)
     or (select count(*) from sl_private.verify_hits where ts > now() - interval '1 minute') >= 600 then
    raise exception using errcode = 'P0001', message = 'SL:busy', hint = 'محاولات كثيرة؛ انتظري دقيقة ثم أعيدي المحاولة.';
  end if;
  insert into sl_private.verify_hits (client) values (k);
  if p_ref is null or upper(btrim(p_ref)) !~ '^SL-[0-9]{4}-[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$' then
    return jsonb_build_object('found', false);
  end if;
  select x.status, x.issued_at, x.name_on_cert, p.track into c
    from public.certificates x join public.participations p on p.id = x.participation_id
   where x.ref_no = upper(btrim(p_ref)) and x.status in ('valid', 'revoked');
  if not found then
    return jsonb_build_object('found', false);
  end if;
  return jsonb_build_object(
    'found', true,
    'status', c.status,
    'track', c.track,
    'issued_on', (c.issued_at at time zone 'Asia/Riyadh')::date,
    'name_matches', case when p_name is null then null
                         else sl_private.clean_name(p_name) = c.name_on_cert end);
end $$;

-- ---------------------------------------------------------------------
-- 5) عرض المديرة ودالة اللوحة: «قيد الإصدار» حالة مستقلة لا تُعد صادرة
-- ---------------------------------------------------------------------
create or replace view public.sl_admin_participations
with (security_invoker = true) as
select
  p.id,
  p.display_name,
  p.track,
  p.status,
  p.started_at,
  p.pre_submitted_at,
  p.ack_at,
  p.completed_at,
  p.pre_correct,
  sl_private.pct(p.pre_correct)                         as pre_percent,
  p.post_correct,
  sl_private.pct(p.post_correct)                        as post_percent,
  sl_private.diff_points(p.pre_correct, p.post_correct) as diff_points,
  sl_private.result_kind(p.pre_correct, p.post_correct) as result_kind,
  c.ref_no                                              as certificate_ref,
  case when c.status is not null then c.status
       when exists (select 1 from public.certificates q where q.participation_id = p.id and q.status = 'pending') then 'pending'
       when exists (select 1 from public.certificates r where r.participation_id = p.id) then 'revoked'
       else 'none' end                                  as certificate_status
from public.participations p
left join public.certificates c on c.participation_id = p.id and c.status = 'valid';

create or replace function public.sl_admin_dashboard(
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
    select p.* from public.participations p
     where p_before_started is null or (p.started_at, p.id) < (p_before_started, p_before_id)
     order by p.started_at desc, p.id desc
     limit v_lim + 1
  ), cut as (
    select * from page order by started_at desc, id desc limit v_lim
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', c.id, 'display_name', c.display_name, 'track', c.track, 'status', c.status,
           'started_at', c.started_at, 'pre_submitted_at', c.pre_submitted_at, 'ack_at', c.ack_at, 'completed_at', c.completed_at,
           'pre_correct', c.pre_correct, 'pre_percent', sl_private.pct(c.pre_correct),
           'post_correct', c.post_correct, 'post_percent', sl_private.pct(c.post_correct),
           'diff_points', sl_private.diff_points(c.pre_correct, c.post_correct),
           'result_kind', sl_private.result_kind(c.pre_correct, c.post_correct),
           'pre_by_app',  case when c.pre_answers  is null then null else to_jsonb(sl_private.by_app(c.qbank_version, c.track, 'pre',  c.pre_answers)) end,
           'post_by_app', case when c.post_answers is null then null else to_jsonb(sl_private.by_app(c.qbank_version, c.track, 'post', c.post_answers)) end,
           'certificate_status', case when v.id is not null then 'valid' when q.id is not null then 'pending' when r.id is not null then 'revoked' else 'none' end,
           'certificate_ref', v.ref_no,
           'certificate_issued_at', v.issued_at,
           'certificate_revoked_at', case when v.id is null and q.id is null then r.revoked_at end
         ) order by c.started_at desc, c.id desc), '[]'::jsonb),
         (select count(*) from page)
    into v_rows, v_n
    from cut c
    left join public.certificates v on v.participation_id = c.id and v.status = 'valid'
    left join public.certificates q on q.participation_id = c.id and q.status = 'pending'
    left join lateral (select x.id, x.revoked_at from public.certificates x
                        where x.participation_id = c.id and x.status = 'revoked'
                        order by x.revoked_at desc limit 1) r on true;
  if v_n > v_lim then
    select (e->>'started_at')::timestamptz, (e->>'id')::uuid into v_s, v_i
      from jsonb_array_elements(v_rows) with ordinality as t(e, k) order by k desc limit 1;
  end if;
  return jsonb_build_object('rows', v_rows,
    'next', case when v_n > v_lim then jsonb_build_object('started_at', v_s, 'id', v_i) end,
    'as_of', now());
end $$;

-- ---------------------------------------------------------------------
-- 6) سجل الشهادات للمديرة (كشف الشهادات بالسارية والملغاة)
-- ---------------------------------------------------------------------
create function public.sl_admin_certificates(p_limit integer default 500, p_offset integer default 0)
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_lim integer := least(greatest(coalesce(p_limit, 500), 1), 1000);
  v_off integer := greatest(coalesce(p_offset, 0), 0);
  v_rows jsonb;
  v_total integer;
begin
  if not sl_private.is_admin() then
    raise exception using errcode = '42501', message = 'SL:forbidden';
  end if;
  select count(*) into v_total from public.certificates;
  select coalesce(jsonb_agg(jsonb_build_object(
           'ref_no', x.ref_no, 'name_on_cert', x.name_on_cert, 'track', p.track, 'status', x.status,
           'issued_at', x.issued_at, 'revoked_at', x.revoked_at, 'revoke_reason', x.revoke_reason,
           'participation_started_at', p.started_at) order by x.issued_at desc, x.id desc), '[]'::jsonb)
    into v_rows
    from (select * from public.certificates order by issued_at desc, id desc limit v_lim offset v_off) x
    join public.participations p on p.id = x.participation_id;
  return jsonb_build_object('rows', v_rows, 'total', v_total,
    'next_offset', case when v_off + v_lim < v_total then v_off + v_lim end, 'as_of', now());
end $$;

-- ---------------------------------------------------------------------
-- 7) الصلاحيات
-- ---------------------------------------------------------------------
revoke all on function public.sl_certificate_reserve(text), public.sl_certificate_finalize(text, text),
  public.sl_admin_certificates(integer, integer) from public, anon, authenticated, service_role;
grant execute on function public.sl_certificate_reserve(text), public.sl_certificate_finalize(text, text) to service_role;
grant execute on function public.sl_admin_certificates(integer, integer) to authenticated;
revoke execute on function public.sl_issue_certificate(text) from anon, authenticated, service_role;

commit;

-- بعد التنفيذ: 006_certificates_security_tests.sql ثم 004 ثم 002 (كلها تنتهي بالتراجع).
