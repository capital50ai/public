-- Capital 50 AI — blog / guides (SEO + AI-search). Safe to re-run.
-- Posts are written in Markdown and edited by the owner at /admin/blog. A post can't be published
-- while any [OWNER: ...] placeholder is left, and needs a real author name and bio.

create table if not exists public.blog_posts (
  slug             text primary key check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) <= 80),
  title            text not null check (length(title) between 5 and 120),
  meta_title       text not null check (length(meta_title) between 5 and 70),
  meta_description text not null check (length(meta_description) between 20 and 170),
  body             text not null default '',
  author_name      text not null default '',
  author_bio       text not null default '',
  status           text not null default 'draft' check (status in ('draft', 'published')),
  published_at     timestamptz,
  content_updated_at timestamptz,          -- shown as "Updated"; only moves when the text changes
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
drop trigger if exists blog_posts_updated on public.blog_posts;
create trigger blog_posts_updated before update on public.blog_posts for each row execute function public.set_updated_at();

alter table public.blog_posts enable row level security;
drop policy if exists blog_posts_public on public.blog_posts;
create policy blog_posts_public on public.blog_posts for select to anon, authenticated using (status = 'published');
revoke insert, update, delete on public.blog_posts from anon, authenticated;

create or replace function public.save_blog_post(p_staff uuid, p_slug text, p_title text, p_meta_title text, p_meta_description text,
                                                 p_body text, p_author_name text, p_author_bio text, p_publish boolean) returns text
language plpgsql security definer set search_path = public as $$
declare
  v_old blog_posts%rowtype;
  v_all text := concat_ws(' ', p_title, p_meta_title, p_meta_description, p_body, p_author_name, p_author_bio);
begin
  perform require_staff(p_staff, array['owner']::staff_role[]);
  if length(coalesce(p_body, '')) > 60000 then raise exception 'The post is too long (60,000 characters max)'; end if;
  if p_publish then
    if v_all ~ '\[OWNER' then raise exception 'Fill in every [OWNER: ...] placeholder before publishing'; end if;
    if length(trim(coalesce(p_author_name, ''))) < 3 or length(trim(coalesce(p_author_bio, ''))) < 20 then
      raise exception 'Add the author''s name and a short real bio before publishing';
    end if;
    if length(trim(coalesce(p_body, ''))) < 300 then raise exception 'The post is too short to publish'; end if;
  end if;
  select * into v_old from blog_posts where slug = p_slug for update;
  insert into blog_posts (slug, title, meta_title, meta_description, body, author_name, author_bio, status, published_at, content_updated_at)
  values (p_slug, trim(p_title), trim(p_meta_title), trim(p_meta_description), trim(p_body), trim(p_author_name), trim(p_author_bio),
          case when p_publish then 'published' else 'draft' end, case when p_publish then now() end, now())
  on conflict (slug) do update set
    title = excluded.title, meta_title = excluded.meta_title, meta_description = excluded.meta_description, body = excluded.body,
    author_name = excluded.author_name, author_bio = excluded.author_bio, status = excluded.status,
    published_at = case when p_publish then coalesce(blog_posts.published_at, now()) else blog_posts.published_at end,
    content_updated_at = case when blog_posts.body is distinct from excluded.body or blog_posts.title is distinct from excluded.title
                              then now() else blog_posts.content_updated_at end;
  insert into audit_log (actor_id, actor_role, action, entity, entity_id, before, after)
  values (p_staff, 'owner', 'blog.' || case when p_publish then 'publish' else 'save' end, 'blog_posts', p_slug,
          case when v_old.slug is not null then jsonb_build_object('status', v_old.status, 'length', length(v_old.body)) end,
          jsonb_build_object('status', case when p_publish then 'published' else 'draft' end, 'length', length(trim(p_body))));
  return case when p_publish then 'published' else 'draft' end;
end $$;

revoke execute on function public.save_blog_post(uuid, text, text, text, text, text, text, text, boolean) from public, anon, authenticated;
grant execute on function public.save_blog_post(uuid, text, text, text, text, text, text, text, boolean) to service_role;
