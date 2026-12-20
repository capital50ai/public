-- Email-only accounts: invite codes still credit the inviter (self-referral still blocked); policies publish.
\set ON_ERROR_STOP on
begin;
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000e1', 'sara@c50.test', '{"full_name":"Sara Malik","email":"sara@c50.test"}');
update public.profiles set referral_code = 'SARA01' where user_id = '00000000-0000-0000-0000-0000000000e1';
insert into public.affiliate_codes values ('SARA01', '00000000-0000-0000-0000-0000000000e1');
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000e2', 'omar@c50.test', '{"full_name":"Omar Khan","email":"omar@c50.test","ref":"SARA01"}');
do $$ begin
  assert (select referred_by from public.profiles where user_id = '00000000-0000-0000-0000-0000000000e2')
       = (select id from public.profiles where user_id = '00000000-0000-0000-0000-0000000000e1'), 'email invite not credited';
  assert (select phone from public.profiles where user_id = '00000000-0000-0000-0000-0000000000e2') is null, 'no phone needed';
end $$;
rollback;

-- the publish step keeps a policy the owner already published, and publishes the rest
begin;
update public.app_settings set value = '{}' where key = 'policies';
update public.app_settings set value = jsonb_build_object('terms', jsonb_build_object('text', 'Owner terms', 'published', true, 'at', '1 Dec 2026')) where key = 'policies';
\ir ../migrations/0016_policies_publish.sql
do $$ declare v jsonb := (select value from public.app_settings where key = 'policies'); begin
  assert v->'terms'->>'text' = 'Owner terms', 'owner policy overwritten';
  assert (select count(*) from jsonb_each(v) e where (e.value->>'published')::boolean) = 10, 'published ' || (select count(*) from jsonb_each(v));
  assert v->'custody'->>'text' like 'Investor money is held in a private pooled account%', 'custody text';
  assert v::text not like '%mompiche%' and v::text not like '%San Antonio%', 'private address leaked';
end $$;
rollback;
\echo PHASE 12 EMAIL + POLICY TESTS PASSED
