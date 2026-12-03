-- ============================================================
-- fix19: VENDOR LOGINS
-- Each vendor (EW, B, STP, J, INV …) gets its own login and sees ONLY
-- the properties whose vendor code starts with its prefix
-- (vendor "EW" → EW-01, EW-22, …). Read-only. Run in Supabase SQL Editor.
-- ============================================================

-- 1) allow the 'vendor' role
alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles
  add constraint profiles_role_check check (role in ('admin', 'agent', 'customer', 'vendor'));

-- 2) which vendor a login belongs to
create table if not exists public.vendors (
  user_id       uuid primary key references auth.users(id) on delete cascade,
  vendor_prefix text not null,               -- e.g. "EW"
  name          text,
  created_at    timestamptz not null default now()
);
alter table public.vendors enable row level security;

drop policy if exists "vendor reads own" on public.vendors;
create policy "vendor reads own" on public.vendors
  for select to authenticated using (user_id = auth.uid() or public.is_admin());

drop policy if exists "admin manages vendors" on public.vendors;
create policy "admin manages vendors" on public.vendors
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- 3) the signed-in vendor's property ids (prefix match, case-insensitive)
create or replace function public.viewer_vendor_property_ids()
returns setof uuid language sql stable security definer set search_path = public as $$
  select p.id
  from public.properties p
  join public.vendors v on v.user_id = auth.uid()
  where upper(split_part(coalesce(p.vendor_code, ''), '-', 1)) = upper(v.vendor_prefix)
$$;
revoke execute on function public.viewer_vendor_property_ids() from public, anon;
grant  execute on function public.viewer_vendor_property_ids() to authenticated;

-- 4) extra read policies (OR-ed with the existing admin/agent ones)
drop policy if exists "vendor read own properties" on public.properties;
create policy "vendor read own properties" on public.properties
  for select to authenticated using (id in (select public.viewer_vendor_property_ids()));

drop policy if exists "vendor read own images" on public.property_images;
create policy "vendor read own images" on public.property_images
  for select to authenticated using (property_id in (select public.viewer_vendor_property_ids()));

drop policy if exists "vendor read own nearby" on public.nearby_places;
create policy "vendor read own nearby" on public.nearby_places
  for select to authenticated using (property_id in (select public.viewer_vendor_property_ids()));

-- 5) vendor's own booking lines (only for their properties, no client details)
create or replace function public.vendor_bookings()
returns table (property_id uuid, property_title text, check_in date, check_out date,
               units int, status text, payment_status text)
language sql stable security definer set search_path = public as $$
  select bi.property_id, bi.property_title, bi.check_in, bi.check_out, bi.units,
         b.status, coalesce(b.payment_status, 'awaiting')
  from public.booking_items bi
  join public.bookings b on b.id = bi.booking_id
  where bi.property_id in (select public.viewer_vendor_property_ids())
  order by bi.check_in
$$;
revoke execute on function public.vendor_bookings() from public, anon;
grant  execute on function public.vendor_bookings() to authenticated;

select 'fix19 applied' as status;
