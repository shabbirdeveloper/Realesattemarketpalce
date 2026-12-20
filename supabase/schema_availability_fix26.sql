-- ============================================================
-- fix26: PROPERTY AVAILABILITY REQUESTS (e-mail to the vendor)
-- The "Check Availability" button calls the server (/api/availability-request),
-- which sends a plain-text e-mail from our Gmail account to the vendor.
-- This table is the request log; the two functions below are the ONLY way
-- to write to it (no direct insert / update for anyone):
--   begin_availability_request  → checks who is asking, rate limit, duplicates,
--                                 creates the row (status 'pending')
--   finish_availability_request → marks it 'sent' (with the SMTP message id)
--                                 or 'failed' (with the reason), once
-- Run once in the Supabase SQL Editor — safe to re-run.
-- ============================================================

create table if not exists public.availability_requests (
  id               uuid primary key default gen_random_uuid(),
  property_id      uuid not null references public.properties(id) on delete cascade,
  property_title   text not null,
  requester_id     uuid not null references auth.users(id) on delete cascade,
  requester_role   text,
  recipient_email  text,
  status           text not null default 'pending' check (status in ('pending', 'sent', 'failed')),
  smtp_message_id  text,
  failure_reason   text,
  created_at       timestamptz not null default now(),
  finished_at      timestamptz
);
create index if not exists availability_requests_user_idx on public.availability_requests (requester_id, created_at desc);
create index if not exists availability_requests_prop_idx on public.availability_requests (property_id, requester_id, created_at desc);

alter table public.availability_requests enable row level security;

-- read: your own requests; the admin reads all. No insert / update / delete policies.
drop policy if exists "read own availability requests" on public.availability_requests;
create policy "read own availability requests" on public.availability_requests
  for select to authenticated
  using (requester_id = (select auth.uid()) or (select public.is_admin()));

revoke all on public.availability_requests from anon;
revoke insert, update, delete on public.availability_requests from authenticated;
grant select on public.availability_requests to authenticated;

-- Start a request. Raises:
--   NOT_ALLOWED    caller is not an admin, approved agent or customer
--   NOT_FOUND      property missing / archived / not visible to the caller
--   DUPLICATE      same person + same property already requested in the last 24 h
--   RATE_LIMITED   more than 5 requests in 10 minutes or 30 in 24 hours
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

-- Close a request once: 'sent' (with the SMTP message id) or 'failed' (with the reason).
create or replace function public.finish_availability_request(
  p_id uuid, p_ok boolean, p_recipient text, p_message_id text, p_reason text)
returns void language plpgsql security definer
set search_path = public as $$
begin
  update public.availability_requests
     set status          = case when p_ok then 'sent' else 'failed' end,
         recipient_email = left(p_recipient, 254),
         smtp_message_id = left(p_message_id, 300),
         failure_reason  = case when p_ok then null else left(p_reason, 300) end,
         finished_at     = now()
   where id = p_id
     and requester_id = auth.uid()
     and status = 'pending'
     and created_at > now() - interval '10 minutes';
end; $$;

revoke execute on function public.begin_availability_request(uuid) from public, anon;
revoke execute on function public.finish_availability_request(uuid, boolean, text, text, text) from public, anon;
grant execute on function public.begin_availability_request(uuid) to authenticated;
grant execute on function public.finish_availability_request(uuid, boolean, text, text, text) to authenticated;

select 'fix26 applied' as status;
