-- Capital 50 AI — admin panel, part 2: per-affiliate (IB) rates, daily strategy P&L, full stats. Safe to re-run.

-- ------------------------------------------------------------- IB rates
-- Owner sets one affiliate's own fee-share and/or deposit commission (0–100%); null goes back to the default.
create or replace function public.set_affiliate_rates(p_staff uuid, p_user uuid, p_fee numeric, p_dep numeric) returns text
language plpgsql security definer set search_path = public as $$
declare v_old profiles%rowtype;
begin
  perform require_staff(p_staff, array['owner']::staff_role[]);
  if (p_fee is not null and (p_fee < 0 or p_fee > 1)) or (p_dep is not null and (p_dep < 0 or p_dep > 1)) then
    raise exception 'Rates must be between 0%% and 100%%';
  end if;
  select * into v_old from profiles where user_id = p_user for update;
  if not found then raise exception 'Investor not found'; end if;
  update profiles set aff_fee_rate = p_fee, aff_deposit_rate = p_dep where user_id = p_user;
  insert into audit_log (actor_id, actor_role, action, entity, entity_id, before, after)
  values (p_staff, 'owner', 'affiliate.rates', 'profiles', p_user::text,
          jsonb_build_object('fee', v_old.aff_fee_rate, 'deposit', v_old.aff_deposit_rate),
          jsonb_build_object('fee', p_fee, 'deposit', p_dep));
  return 'saved';
end $$;

-- ------------------------------------------------------------- daily P&L
-- Each day staff enter every strategy's month-to-date result. The latest entry becomes the month-to-date
-- figure investors see; every day is kept as history. Closing the month still uses the published figure.
create table if not exists public.strategy_daily (
  strategy_id uuid not null references public.strategies(id),
  day         date not null,
  mtd_pct     numeric(7,3) not null check (mtd_pct between -100 and 1000),
  note        text,
  entered_by  uuid references auth.users(id),
  entered_at  timestamptz not null default now(),
  primary key (strategy_id, day)
);
alter table public.strategy_daily enable row level security;
revoke all on public.strategy_daily from anon, authenticated;

create or replace function public.save_daily_pnl(p_staff uuid, p_day date, p_rows jsonb, p_note text) returns int
language plpgsql security definer set search_path = public as $$
declare
  r      jsonb;
  v_sid  uuid;
  v_n    int := 0;
  v_ym   date := date_trunc('month', p_day)::date;
  v_note text := coalesce(nullif(trim(coalesce(p_note, '')), ''), 'Daily P&L ' || to_char(p_day, 'DD Mon YYYY'));
begin
  perform require_staff(p_staff, array['owner', 'compliance']::staff_role[]);
  if p_day is null or p_day > (now() at time zone 'Asia/Karachi')::date then raise exception 'Pick today or an earlier day'; end if;
  if jsonb_typeof(p_rows) <> 'array' then raise exception 'No figures sent'; end if;
  for r in select * from jsonb_array_elements(p_rows) loop
    continue when coalesce(r->>'mtd', '') = '';
    select id into v_sid from strategies where slug = r->>'slug';
    if v_sid is null then raise exception 'Unknown strategy %', r->>'slug'; end if;
    -- set_strategy_return checks the month isn't closed, the range, the role, and writes the audit log
    perform set_strategy_return(p_staff, r->>'slug', v_ym, (r->>'mtd')::numeric, 'mtd', v_note);
    insert into strategy_daily (strategy_id, day, mtd_pct, note, entered_by)
    values (v_sid, p_day, round((r->>'mtd')::numeric, 3), v_note, p_staff)
    on conflict (strategy_id, day) do update set mtd_pct = excluded.mtd_pct, note = excluded.note,
      entered_by = excluded.entered_by, entered_at = now();
    v_n := v_n + 1;
  end loop;
  if v_n = 0 then raise exception 'Enter at least one figure'; end if;
  return v_n;
end $$;

-- ------------------------------------------------------------- stats
-- Everything on the staff Overview in one call (Pakistan days). Staff accounts and the demo account are left out.
create or replace function public.admin_stats(p_days int default 30) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_days  int := greatest(least(coalesce(p_days, 30), 365), 7);
  v_today date := (now() at time zone 'Asia/Karachi')::date;
  v_from  date := v_today - (v_days - 1);
  pk      text := 'Asia/Karachi';
  v       jsonb;
