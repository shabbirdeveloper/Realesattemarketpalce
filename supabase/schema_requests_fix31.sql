-- ============================================================
-- fix31: BOOKING REQUESTS → VENDOR E-MAIL → REPLY → TIMED OFFER (client, 26 Dec 2026)
--
--   agent submits a request  → event 'booking.request.created'  → worker e-mails the vendor
--   vendor replies           → event 'vendor.email.received'    → reply is read and classified
--   clear yes                → time-limited offer to the agent   (or "review" for the admin)
--   clear no                 → 'unavailable'
--   agent accepts in time    → the dates are reserved in the booking calendar (no double booking)
--   nobody accepts           → 'expired'
--
-- Every status change happens here, in the database, never in the browser.
-- The mail worker does NOT use the service_role key: it calls the worker_* functions with its
-- own secret (only its SHA-256 is stored) and can do nothing else.
-- Needs: schema_booking.sql … fix18. Run once in the SQL Editor — safe to re-run.
-- Creates new tables only; changes no existing data.
-- After it: set the worker secret, see docs/BOOKING_WORKFLOW.md.
-- ============================================================
create extension if not exists pgcrypto with schema extensions;

-- ---------- tables ----------
create table if not exists public.booking_requests (
  id               uuid primary key default gen_random_uuid(),
  reference        text not null unique,
  agent_id         uuid not null references public.agents(id) on delete restrict,
  delegation_id    uuid references public.delegations(id) on delete set null,
  property_id      uuid not null references public.properties(id) on delete restrict,
  property_title   text not null,
  check_in         date not null,
  check_out        date not null,
  guests           int check (guests is null or guests between 1 and 5000),
  note             text not null default '' check (length(note) <= 1000),
  status           text not null default 'pending' check (status in
                     ('pending', 'awaiting_vendor', 'review', 'offered', 'accepted', 'declined', 'expired', 'unavailable', 'cancelled')),
  price_minor      bigint check (price_minor is null or price_minor > 0),
  deposit_minor    bigint check (deposit_minor is null or deposit_minor >= 0),
  conditions       text not null default '' check (length(conditions) <= 2000),
  vendor_summary   text not null default '' check (length(vendor_summary) <= 1000),
  review_reason    text not null default '' check (length(review_reason) <= 300),
  offered_at       timestamptz,
  offer_expires_at timestamptz,
  decided_at       timestamptz,
  reservation_id   uuid references public.unit_reservations(id) on delete set null,
  created_by       uuid default auth.uid(),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  check (check_out > check_in),
  check (status <> 'offered' or (offer_expires_at is not null and price_minor is not null))
);
create index if not exists breq_agent_idx on public.booking_requests (agent_id, created_at desc);
create index if not exists breq_prop_idx on public.booking_requests (property_id, status);
create index if not exists breq_exp_idx on public.booking_requests (offer_expires_at) where status = 'offered';

-- what happened, for the timeline (agent and admin)
create table if not exists public.booking_request_log (
  id         bigint generated always as identity primary key,
  request_id uuid not null references public.booking_requests(id) on delete cascade,
  status     text not null,
  text       text not null check (length(text) <= 500),
  actor      uuid,
  created_at timestamptz not null default now()
);
create index if not exists breqlog_idx on public.booking_request_log (request_id, id);

-- e-mails to and from the vendor (admin only)
create table if not exists public.vendor_messages (
  id          uuid primary key default gen_random_uuid(),
  request_id  uuid not null references public.booking_requests(id) on delete cascade,
  direction   text not null check (direction in ('out', 'in')),
  message_id  text not null unique,
  thread_ref  text,
  address     text,
  subject     text,
  body        text,
  trusted     boolean not null default true,   -- 'in': came from the address we wrote to
  analysis    jsonb,
  created_at  timestamptz not null default now()
);
create index if not exists vmsg_req_idx on public.vendor_messages (request_id, created_at);

-- durable queue (outbox): written in the same transaction as the change itself
create table if not exists public.system_events (
  id          uuid primary key default gen_random_uuid(),
  type        text not null,
  entity      text not null,
  entity_id   uuid not null,
  payload     jsonb not null default '{}',
  dedupe_key  text not null unique,
  status      text not null default 'pending' check (status in ('pending', 'processing', 'done', 'failed')),
  attempts    int not null default 0,
  next_run_at timestamptz not null default now(),
  locked_at   timestamptz,
  last_error  text,
  result      text,
  created_at  timestamptz not null default now(),
  finished_at timestamptz
);
create index if not exists sysev_queue_idx on public.system_events (next_run_at) where status in ('pending', 'processing');

