-- ============================================================
-- FIX 7 — Client feedback round:
--  • Delegation: bedrooms required, max guests per unit,
--    preferred location, accommodation preference
--  • App settings (admin-configurable cluster surcharge, 2%)
--  • Quotations: cluster surcharge applied once, stored
--  • Smart Match v2: bedrooms-aware, location-restricted
-- Run the whole file once in Supabase SQL Editor.
-- ============================================================

-- 1) Delegation fields -----------------------------------------------------
alter table public.delegations
  add column if not exists max_guests_per_unit int,
  add column if not exists preferred_location text,
  add column if not exists accommodation_preference text not null default 'anywhere';

do $$ begin
  alter table public.delegations
    add constraint delegations_accom_pref_chk
    check (accommodation_preference in ('one_property','clustered','anywhere'));
exception when duplicate_object then null; end $$;

-- 2) App settings ------------------------------------------------------------
create table if not exists public.app_settings (
  key        text primary key,
  value      text not null,
  updated_at timestamptz not null default now()
);
insert into public.app_settings(key, value)
values ('cluster_surcharge_pct', '2')
on conflict (key) do nothing;

alter table public.app_settings enable row level security;
drop policy if exists "settings read" on public.app_settings;
create policy "settings read" on public.app_settings
  for select to authenticated using (true);
drop policy if exists "settings admin write" on public.app_settings;
create policy "settings admin write" on public.app_settings
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- 3) Quotation surcharge columns ---------------------------------------------
alter table public.quotations
  add column if not exists surcharge_pct   numeric,
  add column if not exists surcharge_minor bigint not null default 0;

-- 4) issue_quotation — apply cluster surcharge ONCE at generation time --------
create or replace function public.issue_quotation(p_delegation uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_agent uuid; v_q uuid; v_ver int; v_num text;
  v_total bigint := 0; v_prov boolean := false;
  it record; pr record; prop record; v_img text; v_sort int := 0;
  v_pref text; v_pct numeric := 0; v_sur bigint := 0;
begin
  select id into v_agent from public.agents
   where user_id = auth.uid() and approved = true and suspended_at is null;
  if v_agent is null then raise exception 'NOT_AUTHORIZED'; end if;
  if not exists (select 1 from public.delegations where id = p_delegation and agent_id = v_agent) then
    raise exception 'NOT_AUTHORIZED: delegation not owned by agent';
  end if;

  select accommodation_preference into v_pref
  from public.delegations where id = p_delegation;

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

  -- Clustered preference → one-time surcharge on the priced base
  if v_pref = 'clustered' and v_total > 0 then
    select coalesce(value::numeric, 2) into v_pct
    from public.app_settings where key = 'cluster_surcharge_pct';
    v_pct := coalesce(v_pct, 2);
    v_sur := round(v_total * v_pct / 100.0);
  end if;

  update public.quotations
     set total_minor = v_total + v_sur,
         surcharge_pct = case when v_sur > 0 then v_pct else null end,
         surcharge_minor = v_sur,
         provisional = v_prov
   where id = v_q;

  return jsonb_build_object('quotation_id', v_q, 'number', v_num,
                            'version', v_ver, 'provisional', v_prov,
                            'total_minor', v_total + v_sur,
                            'surcharge_minor', v_sur);
end; $$;

-- 5) Smart Match v2 — bedrooms-aware ------------------------------------------
drop function if exists public.find_matching_properties(date, date, int, text);
create or replace function public.find_matching_properties(
  p_in date, p_out date,
  p_guests int default null,
  p_location text default null,
  p_bedrooms int default null)
returns jsonb language sql stable security definer
set search_path = public, extensions as $$
  select coalesce(jsonb_agg(row order by row->>'sort'), '[]'::jsonb) from (
    select jsonb_build_object(
      'property_id', p.id,
      'title',       p.title,
      'location',    p.location,
      'slug',        p.slug,
      'bedrooms',    p.bedrooms,
      'bathrooms',   p.bathrooms,
      'image', (select url from public.property_images i
                 where i.property_id = p.id order by sort_order limit 1),
      'congress', (select n.distance from public.nearby_places n
                    where n.property_id = p.id
                      and lower(n.name) like '%congress%' limit 1),
      'promenade', (select n.distance from public.nearby_places n
                    where n.property_id = p.id
                      and lower(n.name) like '%promenade%' limit 1),
      'group_id',   g.id,
      'group_name', g.name,
      'capacity',   g.capacity,
      'free_units', public.group_availability(g.id, p_in, p_out),
      'price_minor', (select r.price_minor from public.rate_cards r
                       where r.group_id = g.id and r.active
                       order by r.created_at desc limit 1),
      'basis', (select r.basis from public.rate_cards r
                 where r.group_id = g.id and r.active
                 order by r.created_at desc limit 1),
      'instant', (p.booking_mode = 'instant'),
      'sort', lpad((999 - coalesce(g.capacity,0))::text, 3, '0') || p.title
    ) as row
    from public.inventory_groups g
    join public.properties p on p.id = g.property_id
    where g.active
      and p.archived_at is null
      and p.visible_agents
      and public.group_availability(g.id, p_in, p_out) > 0
      and (p_location is null or p.location ilike '%' || p_location || '%')
      and (p_bedrooms is null or coalesce(p.bedrooms, 0) >= 1)
  ) t
  where (select public.is_admin()) or (select public.is_active_agent());
$$;

grant execute on function
  public.find_matching_properties(date, date, int, text, int) to authenticated;
