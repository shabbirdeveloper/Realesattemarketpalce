-- ============================================================
-- FIX 5 — Availability Calendar, date blocking, booking
--         cancellation and Occupancy & Revenue report.
-- Run the whole file once in Supabase SQL Editor.
-- ============================================================

-- ------------------------------------------------------------
-- 1) CANCEL BOOKING — frees the dates atomically.
--    Admin can cancel any booking; an agent only their own.
-- ------------------------------------------------------------
create or replace function public.cancel_booking(p_booking uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_b record;
begin
  select * into v_b from public.bookings where id = p_booking for update;
  if not found then raise exception 'BOOKING_NOT_FOUND'; end if;
  if v_b.status = 'Cancelled' then
    return jsonb_build_object('ok', true, 'already', true);
  end if;

  if not (public.is_admin() or v_b.agent_id = public.current_agent_id()) then
    raise exception 'NOT_ALLOWED';
  end if;

  update public.bookings set status = 'Cancelled' where id = p_booking;

  -- release the inventory
  delete from public.unit_reservations ur
  using public.booking_items bi
  where bi.booking_id = p_booking
    and ur.booking_item_id = bi.id;

  -- mark delegation items back to selected (if they came from one)
  update public.delegation_items di
  set status = 'selected'
  from public.booking_items bi
  where bi.booking_id = p_booking
    and di.delegation_id = v_b.delegation_id
    and di.property_id = bi.property_id
    and di.status = 'booked';

  perform public.notify(
    null, 'admins',
    'Booking ' || v_b.reference || ' cancelled',
    'Dates are available again.', '/admin/bookings');
  if v_b.agent_id is not null then
    perform public.notify(
      (select user_id from public.agents where id = v_b.agent_id),
      null,
      'Booking ' || v_b.reference || ' was cancelled',
      'The reserved dates have been released.', '/agent/bookings');
  end if;

  insert into public.audit_logs(actor, action, entity, entity_id, detail)
  values (auth.uid(), 'cancel_booking', 'booking', p_booking::text,
          jsonb_build_object('reference', v_b.reference));

  return jsonb_build_object('ok', true, 'reference', v_b.reference);
end $$;

grant execute on function public.cancel_booking(uuid) to authenticated;

-- ------------------------------------------------------------
-- 2) ADMIN BLOCK DATES — blocks ALL free units of a group for
--    a range (maintenance / external booking). Units that are
--    already booked in that range are skipped, not errors.
-- ------------------------------------------------------------
create or replace function public.admin_block_dates(
  p_group uuid, p_from date, p_to date, p_note text default null)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_unit record;
  v_blocked int := 0;
  v_skipped int := 0;
begin
  if not public.is_admin() then raise exception 'NOT_ALLOWED'; end if;
  if p_to <= p_from then raise exception 'BAD_RANGE'; end if;

  for v_unit in
    select u.id from public.inventory_units u
    where u.group_id = p_group and u.active
  loop
    begin
      insert into public.unit_reservations(unit_id, kind, stay, note)
      values (v_unit.id, 'block', daterange(p_from, p_to, '[)'),
              coalesce(p_note, 'Blocked by admin'));
      v_blocked := v_blocked + 1;
    exception when exclusion_violation then
      v_skipped := v_skipped + 1;
    end;
  end loop;

  return jsonb_build_object('ok', true, 'blocked', v_blocked, 'skipped', v_skipped);
end $$;

grant execute on function public.admin_block_dates(uuid, date, date, text) to authenticated;

-- unblock = delete one block row (admin only)
create or replace function public.admin_unblock(p_reservation uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  if not public.is_admin() then raise exception 'NOT_ALLOWED'; end if;
  delete from public.unit_reservations
  where id = p_reservation and kind in ('block','maintenance');
  return jsonb_build_object('ok', true);
end $$;

grant execute on function public.admin_unblock(uuid) to authenticated;

-- ------------------------------------------------------------
-- 3) PROPERTY CALENDAR — every reservation touching a window,
--    with booking reference + agent name for tooltips.
-- ------------------------------------------------------------
create or replace function public.get_property_calendar(
  p_property uuid, p_from date, p_to date)
