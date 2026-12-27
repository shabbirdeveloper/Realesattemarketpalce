-- ============================================================
-- fix34: FLOOR, NUMBER OF FLOORS, EN-SUITE BATHROOMS (client, 27 Dec 2026)
-- Run once in the Supabase SQL Editor. Safe to re-run.
--
-- Adds three empty columns to public.properties. Every existing property keeps NULL ("not entered yet").
-- Nothing else is changed: no bathroom count, no description, not the old columns "floor" / "total_floors".
-- Who may change a property stays as it is (row-level security applies to the whole row);
-- every change is written to the audit log by the trigger of fix30.
--
--   floor_number       0 = Ground Floor, 1 = First Floor, -1 = Basement …
--   number_of_floors   chalets, bungalows, villas, houses: 1 or more
--   ensuite_bathrooms  part of "bathrooms", never more than it; 0 is a real answer
-- ============================================================
alter table public.properties add column if not exists floor_number      int;
alter table public.properties add column if not exists number_of_floors  int;
alter table public.properties add column if not exists ensuite_bathrooms int;

alter table public.properties drop constraint if exists properties_floor_number_check;
alter table public.properties add  constraint properties_floor_number_check check (floor_number is null or floor_number between -5 and 150);
alter table public.properties drop constraint if exists properties_number_of_floors_check;
alter table public.properties add  constraint properties_number_of_floors_check check (number_of_floors is null or number_of_floors between 1 and 60);
alter table public.properties drop constraint if exists properties_ensuite_bathrooms_check;
alter table public.properties add  constraint properties_ensuite_bathrooms_check check (ensuite_bathrooms is null or (ensuite_bathrooms >= 0 and ensuite_bathrooms <= coalesce(bathrooms, 0)));

comment on column public.properties.floor_number      is 'Floor of a home inside a building: 0 = ground floor, negative = basement';
comment on column public.properties.number_of_floors  is 'Floors of a whole house (chalet, bungalow, villa, house)';
comment on column public.properties.ensuite_bathrooms is 'How many of the bathrooms belong to a bedroom (part of bathrooms)';

-- The pages opened with a private link get the new facts too. The functions stay as they are in this
-- database; only the three fields are added behind 'max_guests' (once).
do $$
declare f text; src text; neu text;
begin
  foreach f in array array['public.get_shared_property(text)', 'public.get_proposal_property(text, uuid)', 'public.get_selection(text)'] loop
    if to_regprocedure(f) is null then raise notice '% does not exist, skipped', f; continue; end if;
    src := pg_get_functiondef(to_regprocedure(f));
    if src like '%ensuite_bathrooms%' then continue; end if;
    neu := regexp_replace(src, '''max_guests'',\s*p\.max_guests,', '''max_guests'', p.max_guests, ''floor_number'', p.floor_number, ''number_of_floors'', p.number_of_floors, ''ensuite_bathrooms'', p.ensuite_bathrooms,');
    if neu = src then raise notice '% was not changed: please tell the developer', f; else execute neu; end if;
  end loop;
end $$;

notify pgrst, 'reload schema';
select count(*) as properties, count(floor_number) as with_floor, count(number_of_floors) as with_floors, count(ensuite_bathrooms) as with_ensuite from public.properties;
