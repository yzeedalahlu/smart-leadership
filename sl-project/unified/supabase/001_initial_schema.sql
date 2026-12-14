-- =====================================================================
-- مبادرة «القيادة الذكية» · قاعدة البيانات · 001 البنية الأولية
-- Supabase PostgreSQL (15 فأعلى) · يُنفَّذ مرة واحدة في SQL Editor
-- ---------------------------------------------------------------------
-- المحتوى:
--   0. فحوص ما قبل التنفيذ (يتوقف برسالة واضحة إن كانت البنية موجودة)
--   1. المخطط الخاص sl_private: مفتاح الإجابات، والتصحيح، والتحقق من
--      الاسم، وصلاحية المديرة. لا تكشفه واجهة Supabase البرمجية
--   2. الجدولان: public.participations و public.certificates
--   3. مشغلات حماية انتقالات الحالة وثبات البيانات المعتمدة
--   4. دوال الرحلة (RPC) للمستفيدات برمز المشاركة السري
--   5. دوال المديرة (إلغاء شهادة، تصحيح اسم وإعادة إصدار) وصفحة التحقق
--   6. عروض لوحة المديرة (تحسب الإحصاءات مباشرة، دون تخزين مكرر)
--   7. RLS وسياساته
--   8. الصلاحيات: سحب الوصول العام، ثم منح ما يلزم فقط
--
-- ملاحظات أمنية:
--   • لا كلمات مرور ولا مفاتيح ولا بيانات شخصية في هذا الملف.
--   • يحتوي القسم 1 على مفتاح إجابات القياس (48 سؤالًا) لأن التصحيح
--     يجري في قاعدة البيانات. هذا الملف ليس للنشر العام: مجلد supabase/
--     يُستبعد من نسخة الواجهة المنشورة. (المفتاح نفسه موجود حاليًا في
--     js/content/source/questions.js ويجب حذفه منه عند الربط؛ انظري
--     DATABASE-SECURITY-REVIEW.md).
--   • لا يوجد هنا DROP ولا TRUNCATE ولا حذف بيانات.
--   • كل شيء داخل معاملة واحدة: إما أن يُنشأ كله أو لا شيء.
-- =====================================================================

begin;

-- =====================================================================
-- 0. فحوص ما قبل التنفيذ
-- =====================================================================
do $$
begin
  if to_regclass('public.participations') is not null
     or to_regclass('public.certificates') is not null
     or to_regnamespace('sl_private') is not null then
    raise exception using
      message = 'SL: بنية قاعدة بيانات المبادرة موجودة بالفعل، ولم يُنفَّذ شيء.',
      hint    = 'هذا الملف للإنشاء الأول فقط. أي تعديل لاحق يكون بملف ترحيل جديد مرقّم (003 فما بعده) بعد المراجعة.';
  end if;
  if to_regprocedure('auth.uid()') is null then
    raise exception 'SL: لم يُعثر على auth.uid(). هذا الملف مخصص لقاعدة Supabase.';
  end if;
  if to_regprocedure('extensions.gen_random_bytes(integer)') is null then
    raise exception 'SL: امتداد pgcrypto غير موجود في مخطط extensions (مفعّل افتراضيًا في Supabase).';
  end if;
  if current_setting('server_encoding') <> 'UTF8' then
    raise exception 'SL: ترميز قاعدة البيانات يجب أن يكون UTF8.';
  end if;
end $$;

-- =====================================================================
-- 1. المخطط الخاص والدوال المساعدة
-- =====================================================================
create schema sl_private;
comment on schema sl_private is
  'مبادرة القيادة الذكية: منطق داخلي (مفتاح الإجابات، التصحيح، الصلاحيات). لا يُضاف إلى المخططات المكشوفة في Supabase API.';

-- ---------------------------------------------------------------------
-- 1.1 مفتاح الإجابات حسب إصدار بنك الأسئلة
-- مولَّد من js/content/source/questions.js (الإصدار 1.0-phase1):
-- لكل مسار ستة أسئلة لكل قياس، والقيمة رقم الخيار الصحيح (0 أو 1 أو 2).
-- إصدار جديد لبنك الأسئلة = إضافة حالات جديدة هنا بملف ترحيل، دون تغيير القديمة،
-- حتى تبقى نتائج المشاركات السابقة قابلة للتفسير.
-- ---------------------------------------------------------------------
create function sl_private.answer_key(p_version text, p_track text, p_phase text)
returns smallint[]
language sql immutable parallel safe
set search_path = ''
as $$
  select case p_version || '/' || p_track || '/' || p_phase
    when '1.0-phase1/prin/pre'   then '{1,2,0,2,0,1}'::smallint[]
    when '1.0-phase1/prin/post'  then '{2,0,1,0,1,2}'::smallint[]
    when '1.0-phase1/teach/pre'  then '{2,1,0,0,1,2}'::smallint[]
    when '1.0-phase1/teach/post' then '{0,2,1,1,2,0}'::smallint[]
    when '1.0-phase1/admin/pre'  then '{0,2,1,1,2,0}'::smallint[]
    when '1.0-phase1/admin/post' then '{1,0,2,2,0,1}'::smallint[]
    when '1.0-phase1/stud/pre'   then '{1,0,2,0,2,1}'::smallint[]
    when '1.0-phase1/stud/post'  then '{2,1,0,2,1,0}'::smallint[]
  end