returns jsonb
language sql
security definer
set search_path = public, extensions
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'reservation_id', ur.id,
    'group_id',   g.id,
    'group_name', g.name,
    'unit_label', 'Unit ' || u.unit_no,
    'kind',       ur.kind,
    'check_in',   lower(ur.stay),
    'check_out',  upper(ur.stay),
    'note',       ur.note,
    'reference',  b.reference,
    'booking_id', b.id,
    'status',     b.status,
    'agent_name', a.name
  ) order by lower(ur.stay)), '[]'::jsonb)
  from public.unit_reservations ur
  join public.inventory_units u  on u.id = ur.unit_id
  join public.inventory_groups g on g.id = u.group_id
  left join public.booking_items bi on bi.id = ur.booking_item_id
  left join public.bookings b       on b.id = bi.booking_id
  left join public.agents a         on a.id = b.agent_id
  where g.property_id = p_property
    and ur.stay && daterange(p_from, p_to, '[)')
    and (public.is_admin() or public.is_active_agent());
$$;

grant execute on function public.get_property_calendar(uuid, date, date) to authenticated;

-- ------------------------------------------------------------
-- 4) OCCUPANCY & REVENUE REPORT (admin only)
-- ------------------------------------------------------------
create or replace function public.occupancy_report(p_from date, p_to date)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_days int := greatest(p_to - p_from, 1);
  v_total_units int;
  v_booked_nights bigint;
  v_blocked_nights bigint;
begin
  if not public.is_admin() then raise exception 'NOT_ALLOWED'; end if;

  select count(*) into v_total_units
  from public.inventory_units u
  join public.inventory_groups g on g.id = u.group_id
  where u.active and g.active;

  select coalesce(sum(upper(ur.stay * daterange(p_from, p_to, '[)'))
                    - lower(ur.stay * daterange(p_from, p_to, '[)'))), 0)
  into v_booked_nights
  from public.unit_reservations ur
  left join public.booking_items bi on bi.id = ur.booking_item_id
  left join public.bookings b on b.id = bi.booking_id
  where ur.kind = 'booking'
    and (b.status is null or b.status = 'Confirmed')
    and ur.stay && daterange(p_from, p_to, '[)');

  select coalesce(sum(upper(ur.stay * daterange(p_from, p_to, '[)'))
                    - lower(ur.stay * daterange(p_from, p_to, '[)'))), 0)
  into v_blocked_nights
  from public.unit_reservations ur
  where ur.kind in ('block','maintenance')
    and ur.stay && daterange(p_from, p_to, '[)');

  return jsonb_build_object(
    'from', p_from, 'to', p_to, 'days', v_days,
    'total_units', v_total_units,
    'booked_nights', v_booked_nights,
    'blocked_nights', v_blocked_nights,
    'occupancy_pct',
      case when v_total_units > 0
        then round(100.0 * v_booked_nights / (v_total_units * v_days), 1)
        else 0 end,
    'bookings', (
      select jsonb_build_object(
        'count', count(*),
        'revenue_minor', coalesce(sum(total_minor), 0),
        'cancelled', count(*) filter (where status = 'Cancelled'))
      from public.bookings
      where created_at >= p_from and created_at < p_to + 1),
    'arrivals', (
      select count(*) from public.booking_items bi
      join public.bookings b on b.id = bi.booking_id
      where b.status = 'Confirmed'
        and bi.check_in >= p_from and bi.check_in < p_to),
    'top_properties', (
      select coalesce(jsonb_agg(t), '[]'::jsonb) from (
        select bi.property_title as title,
               count(distinct bi.booking_id) as bookings,
               sum(bi.line_total_minor) as revenue_minor,
               sum((least(bi.check_out, p_to) - greatest(bi.check_in, p_from)) * bi.units) as nights
        from public.booking_items bi
        join public.bookings b on b.id = bi.booking_id
        where b.status = 'Confirmed'
          and bi.check_in < p_to and bi.check_out > p_from
        group by bi.property_title
        order by revenue_minor desc nulls last
        limit 10) t),
    'top_agents', (
      select coalesce(jsonb_agg(t), '[]'::jsonb) from (
        select a.name, count(*) as bookings,
               sum(b.total_minor) as revenue_minor
        from public.bookings b
        join public.agents a on a.id = b.agent_id
        where b.status = 'Confirmed'
          and b.created_at >= p_from and b.created_at < p_to + 1
        group by a.name
        order by revenue_minor desc nulls last
        limit 5) t)
  );
end $$;

grant execute on function public.occupancy_report(date, date) to authenticated;