create table if not exists public.ai_usage (
  id         bigint generated always as identity primary key,
  module     text not null,
  provider   text not null,
  model      text not null,
  mode       text not null default 'autonomous' check (mode in ('interactive', 'autonomous')),
  ok         boolean not null,
  tokens_in  int not null default 0,
  tokens_out int not null default 0,
  ms         int not null default 0,
  error      text,
  entity_id  uuid,
  created_at timestamptz not null default now()
);

-- offer time per agent (admin only: agents cannot change it)
create table if not exists public.agent_offer_settings (
  agent_id    uuid primary key references public.agents(id) on delete cascade,
  offer_hours int not null check (offer_hours between 1 and 2160),
  updated_at  timestamptz not null default now()
);
create table if not exists public.worker_secret (
  id int primary key default 1 check (id = 1), hash text not null, updated_at timestamptz not null default now()
);

insert into public.app_settings (key, value) values
  ('offer_hours', '48'),            -- default time to accept an offer
  ('offer_mode', 'auto'),           -- auto: a clear vendor "yes" becomes an offer by itself · manual: the admin makes every offer
  ('request_needs_approval', 'on')  -- a booking request needs an approved proposal
on conflict (key) do nothing;

-- ---------- rights ----------
alter table public.booking_requests     enable row level security;
alter table public.booking_request_log  enable row level security;
alter table public.vendor_messages      enable row level security;
alter table public.system_events        enable row level security;
alter table public.ai_usage             enable row level security;
alter table public.agent_offer_settings enable row level security;
alter table public.worker_secret        enable row level security; -- no policy: nobody reads it

drop policy if exists "read own requests" on public.booking_requests;
create policy "read own requests" on public.booking_requests for select to authenticated
  using ((select public.is_admin()) or agent_id = (select public.current_agent_id()));
drop policy if exists "read own request log" on public.booking_request_log;
create policy "read own request log" on public.booking_request_log for select to authenticated
  using (request_id in (select id from public.booking_requests));
drop policy if exists "admin reads vendor mail" on public.vendor_messages;
create policy "admin reads vendor mail" on public.vendor_messages for select to authenticated using ((select public.is_admin()));
drop policy if exists "admin reads events" on public.system_events;
create policy "admin reads events" on public.system_events for select to authenticated using ((select public.is_admin()));
drop policy if exists "admin reads ai usage" on public.ai_usage;
create policy "admin reads ai usage" on public.ai_usage for select to authenticated using ((select public.is_admin()));
drop policy if exists "admin offer settings" on public.agent_offer_settings;
create policy "admin offer settings" on public.agent_offer_settings for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

revoke all on public.booking_requests, public.booking_request_log, public.vendor_messages, public.system_events, public.ai_usage, public.agent_offer_settings, public.worker_secret from anon, public, authenticated;
grant select on public.booking_requests, public.booking_request_log, public.vendor_messages, public.system_events, public.ai_usage to authenticated;
grant select, insert, update, delete on public.agent_offer_settings to authenticated;

-- ---------- helpers (internal) ----------
create or replace function public.emit_event(p_type text, p_entity text, p_id uuid, p_dedupe text, p_payload jsonb default '{}')
returns uuid language sql security definer set search_path = public as $$
  insert into public.system_events (type, entity, entity_id, payload, dedupe_key)
  values (p_type, p_entity, p_id, coalesce(p_payload, '{}'), p_dedupe)
  on conflict (dedupe_key) do nothing returning id;
$$;

/* The only place that changes a status: allowed moves, timeline, audit log, bell. */
create or replace function public.move_request(p_id uuid, p_to text, p_text text, p_tell text default 'agent')
returns void language plpgsql security definer set search_path = public as $$
declare r record; v_user uuid;
begin
  select * into r from public.booking_requests where id = p_id for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if r.status <> p_to and not (case r.status
      when 'pending'         then p_to in ('awaiting_vendor', 'review', 'offered', 'unavailable', 'cancelled')
      when 'awaiting_vendor' then p_to in ('review', 'offered', 'unavailable', 'cancelled')
      when 'review'          then p_to in ('awaiting_vendor', 'offered', 'unavailable', 'cancelled')
      when 'offered'         then p_to in ('accepted', 'declined', 'expired', 'unavailable', 'cancelled')
      when 'accepted'        then p_to in ('cancelled')
      when 'expired'         then p_to in ('offered', 'cancelled')          -- the admin may offer it again
      when 'unavailable'     then p_to in ('offered', 'cancelled')
      else false end) then
    raise exception 'BAD_STATUS: % to %', r.status, p_to;
  end if;
  update public.booking_requests set status = p_to, updated_at = now(),
         decided_at = case when p_to in ('accepted', 'declined', 'expired', 'unavailable', 'cancelled') then now() end
   where id = p_id;
  insert into public.booking_request_log (request_id, status, text, actor) values (p_id, p_to, left(p_text, 500), auth.uid());
  insert into public.audit_logs (actor, action, entity, entity_id, detail)
  values (auth.uid(), 'booking_request.' || p_to, 'booking_request', p_id::text, jsonb_build_object('reference', r.reference, 'from', r.status, 'text', left(p_text, 300)));
  if p_tell in ('agent', 'both') then
    select user_id into v_user from public.agents where id = r.agent_id;
    if v_user is not null then perform public.notify(v_user, null, r.property_title || ': ' || left(p_text, 120), r.reference, '/agent/bookings'); end if;
  end if;
  if p_tell in ('admin', 'both') then
    perform public.notify(null, 'admins', r.property_title || ': ' || left(p_text, 120), r.reference, '/admin/booking-requests');
  end if;