$$;
comment on function sl_private.answer_key(text, text, text) is
  'مفتاح الإجابات الخاص (سري). لا يُمنح تنفيذه لأي دور خارجي.';

-- التطبيقات الثلاثة لكل مسار بترتيب الأسئلة: السؤالان 1–2 للأول، و3–4 للثاني، و5–6 للثالث
create function sl_private.track_apps(p_track text)
returns text[]
language sql immutable parallel safe
set search_path = ''
as $$
  select case p_track
    when 'prin'  then '{copilot,automate,lists}'::text[]
    when 'admin' then '{copilot,automate,lists}'::text[]
    when 'teach' then '{reading,whiteboard,notebook}'::text[]
    when 'stud'  then '{reading,whiteboard,notebook}'::text[]
  end
$$;

-- صلاحية مصفوفة الإجابات: بُعد واحد، ستة عناصر تبدأ من 1، كل منها 0 أو 1 أو 2، ولا قيم فارغة
create function sl_private.answers_valid(p smallint[])
returns boolean
language sql immutable parallel safe
set search_path = ''
as $$
  select p is not null
     and array_ndims(p) = 1
     and cardinality(p) = 6
     and array_lower(p, 1) = 1
     and array_position(p, null) is null
     and p <@ '{0,1,2}'::smallint[]
$$;

-- عدد الإجابات الصحيحة (0–6)، أو NULL إن كانت المدخلات غير صالحة
create function sl_private.score(p_version text, p_track text, p_phase text, p_answers smallint[])
returns smallint
language sql immutable parallel safe
set search_path = ''
as $$
  select case
    when not sl_private.answers_valid(p_answers) then null
    when sl_private.answer_key(p_version, p_track, p_phase) is null then null
    else (select count(*)::smallint
            from generate_subscripts(p_answers, 1) as i
           where p_answers[i] = (sl_private.answer_key(p_version, p_track, p_phase))[i])
  end
$$;

-- الصحيح لكل تطبيق من الثلاثة (من 2) بترتيب track_apps
create function sl_private.by_app(p_version text, p_track text, p_phase text, p_answers smallint[])
returns smallint[]
language sql immutable parallel safe
set search_path = ''
as $$
  select case when not sl_private.answers_valid(p_answers)
                or sl_private.answer_key(p_version, p_track, p_phase) is null then null
         else array(
           select ((p_answers[2*k-1] = k1[2*k-1])::int + (p_answers[2*k] = k1[2*k])::int)::smallint
             from (select sl_private.answer_key(p_version, p_track, p_phase) as k1) x,
                  generate_series(1, 3) as k
            order by k)
         end
$$;

-- قواعد الحساب المعتمدة في المنصة (js/views/measure.js):
--   النسبة = round(correct / 6 × 100)
--   الفرق  = sign(b − a) × round(|b − a| × 100 / 6)  من عدد الصحيح لا من النسب المقربة
-- القيم الممكنة لا تقع على نصف عدد صحيح، فتطابق round في PostgreSQL ‏Math.round في JavaScript.
create function sl_private.pct(p_correct smallint)
returns smallint
language sql immutable parallel safe
set search_path = ''
as $$ select round(p_correct * 100 / 6.0)::smallint $$;

create function sl_private.diff_points(p_pre smallint, p_post smallint)
returns smallint
language sql immutable parallel safe
set search_path = ''
as $$ select (sign(p_post - p_pre) * round(abs(p_post - p_pre) * 100 / 6.0))::smallint $$;

-- حالة النتيجة الأربع كما في المنصة: up | same | fullSame | down
create function sl_private.result_kind(p_pre smallint, p_post smallint)
returns text
language sql immutable parallel safe
set search_path = ''
as $$
  select case
    when p_pre is null or p_post is null then null
    when p_post > p_pre then 'up'
    when p_post < p_pre then 'down'
    when p_pre = 6 then 'fullSame'
    else 'same'
  end
$$;

-- ---------------------------------------------------------------------
-- 1.2 الاسم: التنظيف والتحقق بالقواعد نفسها في js/core/text.js
-- ---------------------------------------------------------------------
create function sl_private.clean_name(p text)
returns text
language sql immutable parallel safe
set search_path = ''
as $$
  select btrim(regexp_replace(
           regexp_replace(normalize(coalesce(p, ''), NFC),
             '[\u0001-\u001F\u007F-\u009F​-‏‪-‮⁠-⁩﻿]', '', 'g'),
           '[\s   -     　]+', ' ', 'g'))
