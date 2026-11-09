-- Blog: seeded posts are drafts; publishing needs every placeholder filled and a real author; public sees published only.
\set ON_ERROR_STOP on
begin;
insert into auth.users (id, phone, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000f1', null, 'owner@c50.test', '{}'), ('00000000-0000-0000-0000-0000000000f2', null, 'help@c50.test', '{}');
select public.grant_staff('owner@c50.test', 'owner');
select public.grant_staff('help@c50.test', 'support');
do $$ declare b text; begin
  assert (select count(*) from public.blog_posts where status = 'draft') = 3, 'seeded drafts';
  select body into b from public.blog_posts where slug = 'invest-in-gold-online-pakistan';
  begin perform public.save_blog_post('00000000-0000-0000-0000-0000000000f1', 'invest-in-gold-online-pakistan', 'How to invest in gold online in Pakistan', 'Gold in Pakistan: 4 ways', 'Physical gold, PMEX, funds or a managed strategy: costs and risks compared.', b, 'Ayesha Khan', 'Head of research, 8 years in commodities.', true);
    raise exception 'published with placeholder';
  exception when raise_exception then assert sqlerrm like 'Fill in every [OWNER%', sqlerrm; end;
  b := replace(b, '[OWNER: link the Gold AI record and your licence status.]', 'See the Gold AI record on our home page.');
  begin perform public.save_blog_post('00000000-0000-0000-0000-0000000000f1', 'invest-in-gold-online-pakistan', 'How to invest in gold online in Pakistan', 'Gold in Pakistan: 4 ways', 'Physical gold, PMEX, funds or a managed strategy: costs and risks compared.', b, '[OWNER: author name]', 'x', true);
    raise exception 'published without author';
  exception when raise_exception then assert sqlerrm like 'Fill in every%' or sqlerrm like 'Add the author%', sqlerrm; end;
  begin perform public.save_blog_post('00000000-0000-0000-0000-0000000000f2', 'invest-in-gold-online-pakistan', 't', 't', 'tt', b, 'a', 'b', false);
    raise exception 'support edited';
  exception when raise_exception then assert sqlerrm like 'Your role%', sqlerrm; end;
  assert public.save_blog_post('00000000-0000-0000-0000-0000000000f1', 'invest-in-gold-online-pakistan', 'How to invest in gold online in Pakistan', 'Gold in Pakistan: 4 ways', 'Physical gold, PMEX, funds or a managed strategy: costs and risks compared.', b, 'Ayesha Khan', 'Head of research, 8 years in commodities.', true) = 'published';
  assert (select published_at is not null from public.blog_posts where slug = 'invest-in-gold-online-pakistan'), 'published_at';
end $$;
set local role anon;
do $$ begin
  assert (select count(*) from public.blog_posts) = 1, 'public sees published only';
end $$;
reset role;
rollback;
\echo PHASE 11 BLOG TESTS PASSED