end $$;

-- hours to accept for this agent: own setting, else the default
create or replace function public.offer_hours_for(p_agent uuid)
returns int language sql stable security definer set search_path = public as $$
  select least(2160, greatest(1, coalesce(
    (select offer_hours from public.agent_offer_settings where agent_id = p_agent),
    (select case when value ~ '^\d{1,4}$' then value::int end from public.app_settings where key = 'offer_hours'), 48)));
$$;

-- is the property free on these dates in the booking calendar? (accepted requests are in it too)
create or replace function public.request_dates_free(p_property uuid, p_in date, p_out date)
returns boolean language sql stable security definer set search_path = public as $$
  select not exists (select 1 from public.inventory_groups g where g.property_id = p_property and g.active)
      or exists (select 1 from public.inventory_groups g where g.property_id = p_property and g.active and public.group_availability(g.id, p_in, p_out) > 0);
$$;

/* our own price for these nights, from the listing (the list price is for the 7 nights of the WEF week) */
create or replace function public.list_price_minor(p_property uuid, p_in date, p_out date)
returns bigint language sql stable security definer set search_path = public as $$
  select case when p.numeric_price > 0 then round(p.numeric_price::numeric * 100 / 7 * (p_out - p_in))::bigint end
  from public.properties p where p.id = p_property;
$$;

create or replace function public.make_offer(p_id uuid, p_price bigint, p_deposit bigint, p_conditions text, p_hours int, p_text text)
returns void language plpgsql security definer set search_path = public as $$
declare r record; h int;
begin
  select * into r from public.booking_requests where id = p_id for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if coalesce(p_price, 0) <= 0 or coalesce(p_deposit, 0) < 0 then raise exception 'BAD_PRICE'; end if;
  if r.check_in <= current_date then raise exception 'BAD_DATES'; end if;
  if not public.request_dates_free(r.property_id, r.check_in, r.check_out) then raise exception 'TAKEN'; end if;
  h := least(2160, greatest(1, coalesce(p_hours, public.offer_hours_for(r.agent_id))));
  update public.booking_requests set price_minor = p_price, deposit_minor = coalesce(p_deposit, round(p_price * 0.1)::bigint), conditions = left(coalesce(p_conditions, ''), 2000),
         offered_at = now(), offer_expires_at = least(now() + make_interval(hours => h), r.check_in::timestamptz), review_reason = '' where id = p_id;
  perform public.move_request(p_id, 'offered', p_text, 'agent');
  perform public.emit_event('booking.offer.created', 'booking_request', p_id, 'offer:' || p_id || ':' || gen_random_uuid());
end $$;

