-- ============================================================
-- fix17: FAST catalog policies (same security, much quicker)
-- fix15/16 checked access once PER ROW (≈ 8,000 checks for properties +
-- photos + distances), which can make the list slow / time out so many
-- properties don't appear. Here the viewer is checked ONCE per request.
-- Run in Supabase SQL Editor — safe to re-run.
-- ============================================================

-- Viewer is an approved, active, NON-restricted agent → whole catalog
create or replace function public.viewer_full_catalog()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.agents a
    where a.user_id = auth.uid()
      and a.approved = true
      and a.suspended_at is null
      and not coalesce(a.restricted, false)
  )
$$;

-- Restricted agent → only these property ids
create or replace function public.viewer_allowed_ids()
returns setof uuid language sql stable security definer set search_path = public as $$
  select ap.property_id
  from public.agent_allowed_properties ap
  join public.agents a on a.id = ap.agent_id
  where a.user_id = auth.uid()
    and a.approved = true
    and a.suspended_at is null
$$;

revoke execute on function public.viewer_full_catalog() from public, anon;
revoke execute on function public.viewer_allowed_ids()  from public, anon;
grant  execute on function public.viewer_full_catalog() to authenticated;
grant  execute on function public.viewer_allowed_ids()  to authenticated;

-- "(select …)" = evaluated once per query, not once per row
drop policy if exists "signed-in read properties" on public.properties;
create policy "signed-in read properties" on public.properties
  for select to authenticated using (
    (select public.is_admin())
    or (select public.viewer_full_catalog())
    or id in (select public.viewer_allowed_ids())
  );

drop policy if exists "signed-in read images" on public.property_images;
create policy "signed-in read images" on public.property_images
  for select to authenticated using (
    (select public.is_admin())
    or (select public.viewer_full_catalog())
    or property_id in (select public.viewer_allowed_ids())
  );

drop policy if exists "signed-in read nearby" on public.nearby_places;
create policy "signed-in read nearby" on public.nearby_places
  for select to authenticated using (
    (select public.is_admin())
    or (select public.viewer_full_catalog())
    or property_id in (select public.viewer_allowed_ids())
  );

-- helpful indexes
create index if not exists agents_user_id_idx         on public.agents (user_id);
create index if not exists property_images_prop_idx  on public.property_images (property_id, sort_order);
create index if not exists nearby_places_prop_idx    on public.nearby_places (property_id);
create index if not exists allowed_props_agent_idx   on public.agent_allowed_properties (agent_id);

-- check: who can see how much (run as admin in the app, not here)
select 'fix17 applied' as status;
