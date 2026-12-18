-- =====================================================================
-- مبادرة «القيادة الذكية» · التراجع عن الترحيل 003 (عند الحاجة فقط)
-- يعيد الحالة كما كانت بعد 001 تمامًا. لا يمس أي بيانات.
-- =====================================================================
begin;
drop function if exists public.sl_admin_dashboard(integer, timestamptz, uuid);
drop index if exists public.participations_started_id_idx;
revoke select on table public.participations from authenticated;
grant select on table public.participations to authenticated;
-- الإصدار الذاتي كما في 001 (دون منع إعادة الإصدار بعد الإلغاء)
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
  perform sl_private.issue_locked(r.id);
  return sl_private.state_json(r);
end $$;
commit;
