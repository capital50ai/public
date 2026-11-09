-- Blog: seeded posts arrive published; publishing needs every placeholder filled and a real author;
-- the public sees published posts only; the seed never overwrites a post the owner edited.
\set ON_ERROR_STOP on
begin;
insert into auth.users (id, phone, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000f1', null, 'owner@c50.test', '{}'), ('00000000-0000-0000-0000-0000000000f2', null, 'help@c50.test', '{}');
select public.grant_staff('owner@c50.test', 'owner');
select public.grant_staff('help@c50.test', 'support');
do $$ declare o uuid := '00000000-0000-0000-0000-0000000000f1'; b text := '## Can I start with Rs 5,000?' || chr(10) || chr(10) || repeat('Yes, the minimum is Rs 5,000 per strategy. ', 10); begin
  assert (select count(*) from public.blog_posts where status = 'published' and body not like '%[OWNER%') = 3, 'seeded posts published';
  perform public.save_blog_post(o, 'invest-5000', 'How to invest Rs 5,000', 'Invest Rs 5,000', 'Five ways to invest Rs 5,000 in Pakistan, compared.', b || ' [OWNER: add a link]', 'Ayesha Khan', 'Head of research, 8 years in commodities.', false);
  begin perform public.save_blog_post(o, 'invest-5000', 'How to invest Rs 5,000', 'Invest Rs 5,000', 'Five ways to invest Rs 5,000 in Pakistan, compared.', b || ' [OWNER: add a link]', 'Ayesha Khan', 'Head of research, 8 years in commodities.', true);
    raise exception 'published with placeholder';
  exception when raise_exception then assert sqlerrm like 'Fill in every [OWNER%', sqlerrm; end;
  begin perform public.save_blog_post(o, 'invest-5000', 'How to invest Rs 5,000', 'Invest Rs 5,000', 'Five ways to invest Rs 5,000 in Pakistan, compared.', b, '', 'x', true);
    raise exception 'published without author';
  exception when raise_exception then assert sqlerrm like 'Add the author%', sqlerrm; end;
  begin perform public.save_blog_post('00000000-0000-0000-0000-0000000000f2', 'invest-5000', 't', 't', 'tt', b, 'a', 'b', false);
    raise exception 'support edited';
  exception when raise_exception then assert sqlerrm like 'Your role%', sqlerrm; end;
  assert public.save_blog_post(o, 'invest-5000', 'How to invest Rs 5,000', 'Invest Rs 5,000', 'Five ways to invest Rs 5,000 in Pakistan, compared.', b, 'Ayesha Khan', 'Head of research, 8 years in commodities.', true) = 'published';
  -- the owner edits a seeded post; re-running the seed must not undo it
  update public.blog_posts set body = body || ' Owner edit.' where slug = 'invest-in-gold-online-pakistan';
end $$;
\ir ../migrations/0014_blog_seed.sql
do $$ begin
  assert (select body like '%Owner edit.' from public.blog_posts where slug = 'invest-in-gold-online-pakistan'), 'seed overwrote an owner edit';
end $$;
set local role anon;
do $$ begin
  assert (select count(*) from public.blog_posts) = 4, 'public sees published only';
end $$;
reset role;
rollback;
\echo PHASE 11 BLOG TESTS PASSED