begin
  with people as (
    select p.user_id, p.created_at from profiles p
     where not exists (select 1 from staff_members s where s.user_id = p.user_id) and p.phone is distinct from '+923001234567'),
  paid as (select d.user_id, d.amount, d.method, (d.paid_at at time zone pk)::date as day from deposits d where d.status = 'paid'),
  wd as (select w.amount, (w.paid_at at time zone pk)::date as day from withdrawals w where w.status = 'paid'),
  logins as (select a.actor_id, (a.at at time zone pk)::date as day from audit_log a where a.action in ('auth.login', 'auth.login_new_device')),
  land as (select distinct visitor, (at at time zone pk)::date as day from page_views where landing),
  first_dep as (select user_id, min(day) as day from paid group by user_id),
  aum as (
    select s.slug, s.name, s.sort_order, coalesce(sum(l.amount), 0) as value, count(distinct l.user_id) filter (where l.amount is not null) as investors
      from strategies s left join holdings h on h.strategy_id = s.id left join ledger_entries l on l.holding_id = h.id
     group by s.slug, s.name, s.sort_order)
  select jsonb_build_object(
    'days', v_days,
    'deposits', jsonb_build_object(
      'today', (select coalesce(sum(amount), 0) from paid where day = v_today),
      'week',  (select coalesce(sum(amount), 0) from paid where day > v_today - 7),
      'month', (select coalesce(sum(amount), 0) from paid where day > v_today - 30),
      'all',   (select coalesce(sum(amount), 0) from paid),
      'count_all', (select count(*) from paid),
      'by_method', coalesce((select jsonb_object_agg(method, total) from (select method, sum(amount) total from paid group by method) x), '{}'::jsonb)),
    'withdrawals', jsonb_build_object(
      'week',  (select coalesce(sum(amount), 0) from wd where day > v_today - 7),
      'month', (select coalesce(sum(amount), 0) from wd where day > v_today - 30),
      'all',   (select coalesce(sum(amount), 0) from wd)),
    'people', jsonb_build_object(
      'total', (select count(*) from people),
      'today', (select count(*) from people where (created_at at time zone pk)::date = v_today),
      'week',  (select count(*) from people where (created_at at time zone pk)::date > v_today - 7),
      'month', (select count(*) from people where (created_at at time zone pk)::date > v_today - 30),
      'depositors', (select count(*) from first_dep),
      'verified', (select count(distinct k.user_id) from kyc_applications k join people p using (user_id) where k.status = 'verified')),
    'logins', jsonb_build_object(
      'today', (select count(distinct actor_id) from logins where day = v_today),
      'week',  (select count(distinct actor_id) from logins where day > v_today - 7),
      'month', (select count(distinct actor_id) from logins where day > v_today - 30)),
    'visits', jsonb_build_object(
      'today', (select count(*) from land where day = v_today),
      'week',  (select count(*) from land where day > v_today - 7),
      'month', (select count(*) from land where day > v_today - 30)),
    'funnel', jsonb_build_object(            -- last p_days days
      'visitors',   (select count(*) from land where day >= v_from),
      'signups',    (select count(*) from people where (created_at at time zone pk)::date >= v_from),
      'verified',   (select count(distinct k.user_id) from kyc_applications k join people p using (user_id)
                      where k.status = 'verified' and (p.created_at at time zone pk)::date >= v_from),
      'depositors', (select count(*) from first_dep f join people p using (user_id) where (p.created_at at time zone pk)::date >= v_from)),
    'aum', coalesce((select jsonb_agg(jsonb_build_object('slug', slug, 'name', name, 'value', value, 'investors', investors) order by sort_order) from aum), '[]'::jsonb),
    'daily', coalesce((select jsonb_agg(jsonb_build_object(
        'd', g::date,
        'deposits', (select coalesce(sum(amount), 0) from paid where day = g::date),
        'signups',  (select count(*) from people where (created_at at time zone pk)::date = g::date),
        'visitors', (select count(*) from land where day = g::date),
        'logins',   (select count(distinct actor_id) from logins where day = g::date)) order by g)
      from generate_series(v_from, v_today, interval '1 day') g), '[]'::jsonb)
  ) into v;
  return v;
end $$;

revoke execute on function public.set_affiliate_rates(uuid, uuid, numeric, numeric), public.save_daily_pnl(uuid, date, jsonb, text),
  public.admin_stats(int) from public, anon, authenticated;
grant execute on function public.set_affiliate_rates(uuid, uuid, numeric, numeric), public.save_daily_pnl(uuid, date, jsonb, text),
  public.admin_stats(int) to service_role;
