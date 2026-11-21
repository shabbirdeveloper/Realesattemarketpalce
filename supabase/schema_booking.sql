-- ============================================================================
-- SwissProperty — PHASE 1: Booking / Delegation / Inventory foundation
-- Run AFTER all previous schema files, in the Supabase SQL Editor.
-- 100% additive: no existing tables/columns are renamed, dropped or rewritten.
-- All money is stored in integer minor units (CHF rappen): 1'500.00 CHF = 150000.
-- Dates use half-open ranges [check_in, check_out) — checkout day is free.
-- ============================================================================

create extension if not exists btree_gist;
create extension if not exists pgcrypto;

-- ============================================================
-- 1) PROPERTY VISIBILITY & BOOKING MODE (additive columns)
-- ============================================================
alter table public.properties add column if not exists visible_public     boolean not null default true;
alter table public.properties add column if not exists visible_agents     boolean not null default true;
alter table public.properties add column if not exists allow_share        boolean not null default true;
alter table public.properties add column if not exists price_public       boolean not null default true;
alter table public.properties add column if not exists price_agents       boolean not null default true;
alter table public.properties add column if not exists price_in_proposals boolean not null default true;
alter table public.properties add column if not exists booking_mode       text    not null default 'enquiry'
  check (booking_mode in ('enquiry','instant'));
alter table public.properties add column if not exists archived_at        timestamptz;

alter table public.property_images add column if not exists visible_public    boolean not null default true;
alter table public.property_images add column if not exists visible_agents    boolean not null default true;
alter table public.property_images add column if not exists visible_proposals boolean not null default true;

-- Agent account states (additive; existing `approved` boolean stays the source of truth)
alter table public.agents add column if not exists suspended_at timestamptz;

create or replace function public.is_active_agent()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.agents
    where user_id = auth.uid() and approved = true and suspended_at is null
  );
$$;

-- ============================================================
-- 2) INVENTORY: groups, units, rate cards
-- ============================================================
create table if not exists public.inventory_groups (
  id          uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties(id) on delete cascade,
  name        text not null,                       -- "Entire Chalet", "Standard Double Room"
  unit_type   text not null default 'unit',        -- unit | room | apartment
  quantity    int  not null default 1 check (quantity >= 0),
  capacity    int  not null default 2 check (capacity > 0),   -- guests per unit
  description text,
  min_stay    int  not null default 1 check (min_stay >= 1),
  active      boolean not null default true,
  created_at  timestamptz not null default now()
);
create index if not exists inv_groups_property_idx on public.inventory_groups(property_id);

create table if not exists public.inventory_units (
  id        uuid primary key default gen_random_uuid(),
  group_id  uuid not null references public.inventory_groups(id) on delete cascade,
  unit_no   int  not null,
  active    boolean not null default true,
  unique (group_id, unit_no)
);

-- Keep physical units in sync with group quantity (adds/deactivates, never deletes)
create or replace function public.sync_inventory_units()
returns trigger language plpgsql security definer set search_path = public as $$
declare existing int;
begin
  select count(*) into existing from public.inventory_units where group_id = new.id;
  if new.quantity > existing then
    insert into public.inventory_units (group_id, unit_no)
    select new.id, g from generate_series(existing + 1, new.quantity) g;
  end if;
  update public.inventory_units set active = (unit_no <= new.quantity)
   where group_id = new.id;
  return new;
end; $$;

drop trigger if exists trg_sync_units on public.inventory_groups;
create trigger trg_sync_units after insert or update of quantity on public.inventory_groups
  for each row execute function public.sync_inventory_units();

create table if not exists public.rate_cards (
  id          uuid primary key default gen_random_uuid(),
  group_id    uuid not null references public.inventory_groups(id) on delete cascade,
  start_date  date not null default '2000-01-01',
  end_date    date,                                 -- null = open-ended
  price_minor bigint not null check (price_minor >= 0),
  currency    text not null default 'CHF',
  basis       text not null default 'night' check (basis in ('night','stay')),
  active      boolean not null default true,
  created_at  timestamptz not null default now()
);
create index if not exists rate_cards_group_idx on public.rate_cards(group_id);