$$;

-- يعيد رمز الخطأ أو NULL إن كان الاسم مقبولًا (يُفترض أنه نُظّف بـ clean_name)
create function sl_private.name_error(p text)
returns text
language sql immutable parallel safe
set search_path = ''
as $$
  select case
    when p is null or p = '' then 'empty'
    when p ~ '[0-9٠-٩۰-۹<>{}\[\]/\\@#$%^&*=+_|~`"؟?!،؛;:,()]' then 'symbols'
    when p !~ '[ء-يA-Za-z]' then 'no_letters'
    when position(' ' in p) = 0 then 'one_word'
    when char_length(p) > 60 then 'too_long'
  end
$$;

-- ---------------------------------------------------------------------
-- 1.3 صلاحية المديرة
-- الحساب المصرح له = مستخدم Supabase Auth في app_metadata الخاص به
-- "sl_role": "principal". app_metadata لا يستطيع المستخدم تعديله بنفسه؛
-- يضبطه مالك المشروع من لوحة Supabase أو بمفتاح service_role من الخادم.
-- يُقرأ من auth.users مباشرة (لا من JWT) حتى يسري سحب الصلاحية فورًا.
-- ---------------------------------------------------------------------
create function sl_private.is_admin()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from auth.users u
     where u.id = auth.uid()
       and u.raw_app_meta_data ->> 'sl_role' = 'principal')
$$;
comment on function sl_private.is_admin() is
  'صحيح فقط لحساب Auth الذي يحمل app_metadata.sl_role = principal. SECURITY DEFINER لقراءة auth.users؛ لا مدخلات.';

-- ---------------------------------------------------------------------
-- 1.4 رمز المشاركة السري والرقم المرجعي
-- ---------------------------------------------------------------------
-- 32 بايتًا عشوائية من مولد آمن، بترميز base64url (43 حرفًا)
create function sl_private.new_token()
returns text
language sql volatile
set search_path = ''
as $$
  select rtrim(translate(encode(extensions.gen_random_bytes(32), 'base64'), '+/', '-_'), '=')
$$;

create function sl_private.token_hash(p_token text)
returns bytea
language sql immutable parallel safe
set search_path = ''
as $$ select sha256(convert_to(p_token, 'UTF8')) $$;

-- SL-سنة-XXXX-XXXX بأبجدية Crockford Base32 (دون I L O U)، 40 بتًا عشوائية غير متسلسلة.
-- كل بايت mod 32 دون انحياز لأن 256 من مضاعفات 32.
create function sl_private.new_ref_no()
returns text
language plpgsql volatile
set search_path = ''
as $$
declare
  a constant text := '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
  b bytea := extensions.gen_random_bytes(8);
  s text := '';
begin
  for i in 0..7 loop
    s := s || substr(a, (get_byte(b, i) % 32) + 1, 1);
  end loop;
  return 'SL-' || to_char(now() at time zone 'Asia/Riyadh', 'YYYY') || '-' || substr(s, 1, 4) || '-' || substr(s, 5, 4);
end $$;

