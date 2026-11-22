-- ============================================================
-- Bulk setup: har rehaishi property ko bookable banao.
--  - "Entire Property" group (1 unit) — sirf jahan koi group nahi
--  - Capacity = max_guests (ya bedrooms*2, kam az kam 2)
--  - Rate card = numeric_price (CHF/night) jahan > 0
--  - booking_mode = 'instant' jahan rate ban gaya
-- Hotels aur commercial types (Office/Event Space/Restaurant/Shop/
-- Spa/Commercial/Land) is se bahar hain — unka setup manual hai.
-- Safe to re-run.
-- ============================================================

-- 1) Default group for accommodation properties without any group
insert into public.inventory_groups (property_id, name, unit_type, quantity, capacity)
select p.id, 'Entire Property', 'unit', 1,
       greatest(coalesce(p.max_guests, p.bedrooms * 2, 2), 2)
from public.properties p
where p.archived_at is null
  and p.property_type in ('Apartment','Chalet','Studio','Villa','House','Penthouse')
  and not exists (select 1 from public.inventory_groups g where g.property_id = p.id);

-- 2) Base nightly rate from the imported price (only where a price exists
--    and the group has no rate yet)
insert into public.rate_cards (group_id, price_minor, currency, basis, active)
select g.id, (p.numeric_price * 100)::bigint, 'CHF', 'night', true
from public.inventory_groups g
join public.properties p on p.id = g.property_id
where g.name = 'Entire Property'
  and coalesce(p.numeric_price, 0) > 0
  and not exists (select 1 from public.rate_cards r where r.group_id = g.id);

-- 3) Jin par rate ban gaya, unhe instant-bookable kar do
update public.properties p
set booking_mode = 'instant'
where p.booking_mode = 'enquiry'
  and exists (
    select 1 from public.inventory_groups g
    join public.rate_cards r on r.group_id = g.id and r.active
    where g.property_id = p.id
  );

-- Result check
select
  (select count(*) from public.inventory_groups)                           as groups,
  (select count(*) from public.inventory_units)                            as units,
  (select count(*) from public.rate_cards where active)                    as rates,
  (select count(*) from public.properties where booking_mode = 'instant')  as instant_properties;
