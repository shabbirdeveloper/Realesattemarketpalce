-- ============================================================
-- FIX 9 — Replace a property inside a confirmed booking with a
-- different property (same dates), atomically:
-- old dates released + new property booked in one transaction.
-- Run once in Supabase SQL Editor.
-- ============================================================

create or replace function public.replace_booking_item(
  p_item uuid, p_group uuid, p_units int default null)
returns jsonb
language plpgsql security definer
set search_path = public, extensions as $$
declare
  v_old record; v_g record; v_p record; v_rate record;
  v_units int; v_nights int; v_line bigint; v_total bigint;
  v_unit record; v_got int := 0; v_new uuid;
begin
  -- old item + auth
  select bi.*, b.agent_id, b.status, b.id as booking_id, b.reference
    into v_old
  from public.booking_items bi
  join public.bookings b on b.id = bi.booking_id
  where bi.id = p_item;
  if not found then raise exception 'ITEM_NOT_FOUND'; end if;
  if not (public.is_admin() or v_old.agent_id = public.current_agent_id()) then
    raise exception 'NOT_ALLOWED';
  end if;
  if v_old.status <> 'Confirmed' then raise exception 'BOOKING_NOT_ACTIVE'; end if;

  v_units := coalesce(p_units, v_old.units);
  if v_units < 1 then raise exception 'BAD_UNITS'; end if;

  -- new group / property / rate
  select * into v_g from public.inventory_groups where id = p_group and active;
  if not found then raise exception 'GROUP_NOT_FOUND'; end if;
  select * into v_p from public.properties where id = v_g.property_id;
  if v_p.archived_at is not null or not v_p.visible_agents then
    raise exception 'PROPERTY_NOT_AVAILABLE';
  end if;
  select * into v_rate from public.rate_cards
   where group_id = p_group and active
   order by created_at desc limit 1;
  if not found then raise exception 'PRICE_MISSING: set a rate for this room/unit first'; end if;

  -- release old
  delete from public.unit_reservations where booking_item_id = p_item;

  -- price for new item over the SAME dates
  v_nights := v_old.check_out - v_old.check_in;
  if v_rate.basis = 'night' then
    v_line := v_rate.price_minor * v_units * v_nights;
  else
    v_line := v_rate.price_minor * v_units;
  end if;

  -- new snapshot row
  insert into public.booking_items
    (booking_id, property_id, group_id, property_title, group_name,
     units, check_in, check_out, guests,
     unit_price_minor, basis, line_total_minor)
  values
    (v_old.booking_id, v_p.id, p_group, v_p.title, v_g.name,
     v_units, v_old.check_in, v_old.check_out, v_old.guests,
     v_rate.price_minor, v_rate.basis, v_line)
  returning id into v_new;

  -- allocate fresh units (atomic; failure rolls everything back)
  for v_unit in
    select u.id from public.inventory_units u
    where u.group_id = p_group and u.active
      and not exists (
        select 1 from public.unit_reservations r
        where r.unit_id = u.id
          and r.stay && daterange(v_old.check_in, v_old.check_out, '[)'))
    order by u.unit_no
    for update of u skip locked
  loop
    exit when v_got >= v_units;
    insert into public.unit_reservations(unit_id, booking_item_id, kind, stay)
    values (v_unit.id, v_new, 'booking',
            daterange(v_old.check_in, v_old.check_out, '[)'));
    v_got := v_got + 1;
  end loop;
  if v_got < v_units then
    raise exception 'NO_AVAILABILITY: only % unit(s) free for these dates', v_got;
  end if;

  -- drop the old item, refresh totals
  delete from public.booking_items where id = p_item;

  select coalesce(sum(line_total_minor), 0) into v_total
  from public.booking_items where booking_id = v_old.booking_id;
  update public.bookings set total_minor = v_total where id = v_old.booking_id;
  update public.invoices set total_minor = v_total
   where booking_id = v_old.booking_id;

  insert into public.audit_logs(actor, action, entity, entity_id, detail)
  values (auth.uid(), 'replace_booking_item', 'booking', v_old.booking_id::text,
          jsonb_build_object('old_item', p_item, 'new_item', v_new,
                             'from', v_old.property_title, 'to', v_p.title));

  return jsonb_build_object('ok', true, 'new_item', v_new,
                            'line_total_minor', v_line, 'total_minor', v_total);
end $$;

grant execute on function public.replace_booking_item(uuid, uuid, int) to authenticated;