-- =====================================================================
-- 2. الجداول
-- =====================================================================
create table public.participations (
  id                 uuid        primary key default gen_random_uuid(),
  display_name       text        not null,
  track              text        not null,
  token_hash         bytea       not null,
  qbank_version      text        not null default '1.0-phase1',
  status             text        not null default 'started',
  pre_answers        smallint[],
  pre_correct        smallint,
  post_answers       smallint[],
  post_correct       smallint,
  started_at         timestamptz not null default now(),
  pre_submitted_at   timestamptz,
  ack_at             timestamptz,
  post_submitted_at  timestamptz,
  completed_at       timestamptz,

  constraint participations_track_ck   check (track in ('prin', 'teach', 'admin', 'stud')),
  constraint participations_status_ck  check (status in ('started', 'pre_submitted', 'acknowledged', 'completed')),
  constraint participations_token_ck   check (octet_length(token_hash) = 32),
  constraint participations_token_uq   unique (token_hash),
  constraint participations_qbank_ck   check (sl_private.answer_key(qbank_version, track, 'pre') is not null),
  constraint participations_name_ck    check (display_name = sl_private.clean_name(display_name)
                                              and sl_private.name_error(display_name) is null),
  constraint participations_pre_ans_ck  check (pre_answers  is null or sl_private.answers_valid(pre_answers)),
  constraint participations_post_ans_ck check (post_answers is null or sl_private.answers_valid(post_answers)),
  constraint participations_pre_cnt_ck  check (pre_correct  between 0 and 6),
  constraint participations_post_cnt_ck check (post_correct between 0 and 6),
  -- عدد الصحيح يجب أن يطابق تصحيح المفتاح، فلا تُقبل درجة لا تنتج عن الإجابات المخزنة
  constraint participations_pre_score_ck  check (pre_answers  is null or pre_correct  = sl_private.score(qbank_version, track, 'pre',  pre_answers)),
  constraint participations_post_score_ck check (post_answers is null or post_correct = sl_private.score(qbank_version, track, 'post', post_answers)),
  -- اكتمال حقول كل مرحلة وخلو ما بعدها
  constraint participations_stage_ck check (
    case status
      when 'started' then
            pre_answers is null and pre_correct is null and pre_submitted_at is null
        and ack_at is null
        and post_answers is null and post_correct is null and post_submitted_at is null and completed_at is null
      when 'pre_submitted' then
            pre_answers is not null and pre_correct is not null and pre_submitted_at is not null
        and ack_at is null
        and post_answers is null and post_correct is null and post_submitted_at is null and completed_at is null
      when 'acknowledged' then
            pre_answers is not null and pre_correct is not null and pre_submitted_at is not null
        and ack_at is not null
        and post_answers is null and post_correct is null and post_submitted_at is null and completed_at is null
      when 'completed' then
            pre_answers is not null and pre_correct is not null and pre_submitted_at is not null
        and ack_at is not null
        and post_answers is not null and post_correct is not null and post_submitted_at is not null and completed_at is not null
    end),
  -- ترتيب تواريخ المراحل
  constraint participations_order_ck check (
        pre_submitted_at  >= started_at
    and ack_at            >= pre_submitted_at
    and post_submitted_at >= ack_at
    and completed_at      >= post_submitted_at)
);

comment on table public.participations is
  'مشاركة واحدة = رحلة معرفية واحدة لمستفيدة في مسار. لا بريد ولا جوال ولا هوية ولا عنوان IP. التصفح الحر لا يُسجَّل.';
comment on column public.participations.display_name     is 'الاسم كما كتبته المستفيدة (منظّف، 60 حرفًا كحد أقصى)';
comment on column public.participations.track            is 'prin مسار القيادة المدرسية · teach مسار المعلمة الذكية · admin مسار الإدارة الذكية · stud مسار الطالبة الذكية';
comment on column public.participations.token_hash       is 'SHA-256 لرمز المشاركة السري. الرمز نفسه لا يُخزَّن';
comment on column public.participations.qbank_version    is 'إصدار بنك الأسئلة الذي صُححت به الإجابات';
comment on column public.participations.pre_answers      is 'اختيارات القياس القبلي الستة (0–2)';
comment on column public.participations.pre_correct      is 'عدد الصحيح في القبلي (0–6) يحسبه الخادم. النسبة والفرق تُشتق ولا تُخزن';
comment on column public.participations.completed_at     is 'وقت الإتمام بساعة الخادم (يساوي حاليًا اعتماد البعدي)';

-- الفهارس: المفتاح الأساسي، وفريد بصمة الرمز (البحث بالرمز)، والتاريخ (حد الإنشاء وتصفية الفترة)
create index participations_started_at_idx on public.participations (started_at);

create table public.certificates (
  id                uuid        primary key default gen_random_uuid(),
  participation_id  uuid        not null references public.participations (id) on update restrict on delete restrict,
  name_on_cert      text        not null,
  ref_no            text        not null,
  issued_at         timestamptz not null default now(),
  status            text        not null default 'valid',
  revoked_at        timestamptz,
  revoke_reason     text,
  template_version  smallint    not null default 1,

  constraint certificates_ref_uq     unique (ref_no),
  constraint certificates_ref_ck     check (ref_no ~ '^SL-[0-9]{4}-[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$'),
  constraint certificates_name_ck    check (name_on_cert = sl_private.clean_name(name_on_cert)
                                            and sl_private.name_error(name_on_cert) is null),
  constraint certificates_status_ck  check (status in ('valid', 'revoked')),
  constraint certificates_reason_ck  check (revoke_reason is null or char_length(revoke_reason) between 3 and 200),
  constraint certificates_tpl_ck     check (template_version >= 1),
  constraint certificates_revoke_ck  check (
       (status = 'valid'   and revoked_at is null     and revoke_reason is null)
    or (status = 'revoked' and revoked_at is not null and revoke_reason is not null and revoked_at >= issued_at))
);

comment on table public.certificates is
  'سجل الشهادات. لا ملفات PDF ولا صور. الإلغاء يحفظ السجل القديم، وإعادة الإصدار سجل جديد برقم جديد.';
comment on column public.certificates.name_on_cert is 'الاسم المعتمد وقت الإصدار (لقطة ثابتة)';
comment on column public.certificates.ref_no       is 'الرقم المرجعي الفريد غير المتسلسل';

