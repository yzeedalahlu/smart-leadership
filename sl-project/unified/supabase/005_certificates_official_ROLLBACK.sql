-- =====================================================================
-- مبادرة «القيادة الذكية» · التراجع عن الترحيل 005 (عند الحاجة فقط)
-- يعيد الحالة كما كانت بعد 003 تمامًا. الشهادات «قيد الإصدار» (محجوزة لم
-- يكتمل توليدها) تُحذف لأنها غير معروفة قبل 005؛ السارية والملغاة تبقى.
-- النصوص أدناه منقولة حرفيًا من 001 و003.
-- =====================================================================
begin;
drop function if exists public.sl_certificate_reserve(text);
drop function if exists public.sl_certificate_finalize(text, text);
drop function if exists public.sl_admin_certificates(integer, integer);
alter table public.certificates disable trigger certificates_guard;
delete from public.certificates where status = 'pending';
alter table public.certificates enable trigger certificates_guard;
alter table public.certificates alter column status set default 'valid';
drop index if exists public.certificates_one_active_uq;
create unique index certificates_one_valid_uq on public.certificates (participation_id) where status = 'valid';
alter table public.certificates drop constraint certificates_status_ck;
alter table public.certificates add constraint certificates_status_ck check (status in ('valid', 'revoked'));
alter table public.certificates drop constraint certificates_revoke_ck;
alter table public.certificates add constraint certificates_revoke_ck check (
       (status = 'valid'   and revoked_at is null     and revoke_reason is null)
    or (status = 'revoked' and revoked_at is not null and revoke_reason is not null and revoked_at >= issued_at));
comment on column public.certificates.status is null;
drop table if exists sl_private.verify_hits;

create or replace function sl_private.certificates_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  st text;
begin
  if tg_op = 'INSERT' then
    -- قفل المشاركة أثناء الإصدار، ولا إصدار لمشاركة غير مكتملة
    select p.status into st from public.participations p where p.id = new.participation_id for share;
    if st is distinct from 'completed' then
      raise exception using errcode = 'P0001', message = 'SL:not_completed', hint = 'لا تصدر شهادة قبل إتمام المشاركة.';
    end if;
    if new.status <> 'valid' then
      raise exception using errcode = 'P0001', message = 'SL:invalid_certificate_status';
    end if;
    new.issued_at := now();                       -- ساعة الخادم دائمًا
    return new;
  end if;
  -- UPDATE: الانتقال الوحيد المسموح valid ← revoked، وكل ما عداه ثابت
  if old.status = 'valid' and new.status = 'revoked'
     and new.id = old.id and new.participation_id = old.participation_id and new.name_on_cert = old.name_on_cert
     and new.ref_no = old.ref_no and new.issued_at = old.issued_at and new.template_version = old.template_version then
    new.revoked_at := now();
    return new;
  end if;
  raise exception using errcode = 'P0001', message = 'SL:certificate_immutable', hint = 'سجل الشهادة ثابت؛ المسموح فقط إلغاء شهادة سارية.';
end $$;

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
  select * into c from public.certificates x where x.participation_id = p_participation and x.status = 'valid';
  if found then return c; end if;
  select p.display_name into v_name from public.participations p where p.id = p_participation;
  for attempt in 1..5 loop
    begin
      insert into public.certificates (participation_id, name_on_cert, ref_no)
      values (p_participation, v_name, sl_private.new_ref_no())
      returning * into c;
      return c;
    exception when unique_violation then
      get stacked diagnostics v_constraint = constraint_name;
      if v_constraint = 'certificates_ref_uq' then
        continue;                                 -- تصادم نادر في الرقم المرجعي: رقم جديد
      end if;
      -- شهادة سارية أُنشئت بطلب متزامن: تُعاد هي نفسها
      select * into c from public.certificates x where x.participation_id = p_participation and x.status = 'valid';
      if found then return c; end if;
      raise;
    end;
  end loop;
  raise exception using errcode = 'P0001', message = 'SL:ref_generation_failed';
end $$;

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
                     where c.participation_id = p.id and c.status = 'valid'))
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
      if exists (select 1 from public.certificates c where c.participation_id = r.id and c.status = 'valid') then
        raise exception using errcode = 'P0001', message = 'SL:name_locked', hint = 'صدرت الشهادة؛ تصحيح الاسم عبر مديرة المدرسة.';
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
   where x.participation_id = p_participation and x.status = 'valid';
  had := found;
  update public.participations set display_name = v_name where id = p_participation;
  if had then
    c := sl_private.issue_locked(p_participation);
  end if;
  return jsonb_build_object('name', v_name, 'reissued', had, 'ref_no', c.ref_no);
end $$;

create or replace function public.sl_verify_certificate(p_ref text, p_name text default null)
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare
  c record;
begin
  if p_ref is null or upper(btrim(p_ref)) !~ '^SL-[0-9]{4}-[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$' then
    return jsonb_build_object('found', false);
  end if;
  select x.status, x.issued_at, x.name_on_cert, p.track into c
    from public.certificates x join public.participations p on p.id = x.participation_id
   where x.ref_no = upper(btrim(p_ref));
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
   where x.ref_no = upper(btrim(p_ref)) and x.status = 'valid'
  returning * into c;
  if not found then
    raise exception using errcode = 'P0001', message = 'SL:certificate_not_found';
  end if;
  return jsonb_build_object('ref_no', c.ref_no, 'status', c.status, 'revoked_at', c.revoked_at);
end $$;

grant execute on function public.sl_issue_certificate(text) to anon, authenticated, service_role;
commit;
