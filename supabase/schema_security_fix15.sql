-- ============================================================
-- fix15: SECURITY HARDENING  (run in Supabase SQL Editor — safe to re-run)
--
--  1. Nobody can make themselves admin (signup metadata / profile edit).
--  2. Property catalog (properties, images, distances, agents) readable
--     ONLY by signed-in users — guests/outsiders get zero rows.
--     Restricted agents read ONLY their assigned properties.
--  3. Writes stay admin-only (or the owning agent), as before.
--  4. Wishlist rows belong to their owner only (was: anyone could read/delete).
--  5. Public proposal / share pages keep working (they use secure RPCs).
--  6. Final audit output: any table still open to outsiders is listed.
-- ============================================================

-- ---------- 1. Block admin self-promotion -------------------------------
-- New signups can only ever be 'agent' or 'customer' (never 'admin').
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_role text := coalesce(new.raw_user_meta_data->>'role', 'agent');
begin
  if v_role not in ('agent', 'customer') then
    v_role := 'agent';
  end if;
  insert into public.profiles (id, role) values (new.id, v_role)
  on conflict (id) do nothing;
  if v_role = 'agent' then
    insert into public.agents (user_id, name, designation, email, phone, whatsapp, approved)
    values (
      new.id,
      coalesce(new.raw_user_meta_data->>'name', 'New Agent'),
      coalesce(new.raw_user_meta_data->>'designation', 'Property Advisor'),
      new.email,
      new.raw_user_meta_data->>'phone',
      new.raw_user_meta_data->>'whatsapp',
      false
    )
    on conflict (email) do nothing;
  end if;
  return new;
end $$;

-- Only an existing admin may change anyone's role.
create or replace function public.guard_profile_role()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    if new.role = 'admin' and not public.is_admin() and auth.uid() is not null then
      new.role := 'agent';
    end if;
  elsif new.role is distinct from old.role and not public.is_admin() and auth.uid() is not null then
    new.role := old.role;
  end if;
  return new;
end $$;

drop trigger if exists profiles_role_guard on public.profiles;
create trigger profiles_role_guard before insert or update on public.profiles
  for each row execute function public.guard_profile_role();

drop policy if exists "insert own profile" on public.profiles;
create policy "insert own profile" on public.profiles
  for insert to authenticated
  with check (id = auth.uid() and role in ('agent', 'customer'));

-- ---------- 2. Catalog visibility helper ---------------------------------
-- true → admin; or APPROVED agent (restricted ones: only assigned properties).
-- Self-signups (pending agents / customers) and guests see nothing.
create or replace function public.can_see_property(p_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select
    auth.uid() is not null and (
      public.is_admin()
      or (
        -- approved, non-suspended agent …
        exists (
          select 1 from public.agents a
          where a.user_id = auth.uid() and a.approved = true and a.suspended_at is null
        )
        and (
          -- … unrestricted → whole catalog
          not exists (
            select 1 from public.agents a
            where a.user_id = auth.uid() and coalesce(a.restricted, false)
          )
          -- … restricted → only assigned properties
          or exists (
            select 1 from public.agent_allowed_properties ap
            join public.agents a on a.id = ap.agent_id
            where a.user_id = auth.uid() and ap.property_id = p_id
          )
        )
      )
    )
$$;
revoke execute on function public.can_see_property(uuid) from anon;
grant execute on function public.can_see_property(uuid) to authenticated;

-- Drop EVERY existing SELECT policy on the catalog tables (old public ones too)
do $$
declare r record;
begin
  for r in
    select policyname, tablename from pg_policies
    where schemaname = 'public'
      and tablename in ('properties', 'property_images', 'nearby_places', 'agents')
      and cmd = 'SELECT'
  loop
    execute format('drop policy if exists %I on public.%I', r.policyname, r.tablename);
  end loop;
end $$;

create policy "signed-in read properties" on public.properties
  for select to authenticated using (public.can_see_property(id));

create policy "signed-in read images" on public.property_images
  for select to authenticated using (public.can_see_property(property_id));

create policy "signed-in read nearby" on public.nearby_places
  for select to authenticated using (public.can_see_property(property_id));

create policy "signed-in read agents" on public.agents
  for select to authenticated
  using (approved = true or user_id = auth.uid() or public.is_admin());

-- ---------- 4. Wishlist: owner only ---------------------------------------
do $$
declare r record;
begin
  for r in select policyname from pg_policies
           where schemaname = 'public' and tablename = 'saved_properties'
  loop
    execute format('drop policy if exists %I on public.saved_properties', r.policyname);
  end loop;
end $$;

alter table public.saved_properties enable row level security;
create policy "own wishlist" on public.saved_properties
  for all to authenticated
  using (client_id = auth.uid()::text)
  with check (client_id = auth.uid()::text);

-- old anonymous wishlist rows (random browser ids) are no longer reachable
delete from public.saved_properties s
where not exists (select 1 from auth.users u where u.id::text = s.client_id);

-- ---------- 4b. Internal tables: admin + approved agents only ------------
drop policy if exists "read inventory groups" on public.inventory_groups;
create policy "read inventory groups" on public.inventory_groups
  for select to authenticated using (public.is_admin() or public.is_active_agent());

drop policy if exists "read inventory units" on public.inventory_units;
create policy "read inventory units" on public.inventory_units
  for select to authenticated using (public.is_admin() or public.is_active_agent());

drop policy if exists "read reservations" on public.unit_reservations;
create policy "read reservations" on public.unit_reservations
  for select to authenticated using (public.is_admin() or public.is_active_agent());

drop policy if exists "settings read" on public.app_settings;
create policy "settings read" on public.app_settings
  for select to authenticated using (public.is_admin() or public.is_active_agent());

drop policy if exists "authenticated read profiles" on public.profiles;
create policy "authenticated read profiles" on public.profiles
  for select to authenticated
  using (id = auth.uid() or public.is_admin() or public.is_active_agent());

-- ---------- 5. RPC tightening ---------------------------------------------
do $$ begin
  revoke execute on function public.high_demand_properties() from anon;
exception when undefined_function then null; end $$;

-- ---------- 6. Make sure RLS is ON for every public table ----------------
do $$
declare r record;
begin
  for r in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', r.tablename);
  end loop;
end $$;

-- ---------- 7. Agents cannot un-restrict / un-suspend / approve themselves
create or replace function public.guard_agent_update()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() and auth.uid() is not null then
    new.approved     := old.approved;
    new.user_id      := old.user_id;
    new.restricted   := old.restricted;
    new.suspended_at := old.suspended_at;
  end if;
  return new;
end $$;

-- ---------- AUDIT: anything still wide-open to outsiders -----------------
-- Expected result: ONLY contact_messages INSERT and property_requests INSERT
-- (the public contact / request forms). Nothing else.
select tablename, policyname, cmd, roles::text as roles
from pg_policies
where schemaname = 'public'
  and (roles::text like '%anon%' or roles::text like '%public%')
  and (
        (cmd in ('SELECT', 'UPDATE', 'DELETE', 'ALL') and coalesce(qual, 'true') = 'true')
     or (cmd in ('INSERT', 'ALL') and coalesce(with_check, 'true') = 'true')
  )
order by tablename, cmd;
