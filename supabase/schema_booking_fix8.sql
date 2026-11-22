-- ============================================================
-- FIX 8 — Edit / Remove a single property inside a booking.
--  • remove_booking_item: releases that property's dates,
--    recalculates booking + invoice totals; cancels the booking
--    if it was the last item.
--  • update_booking_item: change dates/units with a fresh
--    availability check (all-or-nothing, no double booking).
-- Run once in Supabase SQL Editor.
-- ============================================================

create or replace function public.remove_booking_item(p_item uuid)
returns jsonb
language plpgsql security definer
set search_path = public, extensions as $$
declare
  v_it record; v_b record; v_total bigint; v_left int;
begin
  select bi.*, b.agent_id, b.status, b.reference, b.id as booking_id
    into v_it
  from public.booking_items bi
  join public.bookings b on b.id = bi.booking_id
  where bi.id = p_item;
  if not found then raise exception 'ITEM_NOT_FOUND'; end if;
  if not (public.is_admin() or v_it.agent_id = public.current_agent_id()) then
    raise exception 'NOT_ALLOWED';
  end if;
  if v_it.status <> 'Confirmed' then raise exception 'BOOKING_NOT_ACTIVE'; end if;

  -- release this item's inventory
  delete from public.unit_reservations where booking_item_id = p_item;
  delete from public.booking_items where id = p_item;

  select count(*), coalesce(sum(line_total_minor), 0)
    into v_left, v_total
  from public.booking_items where booking_id = v_it.booking_id;

  if v_left = 0 then
    update public.bookings set status = 'Cancelled', total_minor = 0
     where id = v_it.booking_id;
    update public.invoices set total_minor = 0
     where booking_id = v_it.booking_id;
  else
    update public.bookings set total_minor = v_total where id = v_it.booking_id;
    update public.invoices set total_minor = v_total
     where booking_id = v_it.booking_id;
    delete from public.invoice_items ii
    using public.invoices inv
    where inv.id = ii.invoice_id
      and inv.booking_id = v_it.booking_id
      and ii.description like v_it.property_title || '%';
  end if;

  insert into public.audit_logs(actor, action, entity, entity_id, detail)
  values (auth.uid(), 'remove_booking_item', 'booking', v_it.booking_id::text,
          jsonb_build_object('item', p_item, 'title', v_it.property_title));

  return jsonb_build_object('ok', true, 'items_left', v_left,
                            'total_minor', v_total);
end $$;

grant execute on function public.remove_booking_item(uuid) to authenticated;

create or replace function public.update_booking_item(
  p_item uuid, p_in date, p_out date, p_units int)
returns jsonb
language plpgsql security definer
set search_path = public, extensions as $$
declare
  v_it record; v_nights int; v_line bigint; v_total bigint;
  v_unit record; v_got int := 0;
begin
  if p_out <= p_in then raise exception 'BAD_RANGE'; end if;
  if p_units < 1 then raise exception 'BAD_UNITS'; end if;

  select bi.*, b.agent_id, b.status, b.id as booking_id
    into v_it
  from public.booking_items bi
  join public.bookings b on b.id = bi.booking_id
  where bi.id = p_item;
  if not found then raise exception 'ITEM_NOT_FOUND'; end if;
  if not (public.is_admin() or v_it.agent_id = public.current_agent_id()) then
    raise exception 'NOT_ALLOWED';
  end if;
  if v_it.status <> 'Confirmed' then raise exception 'BOOKING_NOT_ACTIVE'; end if;
  if v_it.group_id is null then raise exception 'NO_INVENTORY_GROUP'; end if;

  -- release the old reservations (rolls back automatically on failure below)
  delete from public.unit_reservations where booking_item_id = p_item;

  -- grab fresh units for the new range — atomic, double-booking safe
  for v_unit in
    select u.id from public.inventory_units u
    where u.group_id = v_it.group_id and u.active
      and not exists (
        select 1 from public.unit_reservations r
        where r.unit_id = u.id
          and r.stay && daterange(p_in, p_out, '[)'))
    order by u.unit_no
    for update of u skip locked
  loop
    exit when v_got >= p_units;
    insert into public.unit_reservations(unit_id, booking_item_id, kind, stay)
    values (v_unit.id, p_item, 'booking', daterange(p_in, p_out, '[)'));
    v_got := v_got + 1;
  end loop;

  if v_got < p_units then
    raise exception 'NO_AVAILABILITY: only % unit(s) free for these dates', v_got;
  end if;

  -- recompute line total from the booked rate snapshot
  v_nights := p_out - p_in;
  if v_it.basis = 'night' then
    v_line := v_it.unit_price_minor * p_units * v_nights;
  else
    v_line := v_it.unit_price_minor * p_units;
  end if;

  update public.booking_items
     set check_in = p_in, check_out = p_out,
         units = p_units, line_total_minor = v_line
   where id = p_item;

  select coalesce(sum(line_total_minor), 0) into v_total
  from public.booking_items where booking_id = v_it.booking_id;
  update public.bookings set total_minor = v_total where id = v_it.booking_id;
  update public.invoices set total_minor = v_total
   where booking_id = v_it.booking_id;

  insert into public.audit_logs(actor, action, entity, entity_id, detail)
  values (auth.uid(), 'update_booking_item', 'booking', v_it.booking_id::text,
          jsonb_build_object('item', p_item, 'in', p_in, 'out', p_out, 'units', p_units));

  return jsonb_build_object('ok', true, 'line_total_minor', v_line,
                            'total_minor', v_total);
end $$;

grant execute on function public.update_booking_item(uuid, date, date, int) to authenticated;