-- شهادة سارية واحدة على الأكثر لكل مشاركة (والملغاة تبقى للتاريخ)
create unique index certificates_one_valid_uq on public.certificates (participation_id) where status = 'valid';
-- للمفتاح الخارجي وسجل الشهادات لكل مشاركة
create index certificates_participation_idx on public.certificates (participation_id);

-- =====================================================================
-- 3. المشغلات: قواعد الانتقال وثبات البيانات المعتمدة
-- تعمل مهما كان مصدر التعديل (الدوال، أو أي وصول مباشر مستقبلي).
-- =====================================================================
create function sl_private.participations_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  ord constant text[] := '{started,pre_submitted,acknowledged,completed}';
  o int := array_position(ord, old.status);
  n int := array_position(ord, new.status);
begin
  if new.id is distinct from old.id or new.token_hash is distinct from old.token_hash
     or new.started_at is distinct from old.started_at or new.qbank_version is distinct from old.qbank_version then
    raise exception using errcode = 'P0001', message = 'SL:immutable_field', hint = 'المعرّف والرمز وتاريخ البدء وإصدار البنك لا تتغير.';
  end if;
  if n not in (o, o + 1) then
    raise exception using errcode = 'P0001', message = 'SL:invalid_transition', hint = format('لا يُسمح بالانتقال من %s إلى %s.', old.status, new.status);
  end if;
  if old.status <> 'started' and new.track is distinct from old.track then
    raise exception using errcode = 'P0001', message = 'SL:track_locked', hint = 'لا يتغير المسار بعد اعتماد القياس القبلي.';
  end if;
  if old.pre_submitted_at is not null and (new.pre_answers is distinct from old.pre_answers
     or new.pre_correct is distinct from old.pre_correct or new.pre_submitted_at is distinct from old.pre_submitted_at) then
    raise exception using errcode = 'P0001', message = 'SL:pre_locked', hint = 'القياس القبلي معتمد ولا يُعدل.';
  end if;
  if old.ack_at is not null and new.ack_at is distinct from old.ack_at then
    raise exception using errcode = 'P0001', message = 'SL:ack_locked';
  end if;
  if old.post_submitted_at is not null and (new.post_answers is distinct from old.post_answers
     or new.post_correct is distinct from old.post_correct or new.post_submitted_at is distinct from old.post_submitted_at
     or new.completed_at is distinct from old.completed_at) then
    raise exception using errcode = 'P0001', message = 'SL:post_locked', hint = 'القياس البعدي معتمد ولا يُعدل.';
  end if;
  return new;
end $$;

create trigger participations_guard
  before update on public.participations
  for each row execute function sl_private.participations_guard();

create function sl_private.certificates_guard()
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

create trigger certificates_guard
  before insert or update on public.certificates
  for each row execute function sl_private.certificates_guard();

-- =====================================================================
-- 4. دوال الرحلة للمستفيدات (RPC) — كلها SECURITY DEFINER
-- المتصفح يرسل الرمز السري في جسم الطلب (POST /rest/v1/rpc/...) لا في الرابط،
-- والاختيارات فقط. الخادم يصحح ويحسب ويسجل الوقت بساعته.
-- =====================================================================

-- البحث بالرمز مع قفل الصف للكتابة. أي رمز غير صالح أو غير موجود = الخطأ نفسه
create function sl_private.lock_by_token(p_token text)
returns public.participations
language plpgsql
set search_path = ''
as $$
declare
  r public.participations;
begin
  if p_token is null or p_token !~ '^[A-Za-z0-9_-]{43}$' then
    raise exception using errcode = 'P0001', message = 'SL:invalid_token';
  end if;
  select * into r from public.participations p
   where p.token_hash = sl_private.token_hash(p_token)
   for update;
  if not found then
    raise exception using errcode = 'P0001', message = 'SL:invalid_token';
  end if;
  return r;
end $$;

-- تحويل الاختيارات من JSON إلى smallint[] بتحقق صارم (مصفوفة من ستة أعداد صحيحة 0–2 فقط)
create function sl_private.parse_answers(p jsonb)
returns smallint[]
language plpgsql immutable
set search_path = ''
as $$
declare
  r smallint[];
begin
  if p is null or jsonb_typeof(p) <> 'array' or jsonb_array_length(p) <> 6
     or exists (select 1 from jsonb_array_elements(p) e
                 where jsonb_typeof(e) <> 'number' or e::text !~ '^[0-2]$') then
    raise exception using errcode = 'P0001', message = 'SL:invalid_answers', hint = 'المطلوب ست إجابات، كل منها 0 أو 1 أو 2.';
  end if;
  select array_agg(e::text::smallint order by ord) into r
    from jsonb_array_elements(p) with ordinality as t(e, ord);
  return r;
end $$;