-- ============================================================
-- 3) DELEGATIONS & BASKET
-- ============================================================
create table if not exists public.delegations (
  id              uuid primary key default gen_random_uuid(),
  agent_id        uuid not null references public.agents(id) on delete cascade,
  name            text not null,
  client_name     text,
  client_contact  text,
  country         text,
  event_name      text,
  arrival         date,
  departure       date,
  total_guests    int,
  adults          int,
  children        int,
  rooms_required  int,
  preferred_types text[],
  budget_minor    bigint,
  currency        text not null default 'CHF',
  requirements    text,
  notes           text,
  status          text not null default 'Active'
                    check (status in ('Active','On Hold','Completed','Cancelled')),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index if not exists delegations_agent_idx on public.delegations(agent_id);

create table if not exists public.delegation_items (
  id            uuid primary key default gen_random_uuid(),
  delegation_id uuid not null references public.delegations(id) on delete cascade,
  property_id   uuid not null references public.properties(id) on delete restrict,
  group_id      uuid references public.inventory_groups(id) on delete set null,
  units         int  not null default 1 check (units >= 1),
  check_in      date not null,
  check_out     date not null,
  guests        int,
  status        text not null default 'selected'
                  check (status in ('selected','booked','removed')),
  created_at    timestamptz not null default now(),
  check (check_out > check_in)
);
create index if not exists ditems_delegation_idx on public.delegation_items(delegation_id);
create index if not exists ditems_property_idx   on public.delegation_items(property_id);

-- ============================================================
-- 4) PRICE REQUESTS & OFFERS
-- ============================================================
create table if not exists public.price_requests (
  id            uuid primary key default gen_random_uuid(),
  item_id       uuid references public.delegation_items(id) on delete set null,
  delegation_id uuid references public.delegations(id) on delete set null,
  agent_id      uuid not null references public.agents(id) on delete cascade,
  property_id   uuid not null references public.properties(id) on delete cascade,
  group_id      uuid references public.inventory_groups(id) on delete set null,
  check_in      date not null,
  check_out     date not null,
  units         int not null default 1,
  guests        int,
  message       text,
  status        text not null default 'Pending'
                  check (status in ('Pending','Under Review','Price Offered','Accepted','Rejected','Expired')),
  created_at    timestamptz not null default now()
);
create index if not exists preq_agent_idx  on public.price_requests(agent_id);
create index if not exists preq_status_idx on public.price_requests(status);

create table if not exists public.price_offers (
  id           uuid primary key default gen_random_uuid(),
  request_id   uuid not null references public.price_requests(id) on delete cascade,
  price_minor  bigint not null check (price_minor >= 0),
  currency     text not null default 'CHF',
  basis        text not null default 'night' check (basis in ('night','stay')),
  fees_minor   bigint not null default 0,
  notes        text,
  valid_until  timestamptz,
  created_by   uuid,
  created_at   timestamptz not null default now()
);
create index if not exists poffers_request_idx on public.price_offers(request_id);

-- ============================================================
-- 5) BOOKINGS, ITEMS, UNIT RESERVATIONS (the hard guarantees)
-- ============================================================
create table if not exists public.bookings (
  id              uuid primary key default gen_random_uuid(),
  reference       text not null unique,
  idempotency_key text unique,
  delegation_id   uuid references public.delegations(id) on delete set null,
  agent_id        uuid not null references public.agents(id) on delete restrict,
  status          text not null default 'Confirmed'
                    check (status in ('Confirmed','Cancelled')),
  total_minor     bigint not null default 0,
  currency        text not null default 'CHF',
  created_at      timestamptz not null default now()
);
create index if not exists bookings_agent_idx on public.bookings(agent_id);

create table if not exists public.booking_items (
  id               uuid primary key default gen_random_uuid(),
  booking_id       uuid not null references public.bookings(id) on delete cascade,
  property_id      uuid not null references public.properties(id) on delete restrict,
  group_id         uuid references public.inventory_groups(id) on delete set null,
  property_title   text not null,          -- immutable snapshot
  group_name       text,
  units            int  not null,
  check_in         date not null,
  check_out        date not null,
  guests           int,
  unit_price_minor bigint not null,
  basis            text not null,
  line_total_minor bigint not null,
  currency         text not null default 'CHF'
);
create index if not exists bitems_booking_idx on public.booking_items(booking_id);

