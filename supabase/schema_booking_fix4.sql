-- ============================================================
-- FIX 4: Smart Match — dates + guests do, system available
-- properties/rooms ki ranked list deta hai. Run in SQL Editor.
-- ============================================================

drop function if exists public.find_matching_properties(date, date, int);

create or replace function public.find_matching_properties(
  p_in date, p_out date, p_guests int default null, p_location text default null
)
returns jsonb language sql stable security definer
set search_path = public as $$
  select coalesce(jsonb_agg(row order by (row->>'capacity')::int desc,
                                      (row->>'free_units')::int desc), '[]'::jsonb)
  from (
    select jsonb_build_object(
      'property_id', p.id,
      'title', p.title,
      'location', p.location,
      'property_type', p.property_type,
      'slug', p.slug,
      'image', (select i.url from public.property_images i
                where i.property_id = p.id and i.visible_agents
                order by i.sort_order limit 1),
      'group_id', g.id,
      'group_name', g.name,
      'capacity', g.capacity,
      'free_units', (
        select count(*) from public.inventory_units u
        where u.group_id = g.id and u.active
          and not exists (
            select 1 from public.unit_reservations r
            where r.unit_id = u.id
              and r.stay && daterange(p_in, p_out, '[)')
          )
      ),
      'price_minor', (select rc.price_minor from public.rate_cards rc
                      where rc.group_id = g.id and rc.active
                        and rc.start_date <= p_in
                        and (rc.end_date is null or rc.end_date >= p_out)
                      order by rc.start_date desc limit 1),
      'basis', (select rc.basis from public.rate_cards rc
                where rc.group_id = g.id and rc.active
                  and rc.start_date <= p_in
                  and (rc.end_date is null or rc.end_date >= p_out)
                order by rc.start_date desc limit 1),
      'instant', (p.booking_mode = 'instant')
    ) as row
    from public.inventory_groups g
    join public.properties p on p.id = g.property_id
    where g.active
      and p.archived_at is null
      and p.visible_agents
      and (p_location is null or p.location ilike '%' || p_location || '%')
      and (public.is_admin() or public.is_active_agent())
  ) s
  where (row->>'free_units')::int > 0;
$$;

grant execute on function public.find_matching_properties(date, date, int, text) to authenticated;
