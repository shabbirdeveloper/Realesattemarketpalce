-- ============================================================
-- fix24: PROPERTY STATUS (set by the admin) + RARE FIND
-- From "Rebook preview 30" (vendor admin page):
--   1 Available → 2 Offered → 3 Reserved → 4 Sold out
--   one step forward or back at a time; "Book for 2028" sits outside
--   the 1–4 sequence (only from Available or Sold out, back to Available).
--   Sold out only after payment is received (asked in the app).
--   Rare find: shows "Rare find! This place is usually booked" to agents.
-- Separate table, so the properties table and its queries stay unchanged.
-- Run once in the Supabase SQL Editor — safe to re-run.
-- ============================================================

create table if not exists public.property_flags (
  property_id  uuid primary key references public.properties(id) on delete cascade,
  sale_status  text not null default 'available'
               check (sale_status in ('available', 'offered', 'reserved', 'sold', 'next')),
  rare_find    boolean not null default false,
  updated_at   timestamptz not null default now(),
  updated_by   uuid default auth.uid()
);
alter table public.property_flags enable row level security;

-- read: anyone signed in, for the properties they can already see
drop policy if exists "read flags of visible properties" on public.property_flags;
create policy "read flags of visible properties" on public.property_flags
  for select to authenticated
  using (property_id in (select id from public.properties));

-- change: admin only
drop policy if exists "admin manages flags" on public.property_flags;
create policy "admin manages flags" on public.property_flags
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

revoke all on public.property_flags from anon;
grant select, insert, update, delete on public.property_flags to authenticated;

-- only the allowed moves, checked in the database as well
create or replace function public.property_flags_check()
returns trigger language plpgsql as $$
declare
  ord  text[] := array['available', 'offered', 'reserved', 'sold'];
  was  text;
  a    int;
  b    int;
begin
  new.updated_at := now();
  new.updated_by := auth.uid();
  if tg_op = 'INSERT' then
    -- an upsert runs this INSERT step even when the row already exists;
    -- then the UPDATE step below checks the real change, so skip here
    if exists (select 1 from public.property_flags f where f.property_id = new.property_id) then
      return new;
    end if;
    was := 'available';
  else
    was := old.sale_status;
  end if;
  if new.sale_status = was then return new; end if;
  if new.sale_status = 'next' then
    if was not in ('available', 'sold') then
      raise exception 'Book for next year is only possible from Available or Sold out';
    end if;
    return new;
  end if;
  if was = 'next' then
    if new.sale_status <> 'available' then
      raise exception 'From Book for next year the property can only return to Available';
    end if;
    return new;
  end if;
  a := array_position(ord, was);
  b := array_position(ord, new.sale_status);
  if abs(a - b) <> 1 then
    raise exception 'Move one step at a time (% → %)', was, new.sale_status;
  end if;
  return new;
end $$;

drop trigger if exists property_flags_check on public.property_flags;
create trigger property_flags_check before insert or update on public.property_flags
  for each row execute function public.property_flags_check();

select 'fix24 applied' as status;
