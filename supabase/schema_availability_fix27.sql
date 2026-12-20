-- ============================================================
-- fix27: availability requests — failed tries (wrong Gmail password while
-- setting up) no longer use up the 5-per-10-minutes limit.
-- Run once in the Supabase SQL Editor (after fix26) — safe to re-run.
-- ============================================================

create or replace function public.begin_availability_request(p_property uuid)
returns jsonb language plpgsql security definer
set search_path = public as $$
declare
  v_uid   uuid := auth.uid();
  v_role  text;
  v_title text;
  v_id    uuid;
begin
  if v_uid is null then raise exception 'NOT_ALLOWED'; end if;

  select role into v_role from public.profiles where id = v_uid;
  if not (public.is_admin() or public.is_active_agent() or v_role = 'customer') then
    raise exception 'NOT_ALLOWED';
  end if;

  -- one request at a time per person (stops double clicks racing each other)
  perform pg_advisory_xact_lock(hashtext('availability:' || v_uid::text));

  -- the property must exist and not be archived
  select p.title into v_title
  from public.properties p
  where p.id = p_property and p.archived_at is null;
  if v_title is null then raise exception 'NOT_FOUND'; end if;

  if exists (
    select 1 from public.availability_requests r
    where r.requester_id = v_uid and r.property_id = p_property
      and r.created_at > now() - interval '24 hours'
      and (r.status = 'sent' or (r.status = 'pending' and r.created_at > now() - interval '2 minutes'))
  ) then
    raise exception 'DUPLICATE';
  end if;

  -- e-mails actually sent (or being sent): 5 per 10 minutes, 30 per day.
  -- Failed tries (e.g. wrong Gmail password while setting up) only count
  -- toward a higher cap: 20 per 10 minutes.
  if (select count(*) from public.availability_requests r
      where r.requester_id = v_uid and r.status <> 'failed' and r.created_at > now() - interval '10 minutes') >= 5
     or
     (select count(*) from public.availability_requests r
      where r.requester_id = v_uid and r.status <> 'failed' and r.created_at > now() - interval '24 hours') >= 30
     or
     (select count(*) from public.availability_requests r
      where r.requester_id = v_uid and r.created_at > now() - interval '10 minutes') >= 20 then
    raise exception 'RATE_LIMITED';
  end if;

  insert into public.availability_requests (property_id, property_title, requester_id, requester_role)
  values (p_property, v_title, v_uid, coalesce(v_role, case when public.is_active_agent() then 'agent' end))
  returning id into v_id;

  return jsonb_build_object('id', v_id, 'title', v_title);
end; $$;

revoke execute on function public.begin_availability_request(uuid) from public, anon;
grant execute on function public.begin_availability_request(uuid) to authenticated;

select 'fix27 applied' as status;
