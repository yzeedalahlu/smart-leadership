-- =====================================================================
-- للاختبار المحلي فقط — لا يُنفَّذ في Supabase إطلاقًا
-- ---------------------------------------------------------------------
-- يحاكي في PostgreSQL محلي فارغ أجزاء Supabase التي يعتمد عليها
-- 001_initial_schema.sql و002_security_tests.sql:
--   • الأدوار: postgres (غير مدير عام، مع BYPASSRLS كما في Supabase)،
--     anon و authenticated و service_role (BYPASSRLS) و authenticator.
--   • مخطط extensions وفيه pgcrypto.
--   • مخطط auth: جدول auth.users مبسط، والدوال auth.uid() و auth.role()
--     و auth.jwt() بالطريقة نفسها التي تقرأ بها Supabase سياق JWT.
--   • الصلاحيات الافتراضية التي تمنحها Supabase لـ anon و authenticated
--     و service_role على مخطط public (حتى يثبت الاختبار أن 001 يسحبها).
-- يُنفَّذ بالمستخدم المدير العام في قاعدة محلية جديدة، ثم يُنفَّذ 001
-- و002 بالدور postgres.
-- يتوقف إن وُجد مخطط auth (أي إن شُغّل خطأً على قاعدة Supabase حقيقية).
-- =====================================================================
\set ON_ERROR_STOP on
do $$
begin
  if to_regnamespace('auth') is not null then
    raise exception 'هذا الملف للاختبار المحلي فقط: مخطط auth موجود، ويبدو أن هذه قاعدة Supabase حقيقية. توقف التنفيذ.';
  end if;
end $$;

create role postgres login createrole bypassrls;
create role anon nologin noinherit;
create role authenticated nologin noinherit;
create role service_role nologin noinherit bypassrls;
create role authenticator login noinherit;
grant anon, authenticated, service_role to authenticator;
grant anon, authenticated, service_role to postgres;

alter database postgres owner to postgres;
alter schema public owner to postgres;
grant usage on schema public to anon, authenticated, service_role;

create schema extensions;
create extension pgcrypto with schema extensions;
grant usage on schema extensions to postgres, anon, authenticated, service_role;

create schema auth;
create table auth.users (
  id uuid primary key,
  email text,
  aud text,
  role text,
  raw_app_meta_data jsonb default '{}'::jsonb,
  raw_user_meta_data jsonb default '{}'::jsonb,
  created_at timestamptz default now()
);
create function auth.uid() returns uuid language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claim.sub', true), ''),
                  (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub'))::uuid $$;
create function auth.role() returns text language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claim.role', true), ''),
                  (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role'))::text $$;
create function auth.jwt() returns jsonb language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claim', true), ''),
                  nullif(current_setting('request.jwt.claims', true), ''))::jsonb $$;
grant usage on schema auth to postgres, anon, authenticated, service_role;
grant select, insert, update, delete on auth.users to postgres;
grant execute on function auth.uid(), auth.role(), auth.jwt() to postgres, anon, authenticated, service_role;

-- الصلاحيات الافتراضية كما في Supabase: كل جدول أو دالة جديدة في public
-- تُمنح تلقائيًا لـ anon و authenticated و service_role
alter default privileges for role postgres in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges for role postgres in schema public grant all on sequences to anon, authenticated, service_role;
alter default privileges for role postgres in schema public grant all on functions to anon, authenticated, service_role;

-- دالة يضيفها Supabase في public وليست من المبادرة (ظهرت في البيئة السحابية بإعداد
-- search_path=pg_catalog). تُحاكى هنا بالتوقيع والإعداد نفسيهما فقط، حتى يثبت الاختبار P.5
-- أن نطاقه محصور في دوال المبادرة. جسمها هنا فارغ ولا يمثل سلوك الدالة الأصلية.
create function public.rls_auto_enable() returns void
language plpgsql security definer set search_path = pg_catalog
as $$ begin null; end $$;
