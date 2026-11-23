-- FIX 10 — apna Property ID/Code (admin decides), shown on quotations & allocation lists.
alter table public.properties add column if not exists property_code text;
create unique index if not exists properties_code_key
  on public.properties (lower(property_code)) where property_code is not null;
