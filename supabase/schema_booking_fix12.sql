-- fix12: Complete workflow — client proposal response, booking confirmation
-- request (with override), payment deadlines/extensions/verification,
-- check-in / check-out. Follows the SwissProperty workflow diagram.

-- ============ 1) Client response on shared proposal ============
alter table public.quotations
  add column if not exists client_status text not null default 'pending',
  add column if not exists client_comment text,
  add column if not exists client_decided_at timestamptz;

do $$ begin
  alter table public.quotations add constraint quotations_client_status_chk
    check (client_status in ('pending','accepted','rejected','changes_requested'));
exception when duplicate_object then null; end $$;

-- Client (no login) responds through the secure share token.
create or replace function public.client_respond(
  p_token text, p_action text, p_comment text default null)
returns void
language plpgsql security definer set search_path = public, extensions as $$
declare l record; q record; d record; v_user uuid;
begin
  if p_action not in ('accepted','rejected','changes_requested') then
    raise exception 'BAD_ACTION';
  end if;

  select * into l from public.share_links
   where token_hash = encode(extensions.digest(p_token::text, 'sha256'::text), 'hex')
     and revoked_at is null
     and (expires_at is null or expires_at > now());
  if not found then raise exception 'LINK_INVALID'; end if;

  update public.quotations
     set client_status = p_action,
         client_comment = nullif(trim(coalesce(p_comment,'')), ''),
         client_decided_at = now()
   where id = l.quotation_id
  returning * into q;

  select * into d from public.delegations where id = q.delegation_id;
  select user_id into v_user from public.agents where id = q.agent_id;

  if v_user is not null then
    perform public.notify(
      v_user, null,
      case p_action
        when 'accepted' then 'Client accepted proposal: ' || coalesce(d.name, q.number)
        when 'rejected' then 'Client rejected proposal: ' || coalesce(d.name, q.number)
        else 'Client requested changes: ' || coalesce(d.name, q.number) end,
      coalesce(nullif(trim(coalesce(p_comment,'')), ''), 'No comment provided.'),
      '/agent/delegations/' || q.delegation_id);
  end if;

  insert into public.audit_logs(actor, action, entity, entity_id, detail)
  values (null, 'client_respond', 'quotation', q.id::text,
          jsonb_build_object('action', p_action, 'comment', p_comment));
end $$;

grant execute on function public.client_respond(text, text, text) to anon, authenticated;

