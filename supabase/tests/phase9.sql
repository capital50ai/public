-- Traffic: visitors per source, sign-ups and deposits attributed to the first-touch source.
\set ON_ERROR_STOP on
begin;
select public.track_view('/', true, 'Google', 'organic', null, 'www.google.com', 'mobile', 'PK', 'v1');
select public.track_view('/auth.html', false, 'Internal', 'internal', null, null, 'mobile', 'PK', 'v1');
select public.track_view('/', true, 'Facebook', 'paid', 'launch-oct', 'm.facebook.com', 'mobile', 'PK', 'v2');
select public.track_view('/', true, 'Facebook', 'paid', 'launch-oct', 'm.facebook.com', 'desktop', 'AE', 'v3');
select public.track_view('/', true, 'Facebook', 'paid', 'launch-oct', 'm.facebook.com', 'desktop', 'AE', 'v3');  -- same visitor, same day
insert into auth.users (id, phone, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000a1', '923000000901', '{"full_name":"Ali Raza"}'),
  ('00000000-0000-0000-0000-0000000000a2', '923000000902', '{"full_name":"Sana Mir"}');
update public.profiles set signup_source = 'Facebook', signup_medium = 'paid', signup_campaign = 'launch-oct' where phone like '+92300000090%';
insert into public.deposits (id, user_id, strategy_id, amount, method, reference) select '00000000-0000-0000-0000-00000000df01', '00000000-0000-0000-0000-0000000000a1', id, 25000, 'bank', 'C50-F01' from public.strategies where slug = 'gold';
select public.credit_deposit('00000000-0000-0000-0000-00000000df01', null, 'test', 'F01');
do $$ declare j jsonb := public.admin_traffic(30); fb jsonb; begin
  assert (j->>'views')::int = 5 and (j->>'visitors')::int = 3, 'totals ' || j::text;
  select x into fb from jsonb_array_elements(j->'sources') x where x->>'source' = 'Facebook';
  assert (fb->>'visitors')::int = 2 and (fb->>'signups')::int = 2 and (fb->>'depositors')::int = 1 and (fb->>'deposited')::numeric = 25000, 'facebook ' || fb::text;
  assert (j->'campaigns'->0->>'k') = 'launch-oct' and (j->'campaigns'->0->>'n')::int = 2, 'campaigns';
  assert jsonb_array_length(j->'daily') = 30, 'daily rows';
  for i in 1..300 loop perform public.track_view('/', false, 'Direct', 'direct', null, null, 'mobile', 'PK', 'flood'); end loop;
  perform public.track_view('/', false, 'Direct', 'direct', null, null, 'mobile', 'PK', 'flood');
  assert (select count(*) from public.page_views where visitor = 'flood') = 300, 'rate limited';
end $$;
set local role authenticated;
do $$ begin
  begin perform 1 from public.page_views; raise exception 'page views readable';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
rollback;
\echo PHASE 9 TRAFFIC TESTS PASSED