create table if not exists public.unit_reservations (
  id              uuid primary key default gen_random_uuid(),
  unit_id         uuid not null references public.inventory_units(id) on delete cascade,
  booking_item_id uuid references public.booking_items(id) on delete cascade,
  kind            text not null default 'booking'
                    check (kind in ('booking','block','maintenance')),
  stay            daterange not null,
  note            text,
  created_at      timestamptz not null default now(),
  -- THE double-booking guarantee: one unit can never have overlapping stays.
  constraint no_overlap exclude using gist (unit_id with =, stay with &&)
);
create index if not exists ures_unit_idx on public.unit_reservations(unit_id);

-- ============================================================
-- 6) QUOTATIONS (versioned) & INVOICES — immutable snapshots
-- ============================================================
create table if not exists public.quotations (
  id            uuid primary key default gen_random_uuid(),
  delegation_id uuid not null references public.delegations(id) on delete cascade,
  agent_id      uuid not null references public.agents(id) on delete cascade,
  number        text not null unique,
  version       int  not null default 1,
  provisional   boolean not null default false,
  total_minor   bigint not null default 0,
  currency      text not null default 'CHF',
  valid_until   date,
  created_at    timestamptz not null default now()
);
create index if not exists quotes_delegation_idx on public.quotations(delegation_id);

create table if not exists public.quotation_items (
  id               uuid primary key default gen_random_uuid(),
  quotation_id     uuid not null references public.quotations(id) on delete cascade,
  property_id      uuid,
  property_title   text not null,
  location         text,
  image_url        text,
  group_name       text,
  units            int not null default 1,
  capacity         int,
  check_in         date,
  check_out        date,
  guests           int,
  unit_price_minor bigint,                 -- null = price pending
  basis            text,
  line_total_minor bigint,                 -- null = pending
  show_price       boolean not null default true,
  sort_order       int not null default 0
);
create index if not exists qitems_quote_idx on public.quotation_items(quotation_id);

create table if not exists public.invoices (
  id          uuid primary key default gen_random_uuid(),
  booking_id  uuid not null references public.bookings(id) on delete cascade,
  number      text not null unique,
  status      text not null default 'Unpaid'
                check (status in ('Unpaid','Partially Paid','Paid','Cancelled','Refunded')),
  total_minor bigint not null default 0,
  currency    text not null default 'CHF',
  created_at  timestamptz not null default now()
);

create table if not exists public.invoice_items (
  id               uuid primary key default gen_random_uuid(),
  invoice_id       uuid not null references public.invoices(id) on delete cascade,
  description      text not null,
  units            int not null default 1,
  unit_price_minor bigint not null,
  line_total_minor bigint not null
);

-- ============================================================
-- 7) PRIVATE SHARE LINKS (token hash only), NOTIFICATIONS, AUDIT
-- ============================================================
create table if not exists public.share_links (
  id           uuid primary key default gen_random_uuid(),
  quotation_id uuid not null references public.quotations(id) on delete cascade,
  agent_id     uuid not null references public.agents(id) on delete cascade,
  token_hash   text not null unique,
  expires_at   timestamptz,
  revoked_at   timestamptz,
  created_at   timestamptz not null default now()
);

create table if not exists public.notifications (
  id         uuid primary key default gen_random_uuid(),
  recipient  uuid references auth.users(id) on delete cascade,  -- null => audience
  audience   text check (audience in ('admins')),
  title      text not null,
  body       text,
  link       text,
  read_at    timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists notif_recipient_idx on public.notifications(recipient);

create table if not exists public.audit_logs (
  id         uuid primary key default gen_random_uuid(),
  actor      uuid,
  action     text not null,
  entity     text,
  entity_id  text,
  detail     jsonb,
  created_at timestamptz not null default now()
);

create or replace function public.notify(p_recipient uuid, p_audience text, p_title text, p_body text, p_link text)
returns void language sql security definer set search_path = public as $$
  insert into public.notifications (recipient, audience, title, body, link)
  values (p_recipient, p_audience, p_title, p_body, p_link);
$$;

-- ============================================================
-- 8) AVAILABILITY + PRICING + SHORTLIST helpers
-- ============================================================
create or replace function public.group_availability(p_group uuid, p_in date, p_out date)
returns int language sql stable security definer set search_path = public as $$
  select count(*)::int from public.inventory_units u
  where u.group_id = p_group and u.active
    and not exists (
      select 1 from public.unit_reservations r
      where r.unit_id = u.id and r.stay && daterange(p_in, p_out, '[)')
    );