-- الحالة التي تعود للواجهة: بيانات المستفيدة نفسها فقط
create function sl_private.state_json(p public.participations)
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

-- 4.1 بدء الرحلة: المسار والاسم ← رمز سري يُعاد مرة واحدة
create function public.sl_start(p_track text, p_name text)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_name text := sl_private.clean_name(p_name);
  v_err  text := sl_private.name_error(v_name);
  v_tok  text;
  r      public.participations;
begin
  if p_track is null or p_track not in ('prin', 'teach', 'admin', 'stud') then
    raise exception using errcode = 'P0001', message = 'SL:invalid_track';
  end if;
  if v_err is not null then
    raise exception using errcode = 'P0001', message = 'SL:invalid_name', detail = v_err;
  end if;
  -- حد بسيط للإغراق: 60 رحلة جديدة في الدقيقة لكل المنصة (يكفي مدرسة بكاملها)
  if (select count(*) from public.participations p where p.started_at > now() - interval '1 minute') >= 60 then
    raise exception using errcode = 'P0001', message = 'SL:busy', hint = 'حاولي بعد دقيقة.';
  end if;
  v_tok := sl_private.new_token();
  insert into public.participations (display_name, track, token_hash)
  values (v_name, p_track, sl_private.token_hash(v_tok))
  returning * into r;
  return jsonb_build_object('token', v_tok) || sl_private.state_json(r);
end $$;

-- 4.2 استئناف الرحلة (بعد التحديث)
create function public.sl_get(p_token text)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  r public.participations;
begin
  if p_token is null or p_token !~ '^[A-Za-z0-9_-]{43}$' then
    raise exception using errcode = 'P0001', message = 'SL:invalid_token';
  end if;
  select * into r from public.participations p where p.token_hash = sl_private.token_hash(p_token);
  if not found then
    raise exception using errcode = 'P0001', message = 'SL:invalid_token';
  end if;
  return sl_private.state_json(r);
end $$;

-- 4.3 تعديل المسار (قبل اعتماد القبلي فقط) أو الاسم (ما لم تصدر شهادة سارية)
create function public.sl_update_setup(p_token text, p_track text default null, p_name text default null)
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

-- 4.4 اعتماد القياس القبلي — مرة واحدة. إعادة الطلب نفسه (بالإجابات نفسها) تعيد النتيجة دون تغيير
create function public.sl_submit_pre(p_token text, p_answers jsonb)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  r public.participations := sl_private.lock_by_token(p_token);
  a smallint[] := sl_private.parse_answers(p_answers);
begin
  if r.status = 'started' then
    update public.participations
       set pre_answers = a,
           pre_correct = sl_private.score(r.qbank_version, r.track, 'pre', a),
           pre_submitted_at = now(),
           status = 'pre_submitted'
     where id = r.id
     returning * into r;
  elsif r.pre_answers is distinct from a then
    raise exception using errcode = 'P0001', message = 'SL:pre_already_submitted', hint = 'القياس القبلي معتمد ولا يُعاد.';
  end if;
  return sl_private.state_json(r);
end $$;

-- 4.5 الإقرار بالاطلاع (بعد القبلي فقط)
create function public.sl_acknowledge(p_token text)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  r public.participations := sl_private.lock_by_token(p_token);
begin
  if r.status = 'started' then
    raise exception using errcode = 'P0001', message = 'SL:pre_required', hint = 'الإقرار بعد اعتماد القياس القبلي.';
  elsif r.status = 'pre_submitted' then
    update public.participations set ack_at = now(), status = 'acknowledged' where id = r.id returning * into r;
  end if;                                         -- acknowledged أو completed: لا تغيير
  return sl_private.state_json(r);
end $$;

-- 4.6 اعتماد القياس البعدي = إتمام الرحلة (بعد الإقرار فقط، ومرة واحدة)
create function public.sl_submit_post(p_token text, p_answers jsonb)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  r public.participations := sl_private.lock_by_token(p_token);
  a smallint[] := sl_private.parse_answers(p_answers);
begin
  if r.status in ('started', 'pre_submitted') then
    raise exception using errcode = 'P0001', message = 'SL:ack_required', hint = 'القياس البعدي بعد الإقرار بالاطلاع.';
  elsif r.status = 'acknowledged' then
    update public.participations
       set post_answers = a,
           post_correct = sl_private.score(r.qbank_version, r.track, 'post', a),
           post_submitted_at = now(),
           completed_at = now(),
           status = 'completed'
     where id = r.id
     returning * into r;
  elsif r.post_answers is distinct from a then
    raise exception using errcode = 'P0001', message = 'SL:post_already_submitted', hint = 'القياس البعدي معتمد ولا يُعاد.';
  end if;
  return sl_private.state_json(r);
end $$;

