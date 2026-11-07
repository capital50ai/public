-- Capital 50 AI — traffic: where visitors come from, and how many sign up and deposit. Safe to re-run.
-- First-party only: no third-party trackers. A visitor is a daily hash of IP + browser (no cookie), so
-- nobody can be followed across days from this table.

create table if not exists public.page_views (
  id            bigint generated always as identity primary key,
  at            timestamptz not null default now(),
  path          text not null,
  landing       boolean not null,          -- arrived from outside the site (or typed the address)
  source        text not null,             -- Google, Facebook, Instagram, WhatsApp, Direct, Invite link, ...
  medium        text not null,             -- organic, paid, social, referral, invite, direct, email
  campaign      text,
  referrer_host text,
  device        text not null,             -- mobile | tablet | desktop
  country       text,
  visitor       text not null
);
create index if not exists page_views_at on public.page_views (at);
create index if not exists page_views_visitor on public.page_views (visitor, at);
alter table public.page_views enable row level security;
revoke all on public.page_views from anon, authenticated;

-- First-touch source of each investor's sign-up (from the first visit in the last 30 days).
alter table public.profiles add column if not exists signup_source text;
alter table public.profiles add column if not exists signup_medium text;
alter table public.profiles add column if not exists signup_campaign text;

create or replace function public.track_view(p_path text, p_landing boolean, p_source text, p_medium text, p_campaign text,
                                             p_ref text, p_device text, p_country text, p_visitor text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not consume_rate_limit('pv:' || p_visitor, 300, 3600) then return; end if;
  insert into page_views (path, landing, source, medium, campaign, referrer_host, device, country, visitor)
  values (left(p_path, 200), p_landing, left(p_source, 40), left(p_medium, 20), left(nullif(p_campaign, ''), 80),
          left(nullif(p_ref, ''), 120), left(p_device, 10), left(nullif(p_country, ''), 2), left(p_visitor, 64));
end $$;

-- Staff traffic report for the last p_days days (Pakistan time).
create or replace function public.admin_traffic(p_days int) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_from timestamptz := date_trunc('day', now() at time zone 'Asia/Karachi') at time zone 'Asia/Karachi'
                        - make_interval(days => greatest(least(coalesce(p_days, 30), 365), 1) - 1);
  v jsonb;
begin
  with pv as (select * from page_views where at >= v_from),
  land as (select distinct on (visitor, (at at time zone 'Asia/Karachi')::date) visitor, at, source, medium, campaign, device, country
             from pv where landing order by visitor, (at at time zone 'Asia/Karachi')::date, at),
  inv as (select p.user_id, p.created_at, coalesce(p.signup_source, 'Unknown') as source, p.signup_campaign as campaign
            from profiles p where p.created_at >= v_from
             and not exists (select 1 from staff_members s where s.user_id = p.user_id)
             and p.phone is distinct from '+923001234567'),
  dep as (select d.user_id, sum(d.amount) as amount from deposits d where d.status = 'paid' and d.paid_at >= v_from group by d.user_id),
  src as (
    select coalesce(l.source, i.source) as source,
           coalesce(l.visitors, 0) as visitors, coalesce(i.signups, 0) as signups,
           coalesce(i.depositors, 0) as depositors, coalesce(i.deposited, 0) as deposited
      from (select source, count(*) as visitors from land group by source) l
      full join (select inv.source, count(*) as signups, count(dep.user_id) as depositors, coalesce(sum(dep.amount), 0) as deposited
                   from inv left join dep on dep.user_id = inv.user_id group by inv.source) i on i.source = l.source)
  select jsonb_build_object(
    'days', greatest(least(coalesce(p_days, 30), 365), 1),
    'views', (select count(*) from pv),
    'visitors', (select count(*) from land),
    'signups', (select count(*) from inv),
    'depositors', (select count(*) from inv join dep using (user_id)),
    'deposited', (select coalesce(sum(amount), 0) from dep),
    'sources', coalesce((select jsonb_agg(to_jsonb(src) order by visitors desc, signups desc) from src), '[]'),
    'daily', coalesce((select jsonb_agg(jsonb_build_object('d', d, 'visitors', vis, 'views', vw, 'signups', sg) order by d) from (
        select g::date as d,
               (select count(*) from land where (land.at at time zone 'Asia/Karachi')::date = g::date) as vis,
               (select count(*) from pv where (pv.at at time zone 'Asia/Karachi')::date = g::date) as vw,
               (select count(*) from inv where (inv.created_at at time zone 'Asia/Karachi')::date = g::date) as sg
          from generate_series((v_from at time zone 'Asia/Karachi')::date, (now() at time zone 'Asia/Karachi')::date, interval '1 day') g) x), '[]'),
    'devices', coalesce((select jsonb_agg(jsonb_build_object('k', device, 'n', n) order by n desc) from (select device, count(*) n from land group by device) x), '[]'),
    'countries', coalesce((select jsonb_agg(jsonb_build_object('k', coalesce(country, '—'), 'n', n) order by n desc) from (select country, count(*) n from land group by country order by n desc limit 10) x), '[]'),
    'pages', coalesce((select jsonb_agg(jsonb_build_object('k', path, 'n', n) order by n desc) from (select path, count(*) n from pv group by path order by n desc limit 10) x), '[]'),
    'campaigns', coalesce((select jsonb_agg(jsonb_build_object('k', campaign, 's', source, 'n', n) order by n desc) from (select campaign, source, count(*) n from land where campaign is not null group by campaign, source order by n desc limit 10) x), '[]'),
    'referrers', coalesce((select jsonb_agg(jsonb_build_object('k', referrer_host, 'n', n) order by n desc) from (select referrer_host, count(*) n from pv where landing and referrer_host is not null group by referrer_host order by n desc limit 10) x), '[]')
  ) into v;
  return v;
end $$;

revoke execute on function public.track_view(text, boolean, text, text, text, text, text, text, text) from public, anon, authenticated;
revoke execute on function public.admin_traffic(int) from public, anon, authenticated;
grant execute on function public.track_view(text, boolean, text, text, text, text, text, text, text) to service_role;
grant execute on function public.admin_traffic(int) to service_role;