$$;

-- "N other agents have shortlisted this property" (identities never exposed)
create or replace function public.shortlist_count(p_property uuid)
returns int language sql stable security definer set search_path = public as $$
  select count(distinct d.agent_id)::int
  from public.delegation_items i
  join public.delegations d on d.id = i.delegation_id
  where i.property_id = p_property and i.status = 'selected';
$$;

-- Server-authoritative price for one basket item. Returns (price, basis, total) or nulls.
create or replace function public.item_price(p_item uuid)
returns table (unit_price_minor bigint, basis text, line_total_minor bigint, currency text)
language plpgsql stable security definer set search_path = public as $$
declare
  it record; off record; rc record; nights int;
begin
  select * into it from public.delegation_items where id = p_item;
  if not found then return; end if;
  nights := (it.check_out - it.check_in);

  -- 1) accepted admin offer for this item wins
  select o.* into off
  from public.price_offers o
  join public.price_requests r on r.id = o.request_id
  where r.item_id = p_item and r.status = 'Accepted'
    and (o.valid_until is null or o.valid_until > now())
  order by o.created_at desc limit 1;
  if found then
    unit_price_minor := off.price_minor; basis := off.basis; currency := off.currency;
    line_total_minor := case when off.basis = 'night'
      then off.price_minor * nights * it.units else off.price_minor * it.units end
      + off.fees_minor;
    return next; return;
  end if;

  -- 2) rate card covering the whole stay
  if it.group_id is not null then
    select * into rc from public.rate_cards
    where group_id = it.group_id and active
      and start_date <= it.check_in
      and (end_date is null or end_date >= it.check_out)
    order by start_date desc limit 1;
    if found then
      unit_price_minor := rc.price_minor; basis := rc.basis; currency := rc.currency;
      line_total_minor := case when rc.basis = 'night'
        then rc.price_minor * nights * it.units else rc.price_minor * it.units end;
      return next; return;
    end if;
  end if;

  -- 3) no valid price
  unit_price_minor := null; basis := null; line_total_minor := null; currency := 'CHF';
  return next;
end; $$;

