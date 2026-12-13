-- ============================================================
-- fix20: MAP POINTS
-- One map point per property, found once from its address by
-- scripts/geocode-properties.mjs and stored here, so the listings map
-- never looks addresses up on page load.
-- Separate table: the properties table and its queries stay unchanged.
-- Run once in the Supabase SQL Editor.
-- ============================================================

create table if not exists public.property_geo (
  property_id  uuid primary key references public.properties(id) on delete cascade,
  lat          double precision,
  lng          double precision,
  status       text not null default 'ok' check (status in ('ok', 'not_found')),
  query        text,                       -- the address text that was looked up
  geocoded_at  timestamptz not null default now()
);
alter table public.property_geo enable row level security;

-- Anyone signed in sees the points of the properties they can already see
-- (the subquery runs under the properties table's own rules).
drop policy if exists "read geo of visible properties" on public.property_geo;
create policy "read geo of visible properties" on public.property_geo
  for select to authenticated
  using (property_id in (select id from public.properties));

drop policy if exists "admin manages geo" on public.property_geo;
create policy "admin manages geo" on public.property_geo
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
