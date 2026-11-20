-- Adds guest capacity to properties (for the "Max Guests" filter).
-- Run once in the Supabase SQL Editor. Safe to run multiple times.
alter table public.properties add column if not exists max_guests int;