-- 4.7 الإصدار الداخلي: يُستدعى والمشاركة مقفلة. يعيد الشهادة السارية إن وُجدت (عدم التكرار)
create function sl_private.issue_locked(p_participation uuid)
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

-- 4.8 إصدار الشهادة (مُجهَّز لمرحلة الشهادات): تلقائي بعد الإتمام، ومرة واحدة
create function public.sl_issue_certificate(p_token text)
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

-- =====================================================================
-- 5. التحقق العام من الشهادة، ودوال المديرة
-- =====================================================================

-- صفحة التحقق: الحالة والمسار وتاريخ الإصدار فقط، دون الاسم أو النتائج.
-- يمكن للمتحقق إرسال الاسم المكتوب على الشهادة لمعرفة «مطابق/غير مطابق» فقط.
create function public.sl_verify_certificate(p_ref text, p_name text default null)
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

-- إلغاء شهادة (المديرة فقط)
create function public.sl_admin_revoke_certificate(p_ref text, p_reason text)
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

-- تصحيح الاسم (المديرة فقط): يُلغى السجل الساري بالسبب، ويُحدَّث الاسم، وتصدر شهادة جديدة برقم جديد.
-- السجل القديم يبقى ملغى للتاريخ.
create function public.sl_admin_correct_name(p_participation uuid, p_new_name text, p_reason text)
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

-- =====================================================================
-- 6. عروض لوحة المديرة (security_invoker: تخضع لـ RLS الجداول، فلا يرى
--    غير المديرة أي صف). الإحصاءات تُحسب عند الطلب، ولا تُخزن.
-- =====================================================================
create view public.sl_admin_participations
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

comment on view public.sl_admin_participations is 'سجل المشاركات للوحة المديرة (يظهر للمديرة فقط عبر RLS).';

-- المؤشرات الرئيسية وقياس الأثر لكل مسار وللمجموع (track = NULL).
-- متوسطات قياس الأثر من المشاركات المكتملة فقط (اللاتي أتممن القياسين).
-- التحسن في المتوسط لا يُعد دليلًا سببيًا قاطعًا على أثر المبادرة.
create view public.sl_admin_impact_summary
with (security_invoker = true) as
select
  p.track,
  count(*)                                                        as participations,
  count(*) filter (where p.status <> 'started')                   as pre_submitted,
  count(*) filter (where p.status = 'completed')                  as completed,
  round(100.0 * count(*) filter (where p.status = 'completed') / nullif(count(*), 0), 1) as completion_rate,
  (select count(*) from public.certificates c join public.participations q on q.id = c.participation_id
    where c.status = 'valid' and (p.track is null or q.track = p.track)) as valid_certificates,
  round(avg(p.pre_correct  * 100 / 6.0) filter (where p.status = 'completed'), 1) as avg_pre_percent,
  round(avg(p.post_correct * 100 / 6.0) filter (where p.status = 'completed'), 1) as avg_post_percent,
  round(avg((p.post_correct - p.pre_correct) * 100 / 6.0) filter (where p.status = 'completed'), 1) as mean_diff_points,
  count(*) filter (where p.status = 'completed' and p.post_correct > p.pre_correct)  as improved,
  count(*) filter (where p.status = 'completed' and p.post_correct = p.pre_correct)  as unchanged,
  count(*) filter (where p.status = 'completed' and p.post_correct = 6 and p.pre_correct = 6) as unchanged_full,
  count(*) filter (where p.status = 'completed' and p.post_correct < p.pre_correct)  as declined
from public.participations p
group by grouping sets ((p.track), ());

comment on view public.sl_admin_impact_summary is
  'مؤشرات المبادرة لكل مسار وللمجموع (track فارغ). المتوسطات من المكتملات فقط. يظهر للمديرة فقط.';

-- المقارنة حسب التطبيقات (من المشاركات المكتملة): متوسط الصحيح من 2 قبل وبعد.
-- تحتاج مفتاح الإجابات، فتُحسب في دالة SECURITY DEFINER تتحقق بنفسها من صلاحية
-- المديرة (أو الخادم بمفتاح service_role)، حتى لا يُمنح تنفيذ المفتاح لأي دور.
create function sl_private.impact_by_app()
returns table (track text, app text, completed bigint, avg_pre_of_2 numeric, avg_post_of_2 numeric)
language sql stable security definer
set search_path = ''
as $$
  select p.track, apps.app, count(*),
         round(avg((sl_private.by_app(p.qbank_version, p.track, 'pre',  p.pre_answers))[apps.k]), 2),
         round(avg((sl_private.by_app(p.qbank_version, p.track, 'post', p.post_answers))[apps.k]), 2)
    from public.participations p
    cross join lateral unnest(sl_private.track_apps(p.track)) with ordinality as apps(app, k)
   where p.status = 'completed'
     and (sl_private.is_admin() or auth.role() = 'service_role')
   group by p.track, apps.app, apps.k
   order by p.track, apps.k
