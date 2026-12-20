-- Per-affiliate (IB) rates, daily strategy P&L, staff stats.
\set ON_ERROR_STOP on
begin;
insert into auth.users (id, phone, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000f1', null, 'owner@c50.test', '{}'),
  ('00000000-0000-0000-0000-0000000000f2', null, 'help@c50.test', '{}'),
  ('00000000-0000-0000-0000-0000000000a1', null, 'ib@c50.test', '{"full_name":"Bilal Ib","email":"ib@c50.test"}');
select public.grant_staff('owner@c50.test', 'owner');
select public.grant_staff('help@c50.test', 'support');
update public.profiles set referral_code = 'BILAL1' where user_id = '00000000-0000-0000-0000-0000000000a1';
insert into public.affiliate_codes values ('BILAL1', '00000000-0000-0000-0000-0000000000a1');
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000a2', 'm1@c50.test', '{"full_name":"Member One","email":"m1@c50.test","ref":"BILAL1"}');
insert into public.deposits (id, user_id, strategy_id, amount, method, reference) select '00000000-0000-0000-0000-00000000d101', '00000000-0000-0000-0000-0000000000a2', id, 20000, 'usdt', 'C50-IB1' from public.strategies where slug = 'gold';
do $$ declare o uuid := '00000000-0000-0000-0000-0000000000f1'; ib uuid := '00000000-0000-0000-0000-0000000000a1'; begin
  -- default deposit rate is 0; this IB gets 50% on deposits and 30% fee share
  assert public.aff_dep_rate(ib) = 0, 'default 0';
  begin perform public.set_affiliate_rates('00000000-0000-0000-0000-0000000000f2', ib, 0.3, 0.5); raise exception 'support set rates';
  exception when raise_exception then assert sqlerrm like 'Your role%', sqlerrm; end;
  begin perform public.set_affiliate_rates(o, ib, 0.3, 1.5); raise exception 'over 100%%';
  exception when raise_exception then assert sqlerrm like 'Rates must be between%', sqlerrm; end;
  perform public.set_affiliate_rates(o, ib, 0.3, 0.5);
  assert public.aff_fee_rate(ib) = 0.3 and public.aff_dep_rate(ib) = 0.5, 'override';
  perform public.credit_deposit('00000000-0000-0000-0000-00000000d101', null, 'test', 'IB1');
  assert (select commission_amount from public.affiliate_commissions where source_id = '00000000-0000-0000-0000-00000000d101') = 10000, '50% of 20,000';
  assert (public.affiliate_summary(ib)->'rates'->>'dep')::numeric = 0.5, 'summary shows own rate';
  -- back to default
  perform public.set_affiliate_rates(o, ib, null, null);
  assert public.aff_dep_rate(ib) = 0 and public.aff_fee_rate(ib) = 0.15, 'default again';
  -- company-wide deposit commission can now go up to 100%
  perform public.set_setting(o, 'affiliate_deposit_rate', '1');
  assert public.aff_dep_rate(ib) = 1, '100% allowed';
end $$;

-- daily P&L: owner enters month-to-date figures; they become the MTD return and are kept per day
do $$ declare o uuid := '00000000-0000-0000-0000-0000000000f1'; today date := (now() at time zone 'Asia/Karachi')::date; begin
  assert public.save_daily_pnl(o, today, '[{"slug":"gold","mtd":"6.5"},{"slug":"crypto","mtd":"-2"},{"slug":"ecom","mtd":""}]', null) = 2, 'saved two';
  assert (select return_pct from public.strategy_returns r join public.strategies s on s.id = r.strategy_id
           where s.slug = 'gold' and r.ym = date_trunc('month', today)::date and r.status = 'mtd') = 6.5, 'mtd updated';
  perform public.save_daily_pnl(o, today, '[{"slug":"gold","mtd":"7"}]', 'Broker statement');
  assert (select mtd_pct from public.strategy_daily d join public.strategies s on s.id = d.strategy_id where s.slug = 'gold' and d.day = today) = 7, 'same day updated';
  begin perform public.save_daily_pnl('00000000-0000-0000-0000-0000000000f2', today, '[{"slug":"gold","mtd":"1"}]', null); raise exception 'support saved';
  exception when raise_exception then assert sqlerrm like 'Your role%', sqlerrm; end;
  begin perform public.save_daily_pnl(o, today + 1, '[{"slug":"gold","mtd":"1"}]', null); raise exception 'future day';
  exception when raise_exception then assert sqlerrm like 'Pick today%', sqlerrm; end;
  perform public.close_month('2026-09-01');
  begin perform public.save_daily_pnl(o, '2026-09-15', '[{"slug":"gold","mtd":"1"}]', null); raise exception 'closed month';
  exception when raise_exception then assert sqlerrm like '%already closed%', sqlerrm; end;
end $$;

-- stats
do $$ declare j jsonb := public.admin_stats(30); begin
  assert (j->'deposits'->>'all')::numeric = 20000 and (j->'deposits'->'by_method'->>'usdt')::numeric = 20000, 'deposits ' || (j->'deposits')::text;
  assert (j->'people'->>'total')::int = 2 and (j->'people'->>'depositors')::int = 1, 'people ' || (j->'people')::text;
  assert jsonb_array_length(j->'daily') = 30 and jsonb_array_length(j->'aum') = 6, 'series';
end $$;
rollback;
\echo PHASE 13 IB RATES + DAILY PNL + STATS TESTS PASSED