-- ---------- agent ----------
/* One request per property and dates. Errors: NOT_ALLOWED NOT_FOUND BAD_DATES NOT_APPROVED DUPLICATE TAKEN RATE_LIMITED */
create or replace function public.create_booking_request(p_property uuid, p_in date, p_out date, p_guests int default null, p_note text default '', p_delegation uuid default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_agent uuid := public.current_agent_id(); v_title text; v_prop text; v_id uuid; v_ref text;
begin
  if v_agent is null or not public.is_active_agent() then raise exception 'NOT_ALLOWED'; end if;
  if p_in is null or p_out is null or p_out <= p_in or p_in <= current_date or p_out - p_in > 90 then raise exception 'BAD_DATES'; end if;
  select p.title into v_title from public.properties p
   where p.id = p_property and p.archived_at is null and coalesce(p.visible_agents, true) and public.can_see_property(p.id);
  if v_title is null then raise exception 'NOT_FOUND'; end if;

  if p_delegation is not null then
    select d.proposal_status into v_prop from public.delegations d where d.id = p_delegation and d.agent_id = v_agent;
    if not found then raise exception 'NOT_ALLOWED'; end if;
  end if;
  if coalesce((select value from public.app_settings where key = 'request_needs_approval'), 'on') <> 'off' then
    if v_prop is distinct from 'approved'
       or not exists (select 1 from public.delegation_items i where i.delegation_id = p_delegation and i.property_id = p_property and i.status in ('selected', 'booked')) then
      raise exception 'NOT_APPROVED';
    end if;
  end if;

  perform pg_advisory_xact_lock(hashtext('breq:' || v_agent::text)); -- double clicks
  if exists (select 1 from public.booking_requests r where r.agent_id = v_agent and r.property_id = p_property
             and r.status in ('pending', 'awaiting_vendor', 'review', 'offered', 'accepted') and daterange(r.check_in, r.check_out) && daterange(p_in, p_out)) then
    raise exception 'DUPLICATE';
  end if;
  if not public.request_dates_free(p_property, p_in, p_out) then raise exception 'TAKEN'; end if;
  if (select count(*) from public.booking_requests r where r.agent_id = v_agent and r.created_at > now() - interval '1 hour') >= 40 then raise exception 'RATE_LIMITED'; end if;

  v_ref := 'BR-' || to_char(now(), 'YYMMDD') || '-' || upper(substr(md5(gen_random_uuid()::text), 1, 5));
  insert into public.booking_requests (reference, agent_id, delegation_id, property_id, property_title, check_in, check_out, guests, note)
  values (v_ref, v_agent, p_delegation, p_property, v_title, p_in, p_out, p_guests, left(coalesce(p_note, ''), 1000)) returning id into v_id;
  insert into public.booking_request_log (request_id, status, text, actor) values (v_id, 'pending', 'Request submitted', auth.uid());
  insert into public.audit_logs (actor, action, entity, entity_id, detail) values (auth.uid(), 'booking_request.created', 'booking_request', v_id::text, jsonb_build_object('reference', v_ref));
  perform public.emit_event('booking.request.created', 'booking_request', v_id, 'request:' || v_id);
  return jsonb_build_object('id', v_id, 'reference', v_ref);
end $$;

/* Accept or reject → 'accepted' | 'declined' | 'expired'. The deadline is checked with the clock of the database. Errors: NOT_ALLOWED NOT_OPEN TAKEN */
create or replace function public.respond_offer(p_request uuid, p_accept boolean)
returns text language plpgsql security definer set search_path = public as $$
declare r record; x record; g uuid; u uuid; v_res uuid;
begin
  select * into r from public.booking_requests where id = p_request and agent_id = public.current_agent_id() and public.is_active_agent() for update;
  if not found then raise exception 'NOT_ALLOWED'; end if;
  if r.status = 'expired' or (r.status = 'offered' and r.offer_expires_at <= now()) then
    if r.status = 'offered' then perform public.move_request(p_request, 'expired', 'The offer has expired', 'both'); end if;
    return 'expired';                                  -- returned, not raised, so the new status is kept
  end if;
  if r.status <> 'offered' then raise exception 'NOT_OPEN'; end if;
  if not p_accept then
    perform public.move_request(p_request, 'declined', 'The agent rejected the offer', 'admin');
    return 'declined';
  end if;

  -- reserve in the booking calendar: "no_overlap" makes a double booking impossible, also when two people accept at once
  perform pg_advisory_xact_lock(hashtext('prop:' || r.property_id::text));
  if not exists (select 1 from public.inventory_groups where property_id = r.property_id and active) then
    insert into public.inventory_groups (property_id, name, unit_type, quantity, capacity)
    select r.property_id, 'Entire Property', 'unit', 1, coalesce(nullif(p.max_guests, 0), greatest(coalesce(p.bedrooms, 1) * 2, 2)) from public.properties p where p.id = r.property_id returning id into g;
  end if;
  select uu.id into u from public.inventory_units uu join public.inventory_groups gg on gg.id = uu.group_id
   where gg.property_id = r.property_id and gg.active and uu.active
     and not exists (select 1 from public.unit_reservations y where y.unit_id = uu.id and y.stay && daterange(r.check_in, r.check_out, '[)'))
   order by gg.created_at, uu.unit_no limit 1 for update of uu;
  if u is null then raise exception 'TAKEN'; end if;
  begin
    insert into public.unit_reservations (unit_id, kind, stay, note) values (u, 'block', daterange(r.check_in, r.check_out, '[)'), 'Reserved ' || r.reference) returning id into v_res;
  exception when exclusion_violation then raise exception 'TAKEN';
  end;
  update public.booking_requests set reservation_id = v_res where id = p_request;
  perform public.move_request(p_request, 'accepted', 'Offer accepted. The dates are reserved', 'both');
  perform public.emit_event('booking.offer.accepted', 'booking_request', p_request, 'accepted:' || p_request);

  -- nobody else can get these dates any more
  if not public.request_dates_free(r.property_id, r.check_in, r.check_out) then
    for x in select id from public.booking_requests o where o.property_id = r.property_id and o.id <> p_request
             and o.status in ('pending', 'awaiting_vendor', 'review', 'offered') and daterange(o.check_in, o.check_out) && daterange(r.check_in, r.check_out) loop
      perform public.move_request(x.id, 'unavailable', 'Taken by another reservation', 'agent');
    end loop;
  end if;
  return 'accepted';
end $$;

create or replace function public.cancel_booking_request(p_request uuid, p_reason text default '')
returns void language plpgsql security definer set search_path = public as $$
declare r record;
begin
  select * into r from public.booking_requests where id = p_request for update;
  if not found or not (public.is_admin() or r.agent_id = public.current_agent_id()) then raise exception 'NOT_ALLOWED'; end if;
  if r.status = 'accepted' and not public.is_admin() then raise exception 'ASK_ADMIN'; end if; -- a reservation is only released by the admin
  perform public.move_request(p_request, 'cancelled', 'Cancelled' || case when trim(coalesce(p_reason, '')) <> '' then ': ' || trim(p_reason) else '' end, 'both');
  if r.reservation_id is not null then
    update public.booking_requests set reservation_id = null where id = p_request;
    delete from public.unit_reservations where id = r.reservation_id;
  end if;
end $$;

/* Late offers → expired. Runs every minute (pg_cron) and is also checked whenever somebody answers. */
create or replace function public.expire_offers()
returns int language plpgsql security definer set search_path = public as $$
declare x record; n int := 0;
begin
  for x in select id from public.booking_requests where status = 'offered' and offer_expires_at <= now() order by offer_expires_at limit 200 for update skip locked loop
    perform public.move_request(x.id, 'expired', 'The offer has expired', 'both');
    perform public.emit_event('booking.offer.expired', 'booking_request', x.id, 'expired:' || x.id || ':' || gen_random_uuid());
    n := n + 1;
  end loop;
  return n;
end $$;

-- ---------- admin ----------
create or replace function public.admin_make_offer(p_request uuid, p_price_minor bigint, p_deposit_minor bigint default null, p_conditions text default '', p_hours int default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'NOT_ALLOWED'; end if;
  perform public.make_offer(p_request, p_price_minor, p_deposit_minor, p_conditions, p_hours, 'Available. Offer sent');
end $$;
create or replace function public.admin_close_request(p_request uuid, p_note text default '')
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'NOT_ALLOWED'; end if;
  perform public.move_request(p_request, 'unavailable', 'Not available on these dates' || case when trim(coalesce(p_note, '')) <> '' then ': ' || trim(p_note) else '' end, 'agent');
end $$;
/* new end time for an open offer */
create or replace function public.admin_set_expiry(p_request uuid, p_expires timestamptz)
returns void language plpgsql security definer set search_path = public as $$
declare r record;
begin
  if not public.is_admin() then raise exception 'NOT_ALLOWED'; end if;
  select * into r from public.booking_requests where id = p_request for update;
  if not found or r.status <> 'offered' then raise exception 'NOT_OPEN'; end if;
  if p_expires is null or p_expires <= now() or p_expires > r.check_in::timestamptz then raise exception 'BAD_DATES'; end if;
  update public.booking_requests set offer_expires_at = p_expires where id = p_request;
  perform public.move_request(p_request, 'offered', 'New time to accept: ' || to_char(p_expires at time zone 'Europe/Zurich', 'DD.MM.YYYY HH24:MI'), 'agent');
end $$;
create or replace function public.admin_retry_event(p_event uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'NOT_ALLOWED'; end if;
  update public.system_events set status = 'pending', attempts = 0, next_run_at = now(), locked_at = null, last_error = null, finished_at = null where id = p_event and status = 'failed';
  if not found then raise exception 'NOT_FOUND'; end if;
  insert into public.audit_logs (actor, action, entity, entity_id) values (auth.uid(), 'event.retry', 'system_event', p_event::text);
end $$;
create or replace function public.admin_offer_settings(p_hours int, p_mode text, p_needs_approval boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'NOT_ALLOWED'; end if;
  if p_hours is null or p_hours not between 1 and 2160 or p_mode is null or p_mode not in ('auto', 'manual') then raise exception 'BAD_VALUE'; end if;
  insert into public.app_settings (key, value) values ('offer_hours', p_hours::text), ('offer_mode', p_mode), ('request_needs_approval', case when p_needs_approval then 'on' else 'off' end)
  on conflict (key) do update set value = excluded.value, updated_at = now();
  insert into public.audit_logs (actor, action, entity, entity_id, detail) values (auth.uid(), 'settings.offers', 'app_settings', 'offers', jsonb_build_object('hours', p_hours, 'mode', p_mode, 'needs_approval', p_needs_approval));
end $$;

-- ---------- mail worker (own secret, no user) ----------
-- Only from the SQL Editor:  select public.set_worker_secret('at least 32 random characters');
create or replace function public.set_worker_secret(p_secret text)
returns text language plpgsql security definer set search_path = public, extensions as $$
begin
  if length(coalesce(p_secret, '')) < 32 then raise exception 'The secret needs at least 32 characters'; end if;
  insert into public.worker_secret (id, hash) values (1, encode(digest(p_secret, 'sha256'), 'hex')) on conflict (id) do update set hash = excluded.hash, updated_at = now();
  return 'worker secret saved';
end $$;
create or replace function public.worker_check(p_key text)
returns void language plpgsql stable security definer set search_path = public, extensions as $$
begin
  if not exists (select 1 from public.worker_secret where hash = encode(digest(coalesce(p_key, ''), 'sha256'), 'hex')) then raise exception 'NOT_ALLOWED'; end if;
end $$;

/* Take the next events. A crashed run (older than 5 minutes) is taken again. */
create or replace function public.worker_claim(p_key text, p_limit int default 10)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v jsonb;
begin
  perform public.worker_check(p_key);
  perform public.expire_offers();
  -- these need no outside work: they are only recorded
  update public.system_events set status = 'done', result = 'recorded', finished_at = now()
   where status = 'pending' and type not in ('booking.request.created', 'vendor.email.received');
  with next as (
    select id from public.system_events
     where next_run_at <= now() and (status = 'pending' or (status = 'processing' and locked_at < now() - interval '5 minutes'))
     order by created_at limit least(greatest(coalesce(p_limit, 10), 1), 25) for update skip locked
  ), got as (
    update public.system_events e set status = 'processing', attempts = e.attempts + 1, locked_at = now() from next where e.id = next.id returning e.*
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', g.id, 'type', g.type, 'attempts', g.attempts,
    'request', jsonb_build_object('id', r.id, 'reference', r.reference, 'status', r.status, 'check_in', r.check_in, 'check_out', r.check_out, 'guests', r.guests),
    'property', jsonb_build_object('id', p.id, 'title', p.title, 'bedrooms', p.bedrooms, 'bathrooms', p.bathrooms, 'vendor_code', p.vendor_code),
    'mailed', exists (select 1 from public.vendor_messages m where m.request_id = r.id and m.direction = 'out'),
    'message', case when g.type = 'vendor.email.received' then (select jsonb_build_object('id', m.id, 'subject', m.subject, 'body', m.body, 'trusted', m.trusted) from public.vendor_messages m where m.id = (g.payload ->> 'message')::uuid) end
  ) order by g.created_at), '[]') into v
  from got g join public.booking_requests r on r.id = g.entity_id join public.properties p on p.id = r.property_id;
  return v;
end $$;

create or replace function public.worker_done(p_key text, p_event uuid, p_ok boolean, p_note text default null)
returns void language plpgsql security definer set search_path = public as $$
declare e record;
begin
  perform public.worker_check(p_key);
  select * into e from public.system_events where id = p_event and status = 'processing' for update;
  if not found then return; end if;
  if p_ok then
    update public.system_events set status = 'done', result = left(p_note, 300), last_error = null, finished_at = now() where id = p_event;
  elsif e.attempts >= 5 then
    update public.system_events set status = 'failed', last_error = left(p_note, 300), finished_at = now() where id = p_event;
    perform public.notify(null, 'admins', 'Automatic step failed: ' || e.type, left(p_note, 200), '/admin/booking-requests');
  else -- again after 2, 4, 8, 16 minutes
    update public.system_events set status = 'pending', last_error = left(p_note, 300), next_run_at = now() + make_interval(mins => (2 ^ e.attempts)::int) where id = p_event;
  end if;
end $$;

create or replace function public.worker_mail_sent(p_key text, p_request uuid, p_message_id text, p_to text, p_subject text, p_body text)
returns void language plpgsql security definer set search_path = public as $$
declare v_status text;
begin
  perform public.worker_check(p_key);
  insert into public.vendor_messages (request_id, direction, message_id, address, subject, body)
  values (p_request, 'out', left(p_message_id, 300), lower(left(p_to, 254)), left(p_subject, 300), left(p_body, 5000)) on conflict (message_id) do nothing;
  select status into v_status from public.booking_requests where id = p_request;
  if v_status = 'pending' then perform public.move_request(p_request, 'awaiting_vendor', 'The vendor was asked by e-mail', 'none'); end if;
end $$;

/* Which answers do we wait for? Only our own message ids and subjects. */
create or replace function public.worker_open_mail(p_key text)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  perform public.worker_check(p_key);
  return (select coalesce(jsonb_agg(jsonb_build_object('request', m.request_id, 'message_id', m.message_id, 'subject', m.subject, 'to', m.address, 'sent', m.created_at)), '[]')
          from public.vendor_messages m join public.booking_requests r on r.id = m.request_id
          where m.direction = 'out' and r.status in ('awaiting_vendor', 'review', 'offered') and m.created_at > now() - interval '30 days');
end $$;

/* Save a reply once. trusted = it came from the address we wrote to. */
create or replace function public.worker_mail_received(p_key text, p_request uuid, p_message_id text, p_thread text, p_from text, p_subject text, p_body text)
returns boolean language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_ok boolean;
begin
  perform public.worker_check(p_key);
  v_ok := exists (select 1 from public.vendor_messages m where m.request_id = p_request and m.direction = 'out' and m.address = lower(trim(p_from)));
  insert into public.vendor_messages (request_id, direction, message_id, thread_ref, address, subject, body, trusted)
  values (p_request, 'in', left(p_message_id, 300), left(p_thread, 300), lower(left(p_from, 254)), left(p_subject, 300), left(p_body, 20000), v_ok)
  on conflict (message_id) do nothing returning id into v_id;
  if v_id is null then return false; end if;
  perform public.emit_event('vendor.email.received', 'booking_request', p_request, 'mail:' || v_id, jsonb_build_object('message', v_id));
  return true;
end $$;

/* The analysis is only a proposal. This function decides, with its own checks:
   an offer is made only for a clear yes from the right address, for the asked dates, free in the calendar,
   at our own list price, with no higher price and no condition in the mail. Everything else → the admin decides. */
create or replace function public.worker_apply_reply(p_key text, p_message uuid, p_a jsonb)
returns text language plpgsql security definer set search_path = public as $$
declare m record; r record; v_class text; v_conf numeric; v_price bigint; v_vendor numeric; v_why text;
begin
  perform public.worker_check(p_key);
  select * into m from public.vendor_messages where id = p_message and direction = 'in';
  if not found then raise exception 'NOT_FOUND'; end if;
  select * into r from public.booking_requests where id = m.request_id for update;
  v_class := coalesce(p_a ->> 'classification', 'manual_review');
  if v_class not in ('available', 'unavailable', 'partially_available', 'alternative_offered', 'more_information', 'manual_review') then v_class := 'manual_review'; end if;
  v_conf := case when p_a ->> 'confidence' ~ '^[01](\.\d+)?$' then (p_a ->> 'confidence')::numeric else 0 end;
  v_vendor := case when p_a ->> 'price' ~ '^\d{1,9}(\.\d+)?$' then (p_a ->> 'price')::numeric end;
  update public.vendor_messages set analysis = p_a || jsonb_build_object('classification', v_class, 'confidence', v_conf) where id = p_message;
  if r.status not in ('awaiting_vendor', 'review', 'pending') then return 'ignored: the request is ' || r.status; end if;
  update public.booking_requests set vendor_summary = left(coalesce(p_a ->> 'summary', ''), 1000) where id = r.id;
  v_price := public.list_price_minor(r.property_id, r.check_in, r.check_out);

  v_why := case
    when not m.trusted then 'The reply came from another address: ' || coalesce(m.address, '?')
    when coalesce(p_a ->> 'by', '') <> 'ai' then 'Please read the reply (no AI service is connected)'
    when v_class not in ('available', 'unavailable') then 'Reply: ' || replace(v_class, '_', ' ')
    when v_conf < 0.85 then 'The answer is not clear enough'
    when v_class = 'unavailable' then ''
    when coalesce(p_a ->> 'dates_match', '') <> 'true' then 'The dates in the reply are not clear'
    when trim(coalesce(p_a ->> 'conditions', '')) <> '' then 'The vendor has conditions'
    when v_price is null then 'No list price for this property'
    when v_vendor * 100 > v_price then 'The price of the vendor is higher than our list price'
    when coalesce((select value from public.app_settings where key = 'offer_mode'), 'auto') <> 'auto' then 'Offers are made by hand (setting)'
    when not public.request_dates_free(r.property_id, r.check_in, r.check_out) then 'Our calendar says the dates are taken'
    when r.check_in <= current_date then 'The dates have passed'
    else '' end;

  if v_why <> '' then
    update public.booking_requests set review_reason = left(v_why, 300) where id = r.id;
    perform public.move_request(r.id, 'review', 'The vendor replied. Rebook is checking the answer', 'both');
    return 'review: ' || v_why;
  end if;
  if v_class = 'unavailable' then
    perform public.move_request(r.id, 'unavailable', 'Not available on these dates', 'both');
    return 'unavailable';
  end if;
  perform public.make_offer(r.id, v_price, null, '', null, 'Available. Offer sent');
  return 'offered';
end $$;

create or replace function public.worker_ai_log(p_key text, p jsonb)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.worker_check(p_key);
  insert into public.ai_usage (module, provider, model, mode, ok, tokens_in, tokens_out, ms, error, entity_id)
  values (left(p ->> 'module', 60), left(p ->> 'provider', 40), left(p ->> 'model', 80), 'autonomous', (p ->> 'ok')::boolean,
          coalesce((p ->> 'in')::int, 0), coalesce((p ->> 'out')::int, 0), coalesce((p ->> 'ms')::int, 0), left(p ->> 'error', 200), nullif(p ->> 'entity', '')::uuid);
end $$;

-- ---------- who may call what ----------
do $$ declare f text; begin
  foreach f in array array[
    'emit_event(text, text, uuid, text, jsonb)', 'move_request(uuid, text, text, text)', 'make_offer(uuid, bigint, bigint, text, int, text)', 'set_worker_secret(text)', 'worker_check(text)',
    'expire_offers()', 'offer_hours_for(uuid)', 'request_dates_free(uuid, date, date)', 'list_price_minor(uuid, date, date)'] loop
    execute format('revoke execute on function public.%s from public, anon, authenticated', f);
  end loop;
  foreach f in array array['create_booking_request(uuid, date, date, int, text, uuid)', 'respond_offer(uuid, boolean)', 'cancel_booking_request(uuid, text)',
    'admin_make_offer(uuid, bigint, bigint, text, int)', 'admin_close_request(uuid, text)', 'admin_set_expiry(uuid, timestamptz)', 'admin_retry_event(uuid)', 'admin_offer_settings(int, text, boolean)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
  -- called by the server with the public key + the worker secret
  foreach f in array array['worker_claim(text, int)', 'worker_done(text, uuid, boolean, text)', 'worker_mail_sent(text, uuid, text, text, text, text)', 'worker_open_mail(text)',
    'worker_mail_received(text, uuid, text, text, text, text, text)', 'worker_apply_reply(text, uuid, jsonb)', 'worker_ai_log(text, jsonb)'] loop
    execute format('revoke execute on function public.%s from public', f);
    execute format('grant execute on function public.%s to anon, authenticated', f);
  end loop;
end $$;

-- the clock of the database, so a countdown is right even when the clock of the computer is wrong
create or replace function public.server_now() returns timestamptz language sql stable set search_path = public as $$ select now() $$;
revoke execute on function public.server_now() from public, anon;
grant execute on function public.server_now() to authenticated;

-- ---------- status on the property cards ----------
-- as in fix18, plus: an open offer → Offered, an accepted offer → Reserved (only for stays that are not over)
create or replace function public.property_stages()
returns table (property_id uuid, stage text)
language sql stable security definer set search_path = public as $$
  with s as (
    select bi.property_id, 5 as rank from public.booking_items bi join public.bookings b on b.id = bi.booking_id
     where b.status <> 'Cancelled' and b.payment_status = 'paid'
    union all
    select r.property_id, 4 from public.booking_requests r where r.status = 'accepted' and r.check_out > current_date
    union all
    select bi.property_id, 3 from public.booking_items bi join public.bookings b on b.id = bi.booking_id
     where b.status <> 'Cancelled' and coalesce(b.payment_status, 'awaiting') <> 'paid'
    union all
    select r.property_id, 3 from public.booking_requests r where r.status = 'offered' and r.offer_expires_at > now()
    union all
    select di.property_id, 3 from public.delegation_items di
     where di.status in ('selected', 'booked') and exists (select 1 from public.quotations q where q.delegation_id = di.delegation_id and q.client_status = 'accepted')
    union all
    select di.property_id, 2 from public.delegation_items di where di.status in ('selected', 'booked')
  )
  select property_id, case max(rank) when 5 then 'booked' when 4 then 'reserved' when 3 then 'offered' else 'high_demand' end from s group by property_id
$$;
revoke execute on function public.property_stages() from public, anon;
grant execute on function public.property_stages() to authenticated;

-- ---------- every minute: expire late offers (Supabase: pg_cron) ----------
do $$ begin
  create extension if not exists pg_cron;
  perform cron.schedule('rebook-expire-offers', '* * * * *', 'select public.expire_offers()');
exception when others then
  raise notice 'pg_cron is not available (%). Late offers still cannot be accepted; they are closed when the worker runs.', sqlerrm;
end $$;

notify pgrst, 'reload schema';
select 'fix31 applied' as status;