$$;

create view public.sl_admin_impact_by_app
with (security_invoker = true) as
select * from sl_private.impact_by_app();

comment on view public.sl_admin_impact_by_app is 'المقارنة حسب التطبيق لكل مسار (يظهر للمديرة فقط).';

-- =====================================================================
-- 7. Row Level Security
-- مفعّل صراحة. لا سياسة لـ anon إطلاقًا. لـ authenticated سياسة قراءة واحدة
-- مشروطة بصلاحية المديرة، فتسجيل الدخول وحده لا يكفي.
-- لا سياسات INSERT أو UPDATE أو DELETE: الكتابة فقط عبر الدوال أعلاه.
-- =====================================================================
alter table public.participations enable row level security;
alter table public.certificates   enable row level security;

create policy participations_principal_read on public.participations
  for select to authenticated
  using ((select sl_private.is_admin()));

create policy certificates_principal_read on public.certificates
  for select to authenticated
  using ((select sl_private.is_admin()));

-- =====================================================================
-- 8. الصلاحيات
-- Supabase تمنح افتراضيًا anon و authenticated و service_role كل
-- الصلاحيات على الجداول والدوال الجديدة في public؛ تُسحب هنا صراحةً.
-- =====================================================================

-- 8.1 الجداول والعروض: قراءة فقط لـ authenticated (والـ RLS يحصرها بالمديرة)
--     و service_role (الخادم والتصدير). لا كتابة مباشرة لأي دور خارجي،
--     حتى service_role: كل كتابة تمر بالدوال وقواعدها.
revoke all on table public.participations, public.certificates from public, anon, authenticated, service_role;
grant select on table public.participations, public.certificates to authenticated, service_role;

revoke all on table public.sl_admin_participations, public.sl_admin_impact_summary, public.sl_admin_impact_by_app
  from public, anon, authenticated, service_role;
grant select on table public.sl_admin_participations, public.sl_admin_impact_summary, public.sl_admin_impact_by_app
  to authenticated, service_role;

-- 8.2 المخطط الخاص: لا وصول، إلا تنفيذ is_admin (تحتاجه سياسات RLS) ودوال حساب العروض
revoke all on schema sl_private from public, anon, authenticated, service_role;
revoke all on all functions in schema sl_private from public, anon, authenticated, service_role;
-- authenticated و service_role يحتاجان عند قراءة العروض دوال الحساب الحسابية فقط
-- (النسبة والفرق والحالة) و impact_by_app المحمية داخليًا، ولا يُمنحان مفتاح الإجابات أو التصحيح.
grant usage on schema sl_private to authenticated, service_role;
grant execute on function sl_private.is_admin(), sl_private.pct(smallint), sl_private.diff_points(smallint, smallint),
  sl_private.result_kind(smallint, smallint), sl_private.impact_by_app()
  to authenticated, service_role;

-- 8.3 دوال public: سحب التنفيذ من الجميع، ثم المنح المحدد
revoke all on function
  public.sl_start(text, text), public.sl_get(text), public.sl_update_setup(text, text, text),
  public.sl_submit_pre(text, jsonb), public.sl_acknowledge(text), public.sl_submit_post(text, jsonb),
  public.sl_issue_certificate(text), public.sl_verify_certificate(text, text),
  public.sl_admin_revoke_certificate(text, text), public.sl_admin_correct_name(uuid, text, text)
  from public, anon, authenticated, service_role;

-- الرحلة: برمز المشاركة السري (لا تعتمد على الدور)
grant execute on function
  public.sl_start(text, text), public.sl_get(text), public.sl_update_setup(text, text, text),
  public.sl_submit_pre(text, jsonb), public.sl_acknowledge(text), public.sl_submit_post(text, jsonb),
  public.sl_issue_certificate(text)
  to anon, authenticated, service_role;
-- التحقق العام من الشهادة
grant execute on function public.sl_verify_certificate(text, text) to anon, authenticated, service_role;
-- دوال المديرة: لمن سجل الدخول، وتتحقق داخليًا من is_admin()
grant execute on function public.sl_admin_revoke_certificate(text, text), public.sl_admin_correct_name(uuid, text, text)
  to authenticated;

-- 8.4 الصلاحيات الافتراضية للكائنات المستقبلية التي ينشئها الدور المنفذ في public:
--     لا منح تلقائي لـ anon و authenticated (يُمنح كل كائن جديد صراحة بعد مراجعته)
alter default privileges in schema public revoke all on tables    from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;

commit;

-- =====================================================================
-- بعد التنفيذ: خطوات التحقق في DATABASE-SECURITY-REVIEW.md (القسم 10)،
-- ثم تشغيل 002_security_tests.sql (ينتهي بـ ROLLBACK ولا يترك بيانات).
-- =====================================================================
