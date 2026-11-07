-- Capital 50 AI — SMS copies of notifications (sent by the server through Twilio). Safe to re-run.
alter table public.notifications add column if not exists sms_status text;  -- sent | failed: ... | skipped: ...

-- Hands the sender a batch of notifications to text, and marks them taken so two senders never text
-- the same one. Only notifications from the last 24 hours are sent (switching SMS on never texts old
-- news). The investor's alert switches apply: Monthly result alerts (alerts), Affiliate alerts (affal).
create or replace function public.claim_sms_batch(p_limit int) returns table (id uuid, phone text, title text, body text)
language plpgsql security definer set search_path = public as $$
begin
  -- not wanted: mark skipped so they are never picked up again
  update notifications n set sms_sent_at = now(), sms_status = 'skipped: alerts off or no phone'
    from profiles p
   where p.user_id = n.user_id and n.sms_sent_at is null and n.created_at > now() - interval '24 hours'
     and (p.phone is null
          or (n.kind = 'month' and coalesce((p.prefs->>'alerts')::boolean, true) = false)
          or (n.kind = 'affiliate' and coalesce((p.prefs->>'affal')::boolean, true) = false)
          or (n.kind = 'affiliate' and n.dedupe_key like 'member:%'));   -- new-member notes stay in-app only
  return query
  with picked as (
    select n.id from notifications n
     where n.sms_sent_at is null and n.created_at > now() - interval '24 hours'
     order by n.created_at
     limit greatest(1, least(coalesce(p_limit, 20), 100))
     for update skip locked
  )
  update notifications n set sms_sent_at = now(), sms_status = 'sending'
    from picked, profiles p
   where n.id = picked.id and p.user_id = n.user_id
  returning n.id, p.phone, n.title, n.body;
end $$;

create or replace function public.sms_result(p_id uuid, p_status text) returns void
language sql security definer set search_path = public as $$
  update notifications set sms_status = left(p_status, 200) where id = p_id
$$;

-- How many are waiting (for the staff overview).
create or replace function public.sms_queued() returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int from notifications where sms_sent_at is null and created_at > now() - interval '24 hours'
$$;

revoke execute on function public.claim_sms_batch(int), public.sms_result(uuid, text), public.sms_queued() from public, anon, authenticated;
grant execute on function public.claim_sms_batch(int), public.sms_result(uuid, text), public.sms_queued() to service_role;
