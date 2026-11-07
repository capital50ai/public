-- SMS queue: recent notifications only, alert switches respected, never handed out twice.
\set ON_ERROR_STOP on
begin;
insert into auth.users (id, phone, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000c1', '923000001001', '{"full_name":"Hamza Ali"}'),
  ('00000000-0000-0000-0000-0000000000c2', '923000001002', '{"full_name":"Nida Khan"}');
update public.profiles set prefs = '{"alerts": false}' where user_id = '00000000-0000-0000-0000-0000000000c2';
select public.notify('00000000-0000-0000-0000-0000000000c1', 'deposit', 'circle-check', 'Deposit received', 'Rs 5,000 added.', '#wallet', 'k1');
select public.notify('00000000-0000-0000-0000-0000000000c1', 'month', 'calendar', 'October 2026 results booked', 'Profit Rs 100', '#wallet', 'k2');
select public.notify('00000000-0000-0000-0000-0000000000c2', 'month', 'calendar', 'October 2026 results booked', 'Profit Rs 50', '#wallet', 'k3');
select public.notify('00000000-0000-0000-0000-0000000000c2', 'withdrawal', 'banknote', 'Withdrawal sent', 'Rs 2,000 sent.', '#wallet', 'k4');
insert into public.notifications (user_id, kind, icon, title, created_at) values ('00000000-0000-0000-0000-0000000000c1', 'deposit', 'x', 'Old news', now() - interval '3 days');
do $$ declare n int; begin
  select count(*) into n from public.claim_sms_batch(10);
  assert n = 3, 'batch ' || n;    -- c1 deposit + month, c2 withdrawal; c2 month skipped (alerts off); old one never
  assert (select sms_status from public.notifications where dedupe_key = 'k3') like 'skipped%', 'alerts off respected';
  assert (select sms_sent_at from public.notifications where title = 'Old news') is null, 'old news not sent';
  select count(*) into n from public.claim_sms_batch(10);
  assert n = 0, 'handed out twice';
  assert (select phone from public.claim_sms_batch(10) limit 1) is null, 'empty';
end $$;
rollback;
\echo PHASE 10 SMS TESTS PASSED
