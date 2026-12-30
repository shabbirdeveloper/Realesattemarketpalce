-- ============================================================
-- fix35: CONTRACT, SIGNATURES, INVOICES (design 40, from the client's call of 26 Dec 2026)
--
--   offer open        → the contract is written as a draft with every amount
--   agent accepts     → dates reserved (fix31), contract issued
--   client signs      → from now on nobody can withdraw
--   Rebook signs      → contract final and frozen; booking invoice and deposit invoice are issued
--   admin             → marks an invoice as paid (never automatic, never by the AI)
--
-- Every step is a database function. The browser never writes to these tables.
-- Needs: fix31. Run once in the SQL Editor, safe to re-run. Adds two tables and two columns,
-- changes no existing booking, price or property.
-- ============================================================

-- ---------- amounts that are the same for every contract (the admin can change them here) ----------
insert into public.app_settings (key, value) values
  ('cleaning_fee', '250'),   -- CHF once per stay
  ('guest_tax', '5.90'),     -- CHF per guest and night (Davos visitor's tax)
  ('vat_lodging', '3.8')     -- % on the rent
on conflict (key) do nothing;

create or replace function public.num_setting(p_key text, p_default numeric)
returns numeric language sql stable security definer set search_path = public as $$
  select coalesce((select case when value ~ '^\d{1,6}(\.\d{1,4})?$' then value::numeric end from public.app_settings where key = p_key), p_default);
$$;

-- ---------- tables ----------
alter table public.booking_requests add column if not exists late_at   timestamptz; -- no answer for 2 days, the agent was told
alter table public.booking_requests add column if not exists closed_by text;        -- 'agent' | 'admin' when it was withdrawn

create table if not exists public.booking_contracts (
  request_id       uuid primary key references public.booking_requests(id) on delete cascade,
  number           text not null unique,
  state            text not null default 'draft' check (state in ('draft', 'issued', 'client_signed', 'final', 'void')),
  amounts          jsonb not null,                 -- in rappen, frozen with the first signature
  facts            jsonb not null,                 -- the property as it was
  client_name      text not null default '' check (length(client_name) <= 120),
  client_email     text not null default '' check (length(client_email) <= 160),
  guest_names      text[] not null default '{}',
  issued_at        timestamptz,
  client_sign      jsonb,                          -- { name, kind, image, at, user }
  landlord_sign    jsonb,
  client_signed_at timestamptz,
  final_at         timestamptz,
  fingerprint      text,                           -- SHA-256 of what was signed
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create table if not exists public.booking_invoices (
  id           uuid primary key default gen_random_uuid(),
  request_id   uuid not null references public.booking_contracts(request_id) on delete cascade,
  kind         text not null check (kind in ('INV', 'DEP')),
  number       text not null unique,
  amount_minor bigint not null check (amount_minor > 0),
  issued_on    date not null default current_date,
  due_on       date not null,
  paid_at      timestamptz,
  paid_by      uuid,
  unique (request_id, kind)
);

alter table public.booking_contracts enable row level security;
alter table public.booking_invoices  enable row level security;
drop policy if exists "read own contracts" on public.booking_contracts;
create policy "read own contracts" on public.booking_contracts for select to authenticated
  using (request_id in (select id from public.booking_requests));            -- under the rules of fix31: own requests, or admin
drop policy if exists "read own booking invoices" on public.booking_invoices;
create policy "read own booking invoices" on public.booking_invoices for select to authenticated
  using (request_id in (select id from public.booking_requests));
revoke all on public.booking_contracts, public.booking_invoices from anon, public, authenticated;
grant select on public.booking_contracts, public.booking_invoices to authenticated;

-- ---------- helpers (internal) ----------
/* Rent, cleaning, VAT on the rent, visitor's tax and deposit, all in rappen. */
create or replace function public.contract_amounts(p_rent bigint, p_deposit bigint, p_guests int, p_in date, p_out date)
returns jsonb language sql stable security definer set search_path = public as $$
  with x as (
    select p_out - p_in as n, greatest(coalesce(p_guests, 1), 1) as g,
           round(public.num_setting('cleaning_fee', 250) * 100)::bigint as clean,
           round(p_rent * public.num_setting('vat_lodging', 3.8) / 100)::bigint as vat,
           public.num_setting('vat_lodging', 3.8) as rate, public.num_setting('guest_tax', 5.90) as tax1)
  select jsonb_build_object('nights', n, 'guests', g, 'rent', p_rent, 'cleaning', clean, 'vat_rate', rate, 'vat', vat,
    'tax_rate', tax1, 'tax', round(tax1 * 100 * g * n)::bigint, 'deposit', coalesce(p_deposit, 0),
    'total', p_rent + clean + vat + round(tax1 * 100 * g * n)::bigint) from x;
$$;
create or replace function public.contract_print(p_request uuid)
returns text language sql stable security definer set search_path = public, extensions as $$
  select encode(digest(concat_ws('|', c.number, c.amounts::text, c.facts::text, c.client_name, r.check_in, r.check_out, coalesce(r.conditions, '')), 'sha256'), 'hex')
  from public.booking_contracts c join public.booking_requests r on r.id = c.request_id where c.request_id = p_request;
$$;
create or replace function public.add_workdays(p_from date, p_days int)
returns date language plpgsql immutable set search_path = public as $$
declare d date := p_from; n int := p_days;
begin
  while n > 0 loop d := d + 1; if extract(isodow from d) < 6 then n := n - 1; end if; end loop;
  return d;
end $$;
/* one line in the history, plus the bell of the other side */
create or replace function public.contract_log(p_request uuid, p_kind text, p_text text, p_tell text, p_title text, p_body text default null)
returns void language plpgsql security definer set search_path = public as $$
declare r record; v_user uuid;
begin
  select * into r from public.booking_requests where id = p_request;
  insert into public.booking_request_log (request_id, status, text, actor) values (p_request, p_kind, left(p_text, 500), auth.uid());
  insert into public.audit_logs (actor, action, entity, entity_id, detail)
  values (auth.uid(), 'booking_contract.' || p_kind, 'booking_request', p_request::text, jsonb_build_object('reference', r.reference));
  if p_tell in ('agent', 'both') then
    select user_id into v_user from public.agents where id = r.agent_id;
    if v_user is not null then perform public.notify(v_user, null, p_title, r.property_title || coalesce(': ' || p_body, ''), '/booking/' || p_request); end if;
  end if;
  if p_tell in ('admin', 'both') then perform public.notify(null, 'admins', p_title, r.property_title || coalesce(': ' || p_body, ''), '/booking/' || p_request); end if;
end $$;

/* The contract follows the request: draft with the offer, issued with the acceptance, void when it is closed. */
create or replace function public.contract_follow()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_state text; p record; v_client text;
begin
  if new.status = old.status then return new; end if;
  select state into v_state from public.booking_contracts where request_id = new.id for update;
  if v_state in ('client_signed', 'final') then raise exception 'SIGNED'; end if; -- a signed contract cannot be withdrawn, also not by the admin
  if new.status = 'offered' then
    select title, address, location, property_type, bedrooms, bathrooms, max_guests into p from public.properties where id = new.property_id;
    select coalesce(nullif(trim(d.client_name), ''), d.name) into v_client from public.delegations d where d.id = new.delegation_id;
    insert into public.booking_contracts (request_id, number, amounts, facts, client_name)
    values (new.id, 'C' || substr(new.reference, 3), public.contract_amounts(new.price_minor, new.deposit_minor, new.guests, new.check_in, new.check_out),
            jsonb_build_object('title', p.title, 'address', p.address, 'location', p.location, 'type', p.property_type, 'bedrooms', p.bedrooms, 'bathrooms', p.bathrooms, 'max_guests', p.max_guests),
            left(coalesce(v_client, ''), 120))
    on conflict (request_id) do update set state = 'draft', amounts = excluded.amounts, facts = excluded.facts, issued_at = null, updated_at = now();
  elsif new.status = 'accepted' then
    update public.booking_contracts set state = 'issued', issued_at = now(), updated_at = now() where request_id = new.id;
  else
    update public.booking_contracts set state = 'void', updated_at = now() where request_id = new.id and state in ('draft', 'issued');
  end if;
  return new;
end $$;
drop trigger if exists contract_follow on public.booking_requests;
create trigger contract_follow after update of status on public.booking_requests for each row execute function public.contract_follow();

-- requests that were already open or accepted before this file
insert into public.booking_contracts (request_id, number, state, amounts, facts, client_name, issued_at)
select r.id, 'C' || substr(r.reference, 3), case r.status when 'accepted' then 'issued' else 'draft' end,
       public.contract_amounts(r.price_minor, r.deposit_minor, r.guests, r.check_in, r.check_out),
       jsonb_build_object('title', p.title, 'address', p.address, 'location', p.location, 'type', p.property_type, 'bedrooms', p.bedrooms, 'bathrooms', p.bathrooms, 'max_guests', p.max_guests),
       left(coalesce(nullif(trim(d.client_name), ''), d.name, ''), 120), case r.status when 'accepted' then r.decided_at end
from public.booking_requests r join public.properties p on p.id = r.property_id left join public.delegations d on d.id = r.delegation_id
where r.status in ('offered', 'accepted') and r.price_minor is not null
on conflict (request_id) do nothing;

-- ---------- the bell: clear titles, and every message opens its booking ----------
-- (as in fix31, only the words and the link are new)
create or replace function public.move_request(p_id uuid, p_to text, p_text text, p_tell text default 'agent')
returns void language plpgsql security definer set search_path = public as $$
declare r record; v_user uuid; v_a text; v_l text;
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
  v_a := case p_to when 'offered' then case when r.status = 'offered' then 'New time to accept' else 'Booking request accepted' end
    when 'accepted' then 'Contract ready to sign' when 'unavailable' then 'Booking request rejected'
    when 'expired' then 'Contract expired' when 'cancelled' then 'Booking withdrawn' when 'review' then 'The owner has answered' else 'Booking request' end;
  v_l := case p_to when 'accepted' then 'The client accepted the contract' when 'declined' then 'Contract rejected' when 'unavailable' then 'Booking request rejected'
    when 'expired' then 'Contract expired' when 'cancelled' then 'Booking withdrawn' when 'review' then 'Vendor answer to check' else 'Booking request' end;
  if p_tell in ('agent', 'both') then
    select user_id into v_user from public.agents where id = r.agent_id;
    if v_user is not null then perform public.notify(v_user, null, v_a, r.property_title || ': ' || left(p_text, 120), '/booking/' || p_id); end if;
  end if;
  if p_tell in ('admin', 'both') then
    perform public.notify(null, 'admins', v_l, r.property_title || ': ' || left(p_text, 120), case when p_to = 'review' then '/admin/booking-requests' else '/booking/' || p_id end);
  end if;
end $$;

/* Withdraw: both sides until the first signature (the trigger above refuses it afterwards with SIGNED). */
create or replace function public.cancel_booking_request(p_request uuid, p_reason text default '')
returns void language plpgsql security definer set search_path = public as $$
declare r record; v_side text := case when public.is_admin() then 'admin' else 'agent' end;
begin
  select * into r from public.booking_requests where id = p_request for update;
  if not found or not (v_side = 'admin' or r.agent_id = public.current_agent_id()) then raise exception 'NOT_ALLOWED'; end if;
  update public.booking_requests set closed_by = v_side where id = p_request;
  perform public.move_request(p_request, 'cancelled', case v_side when 'admin' then 'Withdrawn by the landlord' else 'Withdrawn by the client' end
    || case when trim(coalesce(p_reason, '')) <> '' then ': ' || trim(p_reason) else '' end, 'both');
  if r.reservation_id is not null then
    update public.booking_requests set reservation_id = null where id = p_request;
    delete from public.unit_reservations where id = r.reservation_id;
  end if;
end $$;

/* As in fix31, plus: after 2 days without an answer the agent is told once. */
create or replace function public.expire_offers()
returns int language plpgsql security definer set search_path = public as $$
declare x record; n int := 0;
begin
  for x in select id from public.booking_requests where status = 'offered' and offer_expires_at <= now() order by offer_expires_at limit 200 for update skip locked loop
    perform public.move_request(x.id, 'expired', 'The offer has expired', 'both');
    perform public.emit_event('booking.offer.expired', 'booking_request', x.id, 'expired:' || x.id || ':' || gen_random_uuid());
    n := n + 1;
  end loop;
  for x in select id from public.booking_requests where status in ('pending', 'awaiting_vendor', 'review') and late_at is null
           and created_at <= now() - interval '2 days' order by created_at limit 200 for update skip locked loop
    update public.booking_requests set late_at = now() where id = x.id;
    perform public.contract_log(x.id, 'late', 'No answer from the landlord for 2 days', 'agent', 'No answer from the landlord yet', 'you can withdraw the request');
  end loop;
  return n;
end $$;

-- ---------- signing ----------
/* The agent signs for the client, then the admin for the landlord side. p_image: a picture of a signature on paper (PNG).
   Only the signed-in person can do this for themselves. Errors: NOT_ALLOWED BAD_NAME BAD_IMAGE NOT_OPEN CHANGED */
create or replace function public.sign_contract(p_request uuid, p_name text, p_image text default null)
returns text language plpgsql security definer set search_path = public as $$
declare r record; c record; v_admin boolean := public.is_admin(); v_name text := regexp_replace(trim(coalesce(p_name, '')), '\s+', ' ', 'g'); s jsonb; v_due date;
begin
  if auth.uid() is null then raise exception 'NOT_ALLOWED'; end if;
  select * into r from public.booking_requests where id = p_request for update;
  if not found or not (v_admin or (r.agent_id = public.current_agent_id() and public.is_active_agent())) then raise exception 'NOT_ALLOWED'; end if;
  if length(v_name) not between 3 and 60 or v_name ~ '[<>]' then raise exception 'BAD_NAME'; end if;
  if p_image is not null and (length(p_image) > 400000 or p_image !~ '^data:image/png;base64,[A-Za-z0-9+/]+=*$') then raise exception 'BAD_IMAGE'; end if;
  select * into c from public.booking_contracts where request_id = p_request for update;
  if not found or r.status <> 'accepted' or c.state <> (case when v_admin then 'client_signed' else 'issued' end) then raise exception 'NOT_OPEN'; end if;
  s := jsonb_strip_nulls(jsonb_build_object('name', v_name, 'kind', case when p_image is null then 'digital' else 'physical' end, 'image', p_image, 'at', now(), 'user', auth.uid()));

  if not v_admin then
    update public.booking_contracts set state = 'client_signed', client_sign = s, client_signed_at = now(), fingerprint = public.contract_print(p_request), updated_at = now()
     where request_id = p_request;
    perform public.contract_log(p_request, 'signed', 'Contract signed by the client', 'admin', 'Contract signed by the client', 'your signature completes the booking');
    return 'client_signed';
  end if;

  if c.fingerprint is distinct from public.contract_print(p_request) then raise exception 'CHANGED'; end if;
  update public.booking_contracts set state = 'final', landlord_sign = s, final_at = now(), updated_at = now() where request_id = p_request;
  v_due := public.add_workdays(current_date, 2);
  insert into public.booking_invoices (request_id, kind, number, amount_minor, due_on)
  select p_request, k, k || substr(r.reference, 3), a, v_due
    from (values ('INV', (c.amounts ->> 'total')::bigint), ('DEP', (c.amounts ->> 'deposit')::bigint)) v(k, a) where a > 0
  on conflict (request_id, kind) do nothing;
  perform public.contract_log(p_request, 'booked', 'Contract signed by the landlord and frozen', 'agent', 'Contract signed by both sides', 'the property is booked for you');
  perform public.contract_log(p_request, 'invoices', 'Invoices issued', 'agent', 'Invoices issued', 'due ' || to_char(v_due, 'DD.MM.YYYY'));
  return 'final';
end $$;

/* Client name and e-mail until the first signature; the names of the guests at any time. null = leave as it is. */
create or replace function public.set_booking_people(p_request uuid, p_client text default null, p_email text default null, p_names text[] default null)
returns void language plpgsql security definer set search_path = public as $$
declare r record; c record;
begin
  select * into r from public.booking_requests where id = p_request;
  if not found or not (public.is_admin() or (r.agent_id = public.current_agent_id() and public.is_active_agent())) then raise exception 'NOT_ALLOWED'; end if;
  select * into c from public.booking_contracts where request_id = p_request for update;
  if not found or c.state = 'void' then raise exception 'NOT_OPEN'; end if;
  if p_client is not null and c.state not in ('draft', 'issued') and trim(p_client) <> c.client_name then raise exception 'SIGNED'; end if;
  if coalesce(p_client, '') ~ '[<>]' or length(coalesce(p_client, '')) > 120 then raise exception 'BAD_NAME'; end if;
  if coalesce(p_email, '') <> '' and (length(p_email) > 160 or p_email !~ '^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]{2,}$') then raise exception 'BAD_EMAIL'; end if;
  if p_names is not null and (cardinality(p_names) > 200 or exists (select 1 from unnest(p_names) n where length(n) > 60 or n ~ '[<>]')) then raise exception 'BAD_NAME'; end if;
  update public.booking_contracts set client_name = coalesce(trim(p_client), client_name), client_email = coalesce(trim(p_email), client_email),
         guest_names = coalesce(p_names, guest_names), updated_at = now() where request_id = p_request;
end $$;

/* Only the admin says that money has arrived. */
create or replace function public.mark_booking_invoice(p_invoice uuid, p_paid boolean)
returns void language plpgsql security definer set search_path = public as $$
declare i record;
begin
  if not public.is_admin() then raise exception 'NOT_ALLOWED'; end if;
  select * into i from public.booking_invoices where id = p_invoice for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if (i.paid_at is not null) = p_paid then return; end if;
  update public.booking_invoices set paid_at = case when p_paid then now() end, paid_by = case when p_paid then auth.uid() end where id = p_invoice;
  perform public.contract_log(i.request_id, case when p_paid then 'paid' else 'unpaid' end,
    case i.kind when 'INV' then 'Booking invoice ' else 'Security deposit ' end || case when p_paid then 'paid' else 'marked as not paid' end,
    case when p_paid then 'agent' else 'none' end, 'Payment received', i.number);
end $$;

-- ---------- who may call what ----------
do $$ declare f text; begin
  foreach f in array array['num_setting(text, numeric)', 'contract_amounts(bigint, bigint, int, date, date)', 'contract_print(uuid)', 'contract_log(uuid, text, text, text, text, text)',
    'contract_follow()', 'add_workdays(date, int)', 'move_request(uuid, text, text, text)', 'expire_offers()'] loop
    execute format('revoke execute on function public.%s from public, anon, authenticated', f);
  end loop;
  foreach f in array array['sign_contract(uuid, text, text)', 'set_booking_people(uuid, text, text, text[])', 'mark_booking_invoice(uuid, boolean)', 'cancel_booking_request(uuid, text)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

-- ---------- status on the property cards ----------
-- as in fix31, plus: contract final and every invoice paid → Booked
create or replace function public.property_stages()
returns table (property_id uuid, stage text)
language sql stable security definer set search_path = public as $$
  with s as (
    select bi.property_id, 5 as rank from public.booking_items bi join public.bookings b on b.id = bi.booking_id
     where b.status <> 'Cancelled' and b.payment_status = 'paid'
    union all
    select r.property_id, 5 from public.booking_requests r join public.booking_contracts c on c.request_id = r.id and c.state = 'final'
     where r.status = 'accepted' and r.check_out > current_date and not exists (select 1 from public.booking_invoices i where i.request_id = r.id and i.paid_at is null)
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

notify pgrst, 'reload schema';
select 'fix35 applied' as status;