-- ============================================================
-- 9) INSTANT BOOKING — single atomic transaction
--    ALL items confirm or NONE. Exclusion constraint + row locks
--    make double booking impossible even under concurrency.
-- ============================================================
create or replace function public.confirm_booking(p_delegation uuid, p_idempotency text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_agent uuid; v_booking uuid; v_ref text; v_total bigint := 0;
  it record; pr record; prop record;
  v_item uuid; v_units uuid[]; v_needed int; u uuid;
  v_existing uuid;
begin
  -- auth: active approved agent owning this delegation
  select id into v_agent from public.agents
   where user_id = auth.uid() and approved = true and suspended_at is null;
  if v_agent is null then
    raise exception 'NOT_AUTHORIZED: approved agent account required';
  end if;
  if not exists (select 1 from public.delegations where id = p_delegation and agent_id = v_agent) then
    raise exception 'NOT_AUTHORIZED: delegation not owned by agent';
  end if;

  -- idempotency: same key returns the same booking
  if p_idempotency is not null then
    select id into v_existing from public.bookings where idempotency_key = p_idempotency;
    if v_existing is not null then
      return jsonb_build_object('booking_id', v_existing, 'duplicate', true);
    end if;
  end if;

  if not exists (select 1 from public.delegation_items
                 where delegation_id = p_delegation and status = 'selected') then
    raise exception 'EMPTY_BASKET: no selected items';
  end if;

  v_ref := 'SP-' || to_char(now(), 'YYMMDD') || '-' ||
           upper(substr(md5(gen_random_uuid()::text), 1, 6));
  insert into public.bookings (reference, idempotency_key, delegation_id, agent_id)
  values (v_ref, p_idempotency, p_delegation, v_agent)
  returning id into v_booking;

  for it in
    select i.*, g.name as group_name
    from public.delegation_items i
    left join public.inventory_groups g on g.id = i.group_id
    where i.delegation_id = p_delegation and i.status = 'selected'
    order by i.created_at
  loop
    select * into prop from public.properties where id = it.property_id;
    if prop.archived_at is not null or not prop.visible_agents then
      raise exception 'ITEM_UNAVAILABLE: % is not bookable', prop.title;
    end if;
    if prop.booking_mode <> 'instant' then
      raise exception 'ENQUIRY_ONLY: % does not allow instant booking', prop.title;
    end if;
    if it.group_id is null then
      raise exception 'INVENTORY_NOT_CONFIGURED: % has no bookable inventory', prop.title;
    end if;

    -- authoritative price (server side)
    select * into pr from public.item_price(it.id);
    if pr.line_total_minor is null then
      raise exception 'PRICE_MISSING: % — request a price first', prop.title;
    end if;

    -- lock & pick exactly the needed free units (deterministic order)
    v_needed := it.units;
    select array_agg(id) into v_units from (
      select uu.id from public.inventory_units uu
      where uu.group_id = it.group_id and uu.active
        and not exists (
          select 1 from public.unit_reservations r
          where r.unit_id = uu.id
            and r.stay && daterange(it.check_in, it.check_out, '[)')
        )
      order by uu.unit_no
      limit v_needed
      for update of uu
    ) s;
    if v_units is null or array_length(v_units, 1) < v_needed then
      raise exception 'NO_AVAILABILITY: % (% units needed, % free)',
        prop.title, v_needed, coalesce(array_length(v_units, 1), 0);
    end if;

    insert into public.booking_items
      (booking_id, property_id, group_id, property_title, group_name,
       units, check_in, check_out, guests, unit_price_minor, basis,
       line_total_minor, currency)
    values
      (v_booking, it.property_id, it.group_id, prop.title, it.group_name,
       it.units, it.check_in, it.check_out, it.guests, pr.unit_price_minor,
       pr.basis, pr.line_total_minor, pr.currency)
    returning id into v_item;

    foreach u in array v_units loop
      insert into public.unit_reservations (unit_id, booking_item_id, kind, stay)
      values (u, v_item, 'booking', daterange(it.check_in, it.check_out, '[)'));
    end loop;

    v_total := v_total + pr.line_total_minor;
    update public.delegation_items set status = 'booked' where id = it.id;
  end loop;

  update public.bookings set total_minor = v_total where id = v_booking;

  -- invoice (Unpaid — payment handling is out of scope)
  insert into public.invoices (booking_id, number, total_minor)
  values (v_booking, replace(v_ref, 'SP-', 'INV-'), v_total);
  insert into public.invoice_items (invoice_id, description, units, unit_price_minor, line_total_minor)
  select i.id,
         bi.property_title || coalesce(' — ' || bi.group_name, '') ||
           ' (' || bi.check_in || ' → ' || bi.check_out || ')',
         bi.units, bi.unit_price_minor, bi.line_total_minor
  from public.invoices i
  join public.booking_items bi on bi.booking_id = i.booking_id
  where i.booking_id = v_booking;

  perform public.notify(null, 'admins', 'New booking ' || v_ref,
    'Total CHF ' || (v_total / 100.0)::text, '/admin/bookings');
  perform public.notify(auth.uid(), null, 'Booking confirmed: ' || v_ref,
    'Total CHF ' || (v_total / 100.0)::text, '/agent/bookings');
  insert into public.audit_logs (actor, action, entity, entity_id, detail)
  values (auth.uid(), 'booking.confirmed', 'booking', v_booking::text,
          jsonb_build_object('reference', v_ref, 'total_minor', v_total));

  return jsonb_build_object('booking_id', v_booking, 'reference', v_ref,
                            'total_minor', v_total, 'currency', 'CHF');
end; $$;

-- ============================================================
-- 10) QUOTATIONS: issue (versioned snapshot) + private sharing
-- ============================================================
create or replace function public.issue_quotation(p_delegation uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_agent uuid; v_q uuid; v_ver int; v_num text;
  v_total bigint := 0; v_prov boolean := false;
  it record; pr record; prop record; v_img text; v_sort int := 0;
begin
  select id into v_agent from public.agents
   where user_id = auth.uid() and approved = true and suspended_at is null;
  if v_agent is null then raise exception 'NOT_AUTHORIZED'; end if;
  if not exists (select 1 from public.delegations where id = p_delegation and agent_id = v_agent) then
    raise exception 'NOT_AUTHORIZED: delegation not owned by agent';
  end if;

  select coalesce(max(version), 0) + 1 into v_ver
  from public.quotations where delegation_id = p_delegation;
  v_num := 'Q-' || to_char(now(), 'YYMMDD') || '-' ||
           upper(substr(md5(gen_random_uuid()::text), 1, 5));

  insert into public.quotations (delegation_id, agent_id, number, version, valid_until)
  values (p_delegation, v_agent, v_num, v_ver, (now() + interval '14 days')::date)
  returning id into v_q;

  for it in
    select i.*, g.name as group_name, g.capacity
    from public.delegation_items i
    left join public.inventory_groups g on g.id = i.group_id
    where i.delegation_id = p_delegation and i.status in ('selected','booked')
    order by i.created_at
  loop
    select * into prop from public.properties where id = it.property_id;
    select url into v_img from public.property_images
      where property_id = it.property_id and visible_proposals
      order by sort_order limit 1;
    select * into pr from public.item_price(it.id);
    if pr.line_total_minor is null then v_prov := true;
    else v_total := v_total + pr.line_total_minor; end if;
    v_sort := v_sort + 1;

    insert into public.quotation_items
      (quotation_id, property_id, property_title, location, image_url, group_name,
       units, capacity, check_in, check_out, guests,
       unit_price_minor, basis, line_total_minor, show_price, sort_order)
    values
      (v_q, it.property_id, prop.title, prop.location, v_img, it.group_name,
       it.units, it.capacity, it.check_in, it.check_out, it.guests,
       pr.unit_price_minor, pr.basis, pr.line_total_minor,
       prop.price_in_proposals, v_sort);
  end loop;

  update public.quotations set total_minor = v_total, provisional = v_prov where id = v_q;
  return jsonb_build_object('quotation_id', v_q, 'number', v_num,
                            'version', v_ver, 'provisional', v_prov,
                            'total_minor', v_total);
end; $$;

create or replace function public.create_share_link(p_quotation uuid, p_days int default 30)
returns text language plpgsql security definer set search_path = public as $$
declare v_agent uuid; v_token text;
begin
  select id into v_agent from public.agents
   where user_id = auth.uid() and approved = true and suspended_at is null;
  if v_agent is null then raise exception 'NOT_AUTHORIZED'; end if;
  if not exists (select 1 from public.quotations where id = p_quotation and agent_id = v_agent) then
    raise exception 'NOT_AUTHORIZED: quotation not owned by agent';
  end if;
  v_token := encode(gen_random_bytes(24), 'hex');
  insert into public.share_links (quotation_id, agent_id, token_hash, expires_at)
  values (p_quotation, v_agent, encode(digest(v_token, 'sha256'), 'hex'),
          now() + make_interval(days => greatest(p_days, 1)));
  return v_token;  -- shown once; only the hash is stored
end; $$;

-- Anonymous proposal viewer: token in, ONLY that quotation's snapshot out.
create or replace function public.get_proposal(p_token text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare l record; q record; d record; a record;
begin
  select * into l from public.share_links
   where token_hash = encode(digest(p_token, 'sha256'), 'hex')
     and revoked_at is null
     and (expires_at is null or expires_at > now());
  if not found then return null; end if;

  select * into q from public.quotations where id = l.quotation_id;
  select * into d from public.delegations where id = q.delegation_id;
  select name, email, phone, avatar into a from public.agents where id = q.agent_id;

  return jsonb_build_object(
    'number', q.number, 'version', q.version, 'provisional', q.provisional,
    'total_minor', q.total_minor, 'currency', q.currency,
    'valid_until', q.valid_until, 'created_at', q.created_at,
    'delegation', jsonb_build_object('name', d.name, 'event', d.event_name,
                                     'arrival', d.arrival, 'departure', d.departure,
                                     'guests', d.total_guests),
    'agent', jsonb_build_object('name', a.name, 'email', a.email,
                                'phone', a.phone, 'avatar', a.avatar),
    'items', (select coalesce(jsonb_agg(jsonb_build_object(
        'title', qi.property_title, 'location', qi.location,
        'image', qi.image_url, 'group', qi.group_name,
        'units', qi.units, 'capacity', qi.capacity,
        'check_in', qi.check_in, 'check_out', qi.check_out, 'guests', qi.guests,
        'unit_price_minor', case when qi.show_price then qi.unit_price_minor end,
        'basis', qi.basis,
        'line_total_minor', case when qi.show_price then qi.line_total_minor end
      ) order by qi.sort_order), '[]'::jsonb)
      from public.quotation_items qi where qi.quotation_id = q.id)
  );
end; $$;

grant execute on function public.get_proposal(text) to anon, authenticated;

-- ============================================================
-- 11) ROW LEVEL SECURITY
-- ============================================================
alter table public.inventory_groups  enable row level security;
alter table public.inventory_units   enable row level security;
alter table public.rate_cards        enable row level security;
alter table public.delegations       enable row level security;
alter table public.delegation_items  enable row level security;
alter table public.price_requests    enable row level security;
alter table public.price_offers      enable row level security;
alter table public.bookings          enable row level security;
alter table public.booking_items     enable row level security;
alter table public.unit_reservations enable row level security;
alter table public.quotations        enable row level security;
alter table public.quotation_items   enable row level security;
alter table public.invoices          enable row level security;
alter table public.invoice_items     enable row level security;
alter table public.share_links       enable row level security;
alter table public.notifications     enable row level security;
alter table public.audit_logs        enable row level security;

-- Inventory: everyone authenticated may read; only admin writes
drop policy if exists "read inventory groups" on public.inventory_groups;
create policy "read inventory groups" on public.inventory_groups
  for select to authenticated using (true);
drop policy if exists "admin write inventory groups" on public.inventory_groups;
create policy "admin write inventory groups" on public.inventory_groups
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "read inventory units" on public.inventory_units;
create policy "read inventory units" on public.inventory_units
  for select to authenticated using (true);
drop policy if exists "admin write inventory units" on public.inventory_units;
create policy "admin write inventory units" on public.inventory_units
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "read rates agents" on public.rate_cards;
create policy "read rates agents" on public.rate_cards
  for select to authenticated using (public.is_admin() or public.is_active_agent());
drop policy if exists "admin write rates" on public.rate_cards;
create policy "admin write rates" on public.rate_cards
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Delegations & items: owner agent or admin
drop policy if exists "own delegations" on public.delegations;
create policy "own delegations" on public.delegations
  for all to authenticated
  using (agent_id = public.current_agent_id() or public.is_admin())
  with check (agent_id = public.current_agent_id() or public.is_admin());

drop policy if exists "own delegation items" on public.delegation_items;
create policy "own delegation items" on public.delegation_items
  for all to authenticated
  using (exists (select 1 from public.delegations d
                 where d.id = delegation_id
                   and (d.agent_id = public.current_agent_id() or public.is_admin())))
  with check (exists (select 1 from public.delegations d
                 where d.id = delegation_id
                   and (d.agent_id = public.current_agent_id() or public.is_admin())));

-- Price requests/offers
drop policy if exists "own price requests" on public.price_requests;
create policy "own price requests" on public.price_requests
  for all to authenticated
  using (agent_id = public.current_agent_id() or public.is_admin())
  with check (agent_id = public.current_agent_id() or public.is_admin());

drop policy if exists "read own offers" on public.price_offers;
create policy "read own offers" on public.price_offers
  for select to authenticated
  using (public.is_admin() or exists (
    select 1 from public.price_requests r
    where r.id = request_id and r.agent_id = public.current_agent_id()));
drop policy if exists "admin write offers" on public.price_offers;
create policy "admin write offers" on public.price_offers
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Bookings: read own / admin; writes happen only inside definer functions or admin
drop policy if exists "read own bookings" on public.bookings;
create policy "read own bookings" on public.bookings
  for select to authenticated
  using (agent_id = public.current_agent_id() or public.is_admin());
drop policy if exists "admin write bookings" on public.bookings;
create policy "admin write bookings" on public.bookings
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "read own booking items" on public.booking_items;
create policy "read own booking items" on public.booking_items
  for select to authenticated
  using (public.is_admin() or exists (
    select 1 from public.bookings b
    where b.id = booking_id and b.agent_id = public.current_agent_id()));
drop policy if exists "admin write booking items" on public.booking_items;
create policy "admin write booking items" on public.booking_items
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "read reservations" on public.unit_reservations;
create policy "read reservations" on public.unit_reservations
  for select to authenticated using (true);  -- dates only; no client data here
drop policy if exists "admin write reservations" on public.unit_reservations;
create policy "admin write reservations" on public.unit_reservations
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Quotations: owner agent full, admin read/revoke
drop policy if exists "own quotations" on public.quotations;
create policy "own quotations" on public.quotations
  for all to authenticated
  using (agent_id = public.current_agent_id() or public.is_admin())
  with check (agent_id = public.current_agent_id() or public.is_admin());
drop policy if exists "own quotation items" on public.quotation_items;
create policy "own quotation items" on public.quotation_items
  for all to authenticated
  using (exists (select 1 from public.quotations q
                 where q.id = quotation_id
                   and (q.agent_id = public.current_agent_id() or public.is_admin())))
  with check (exists (select 1 from public.quotations q
                 where q.id = quotation_id
                   and (q.agent_id = public.current_agent_id() or public.is_admin())));

-- Invoices: owner agent read, admin all
drop policy if exists "read own invoices" on public.invoices;
create policy "read own invoices" on public.invoices
  for select to authenticated
  using (public.is_admin() or exists (
    select 1 from public.bookings b
    where b.id = booking_id and b.agent_id = public.current_agent_id()));
drop policy if exists "admin write invoices" on public.invoices;
create policy "admin write invoices" on public.invoices
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "read own invoice items" on public.invoice_items;
create policy "read own invoice items" on public.invoice_items
  for select to authenticated
  using (public.is_admin() or exists (
    select 1 from public.invoices i
    join public.bookings b on b.id = i.booking_id
    where i.id = invoice_id and b.agent_id = public.current_agent_id()));

-- Share links: owner agent manages; admin can revoke any
drop policy if exists "own share links" on public.share_links;
create policy "own share links" on public.share_links
  for all to authenticated
  using (agent_id = public.current_agent_id() or public.is_admin())
  with check (agent_id = public.current_agent_id() or public.is_admin());

-- Notifications: recipient or admin-audience
drop policy if exists "read own notifications" on public.notifications;
create policy "read own notifications" on public.notifications
  for select to authenticated
  using (recipient = auth.uid() or (audience = 'admins' and public.is_admin()));
drop policy if exists "mark notifications read" on public.notifications;
create policy "mark notifications read" on public.notifications
  for update to authenticated
  using (recipient = auth.uid() or (audience = 'admins' and public.is_admin()))
  with check (recipient = auth.uid() or (audience = 'admins' and public.is_admin()));

-- Audit logs: admin read only
drop policy if exists "admin read audit" on public.audit_logs;
create policy "admin read audit" on public.audit_logs
  for select to authenticated using (public.is_admin());

-- ============================================================
-- 12) Convenience: create a default "Entire Property" group (admin action)
-- ============================================================
create or replace function public.ensure_default_group(p_property uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_cap int;
begin
  if not public.is_admin() then raise exception 'NOT_AUTHORIZED'; end if;
  select id into v_id from public.inventory_groups
   where property_id = p_property limit 1;
  if v_id is not null then return v_id; end if;
  select coalesce(max_guests, greatest(bedrooms * 2, 2)) into v_cap
    from public.properties where id = p_property;
  insert into public.inventory_groups (property_id, name, unit_type, quantity, capacity)
  values (p_property, 'Entire Property', 'unit', 1, coalesce(v_cap, 2))
  returning id into v_id;
  return v_id;
end; $$;

-- ============================================================
-- 13) Enforce public visibility at the database level
--     (anonymous visitors only see visible, non-archived properties;
--      signed-in users — admin/agents — still see everything per RLS above)
-- ============================================================
drop policy if exists "public read properties" on public.properties;
create policy "public read properties" on public.properties
  for select using (
    (visible_public = true and archived_at is null) or auth.uid() is not null
  );

drop policy if exists "public read images" on public.property_images;
create policy "public read images" on public.property_images
  for select using (visible_public = true or auth.uid() is not null);

-- Done. Verify with:
--   select count(*) from public.inventory_groups;
--   select public.group_availability('<group-id>', '2026-12-10', '2026-12-15');
