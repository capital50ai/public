-- Minimal stand-in for Supabase's auth schema and roles, for local tests only.
do $$ begin
  create role anon nologin; exception when duplicate_object then null; end $$;
do $$ begin
  create role authenticated nologin; exception when duplicate_object then null; end $$;
do $$ begin
  create role service_role nologin bypassrls; exception when duplicate_object then null; end $$;
create schema if not exists auth;
create table if not exists auth.users (
  id uuid primary key default gen_random_uuid(),
  phone text unique,
  email text unique,
  raw_user_meta_data jsonb
);
create or replace function auth.uid() returns uuid language sql stable as
$$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant usage on schema public, auth to anon, authenticated, service_role;
grant execute on function auth.uid() to anon, authenticated;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
create schema if not exists storage;
create table if not exists storage.buckets (
  id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
alter table auth.users add column if not exists email_confirmed_at timestamptz;

-- Test helper: close every month from p_from to last month, so tests don't depend on today's date.
-- Months without a published return get 0% (balances unchanged).
create schema if not exists t;
create or replace function t.close_through(p_from date) returns void language plpgsql as $$
declare m date := p_from; v_last date := (date_trunc('month', now() at time zone 'Asia/Karachi') - interval '1 month')::date;
begin
  while m <= v_last loop
    insert into public.strategy_returns (strategy_id, ym, return_pct, status, source_note)
      select id, m, 0, 'published', 'test filler' from public.strategies
    on conflict (strategy_id, ym) do update set status = 'published', return_pct = 0
      where public.strategy_returns.status <> 'published';
    perform public.close_month(m);
    m := (m + interval '1 month')::date;
  end loop;
end $$;
