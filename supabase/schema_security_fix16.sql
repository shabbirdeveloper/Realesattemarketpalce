-- ============================================================
-- fix16: close the last open doors (run in Supabase SQL Editor — safe to re-run)
-- Live test after fix15 showed outsiders (no login) can still read
-- properties, nearby_places and agents. Some policy for "public"/"anon"
-- (not created by our files) is still active on them. This removes EVERY
-- policy on those tables that applies to outsiders, keeps the signed-in ones.
-- ============================================================

do $$
declare r record;
begin
  for r in
    select policyname, tablename from pg_policies
    where schemaname = 'public'
      and tablename in ('properties', 'property_images', 'nearby_places', 'agents')
      and (roles::text like '%public%' or roles::text like '%anon%')
  loop
    execute format('drop policy if exists %I on public.%I', r.policyname, r.tablename);
  end loop;
end $$;

alter table public.properties      enable row level security;
alter table public.property_images enable row level security;
alter table public.nearby_places   enable row level security;
alter table public.agents          enable row level security;

-- signed-in read policies (re-create in case they are missing)
drop policy if exists "signed-in read properties" on public.properties;
create policy "signed-in read properties" on public.properties
  for select to authenticated using (public.can_see_property(id));

drop policy if exists "signed-in read images" on public.property_images;
create policy "signed-in read images" on public.property_images
  for select to authenticated using (public.can_see_property(property_id));

drop policy if exists "signed-in read nearby" on public.nearby_places;
create policy "signed-in read nearby" on public.nearby_places
  for select to authenticated using (public.can_see_property(property_id));

drop policy if exists "signed-in read agents" on public.agents;
create policy "signed-in read agents" on public.agents
  for select to authenticated
  using (approved = true or user_id = auth.uid() or public.is_admin());

-- outsiders also cannot call these helper RPCs
revoke execute on function public.can_see_property(uuid) from public, anon;
grant  execute on function public.can_see_property(uuid) to authenticated;
do $$ begin
  revoke execute on function public.high_demand_properties() from public, anon;
  grant  execute on function public.high_demand_properties() to authenticated;
exception when undefined_function then null; end $$;

-- ---------- RESULT: every remaining policy on these 4 tables -------------
-- All rows below should say roles = {authenticated}.
select tablename, policyname, cmd, roles::text as roles
from pg_policies
where schemaname = 'public'
  and tablename in ('properties', 'property_images', 'nearby_places', 'agents')
order by tablename, cmd;