-- get_proposal now also returns the client's decision state
create or replace function public.get_proposal(p_token text)
returns jsonb language plpgsql stable security definer
set search_path = public, extensions as $$
declare l record; q record; d record; a record;
begin
  select * into l from public.share_links
   where token_hash = encode(extensions.digest(p_token::text, 'sha256'::text), 'hex')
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
    'client_status', q.client_status, 'client_comment', q.client_comment,
    'delegation', jsonb_build_object('name', d.name, 'event', d.event_name,
                                     'arrival', d.arrival, 'departure', d.departure,
                                     'guests', d.total_guests),
    'agent', jsonb_build_object('name', a.name, 'email', a.email,
                                'phone', a.phone, 'avatar', a.avatar),
    'items', (select coalesce(jsonb_agg(jsonb_build_object(
        'property_id', qi.property_id,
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

-- ============ 2) Request Booking Confirmation (replaces plain send_proposal) ============
alter table public.delegations
  add column if not exists proposal_override boolean not null default false;

create or replace function public.request_booking_confirmation(
  p_delegation uuid, p_override boolean default false)
returns void
language plpgsql security definer set search_path = public as $$
declare v_d record; v_q record; v_agent text;
begin
  select * into v_d from public.delegations where id = p_delegation;
  if not found then raise exception 'NOT_FOUND'; end if;
  if not (public.is_admin() or v_d.agent_id = public.current_agent_id()) then
    raise exception 'NOT_ALLOWED';
  end if;
  if v_d.proposal_status = 'pending' then raise exception 'ALREADY_PENDING'; end if;
  if not exists (select 1 from public.delegation_items
                 where delegation_id = p_delegation and status = 'selected') then
    raise exception 'EMPTY_BASKET';
  end if;

  -- latest quotation must be client-accepted, unless the agent overrides
  select * into v_q from public.quotations
   where delegation_id = p_delegation
   order by created_at desc limit 1;
  if not p_override then
    if v_q is null or v_q.client_status <> 'accepted' then
      raise exception 'CLIENT_NOT_APPROVED';
    end if;
  end if;

  update public.delegations
     set proposal_status = 'pending',
         proposal_sent_at = now(),
         proposal_decided_at = null,
         proposal_note = null,
         proposal_override = p_override
   where id = p_delegation;

  select name into v_agent from public.agents where id = v_d.agent_id;
  perform public.notify(
    null, 'admins',
    'Booking confirmation requested: ' || v_d.name,
    coalesce(v_agent,'An agent') ||
      case when p_override then ' (client approval overridden)' else '' end ||
      ' requests availability verification and approval.',
    '/admin/proposals');

  insert into public.audit_logs(actor, action, entity, entity_id, detail)
  values (auth.uid(), 'request_booking_confirmation', 'delegation', p_delegation::text,
          jsonb_build_object('override', p_override,
                             'client_status', coalesce(v_q.client_status,'none')));
end $$;

grant execute on function public.request_booking_confirmation(uuid, boolean) to authenticated;

-- ============ 3) Payments: deadline, extension, verification ============
alter table public.bookings
  add column if not exists payment_status text not null default 'awaiting',
  add column if not exists payment_deadline date,
  add column if not exists payment_received_minor bigint not null default 0,
  add column if not exists payment_ref text,
  add column if not exists checked_in_at timestamptz,
  add column if not exists checked_out_at timestamptz;

do $$ begin
  alter table public.bookings add constraint bookings_payment_status_chk
    check (payment_status in ('awaiting','partial','paid'));
exception when duplicate_object then null; end $$;

-- allow CheckedOut status
alter table public.bookings drop constraint if exists bookings_status_check;
alter table public.bookings add constraint bookings_status_check
  check (status in ('Confirmed','Cancelled','CheckedOut'));

create table if not exists public.booking_extensions (
  id           uuid primary key default gen_random_uuid(),
  booking_id   uuid not null references public.bookings(id) on delete cascade,
  old_deadline date,
  new_deadline date not null,
  increase_pct numeric not null default 0,
  increase_minor bigint not null default 0,
  note         text,
  actor        uuid,
  created_at   timestamptz not null default now()
);
alter table public.booking_extensions enable row level security;
drop policy if exists "ext admin" on public.booking_extensions;
create policy "ext admin" on public.booking_extensions
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "ext agent read" on public.booking_extensions;
create policy "ext agent read" on public.booking_extensions
  for select to authenticated using (
    exists (select 1 from public.bookings b
            where b.id = booking_id and b.agent_id = public.current_agent_id()));

-- configurable late-payment increase (admin edits in app_settings)
insert into public.app_settings(key, value)
values ('late_payment_increase_pct', '1')
on conflict (key) do nothing;

-- Admin: set or extend the payment deadline (optionally applying the increase)
create or replace function public.set_payment_deadline(
  p_booking uuid, p_deadline date, p_note text default null, p_apply_increase boolean default false)
returns void
language plpgsql security definer set search_path = public as $$
declare v_b record; v_pct numeric := 0; v_inc bigint := 0; v_user uuid;
begin
  if not public.is_admin() then raise exception 'NOT_ALLOWED'; end if;
  select * into v_b from public.bookings where id = p_booking;
  if not found then raise exception 'NOT_FOUND'; end if;

  if p_apply_increase then
    select coalesce(value::numeric, 1) into v_pct
      from public.app_settings where key = 'late_payment_increase_pct';
    v_inc := round(v_b.total_minor * v_pct / 100.0);
    update public.bookings set total_minor = total_minor + v_inc where id = p_booking;
    update public.invoices set total_minor = total_minor + v_inc
     where booking_id = p_booking;
  end if;

  insert into public.booking_extensions(booking_id, old_deadline, new_deadline,
    increase_pct, increase_minor, note, actor)
  values (p_booking, v_b.payment_deadline, p_deadline,
          case when p_apply_increase then v_pct else 0 end, v_inc, p_note, auth.uid());

  update public.bookings set payment_deadline = p_deadline where id = p_booking;

  select user_id into v_user from public.agents where id = v_b.agent_id;
  if v_user is not null then
    perform public.notify(v_user, null,
      'Payment deadline for ' || v_b.reference || ': ' || p_deadline::text,
      case when p_apply_increase
        then 'Deadline extended. A ' || v_pct || '% increase was applied.'
        else coalesce(p_note, 'Please complete payment before the deadline.') end,
      '/agent/bookings');
  end if;

  insert into public.audit_logs(actor, action, entity, entity_id, detail)
  values (auth.uid(), 'set_payment_deadline', 'booking', p_booking::text,
          jsonb_build_object('deadline', p_deadline, 'increase_minor', v_inc, 'note', p_note));
end $$;

-- Admin: record a received payment (partial or full)
create or replace function public.record_payment(
  p_booking uuid, p_amount_minor bigint, p_ref text default null)
returns void
language plpgsql security definer set search_path = public as $$
declare v_b record; v_user uuid; v_new bigint;
begin
  if not public.is_admin() then raise exception 'NOT_ALLOWED'; end if;
  if coalesce(p_amount_minor, 0) <= 0 then raise exception 'BAD_AMOUNT'; end if;
  select * into v_b from public.bookings where id = p_booking for update;
  if not found then raise exception 'NOT_FOUND'; end if;

  v_new := v_b.payment_received_minor + p_amount_minor;
  update public.bookings
     set payment_received_minor = v_new,
         payment_ref = coalesce(p_ref, payment_ref),
         payment_status = case when v_new >= total_minor then 'paid' else 'partial' end
   where id = p_booking;

  if v_new >= v_b.total_minor then
    update public.invoices set status = 'Paid' where booking_id = p_booking;
  end if;

  select user_id into v_user from public.agents where id = v_b.agent_id;
  if v_user is not null then
    perform public.notify(v_user, null,
      case when v_new >= v_b.total_minor
        then 'Booking ' || v_b.reference || ' fully paid — confirmed'
        else 'Partial payment recorded for ' || v_b.reference end,
      'Received so far: CHF ' || to_char(v_new / 100.0, 'FM999G999G990D00'),
      '/agent/bookings');
  end if;

  insert into public.audit_logs(actor, action, entity, entity_id, detail)
  values (auth.uid(), 'record_payment', 'booking', p_booking::text,
          jsonb_build_object('amount_minor', p_amount_minor, 'ref', p_ref, 'received', v_new));
end $$;

-- ============ 4) Check-in / Check-out ============
create or replace function public.mark_check_in(p_booking uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'NOT_ALLOWED'; end if;
  update public.bookings set checked_in_at = now()
   where id = p_booking and status = 'Confirmed';
  insert into public.audit_logs(actor, action, entity, entity_id)
  values (auth.uid(), 'check_in', 'booking', p_booking::text);
end $$;

create or replace function public.mark_check_out(p_booking uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'NOT_ALLOWED'; end if;
  update public.bookings set checked_out_at = now(), status = 'CheckedOut'
   where id = p_booking and status = 'Confirmed';
  insert into public.audit_logs(actor, action, entity, entity_id)
  values (auth.uid(), 'check_out', 'booking', p_booking::text);
end $$;

grant execute on function public.set_payment_deadline(uuid, date, text, boolean) to authenticated;
grant execute on function public.record_payment(uuid, bigint, text) to authenticated;
grant execute on function public.mark_check_in(uuid) to authenticated;
grant execute on function public.mark_check_out(uuid) to authenticated;
