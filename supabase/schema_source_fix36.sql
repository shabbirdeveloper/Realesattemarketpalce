-- ============================================================
-- fix36: WHERE A PROPERTY COMES FROM (admin only)
-- Run once in the Supabase SQL Editor. Safe to re-run. Changes no existing data.
--
-- Reference link, company name and owner name of each property.
-- They are kept in their OWN table, not in public.properties: that table is read by agents and visitors,
-- and hiding a field on the page would not stop anybody from reading it. Here the database itself
-- answers only the admin (row-level security), and visitors have no right to the table at all.
-- Every change is written to the audit log (admin only). Deleting a property deletes its row.
-- ============================================================
create table if not exists public.property_sources (
  property_id    uuid primary key references public.properties(id) on delete cascade,
  reference_link text check (reference_link is null or (reference_link ~* '^https?://[^\s]+$' and length(reference_link) <= 2000)),
  company_name   text check (length(company_name) <= 200),
  owner_name     text check (length(owner_name) <= 200),
  updated_at     timestamptz not null default now(),
  updated_by     uuid
);
comment on table public.property_sources is 'Where a property comes from and whose it is. Admin only, never shown on the site.';

alter table public.property_sources enable row level security;
revoke all on public.property_sources from public, anon;
grant select, insert, update, delete on public.property_sources to authenticated; -- the rule below lets only the admin through
drop policy if exists "admin only property sources" on public.property_sources;
create policy "admin only property sources" on public.property_sources
  for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

create or replace function public.property_source_tidy()
returns trigger language plpgsql set search_path = public as $$
begin
  new.reference_link := nullif(btrim(new.reference_link), '');
  new.company_name   := nullif(btrim(new.company_name), '');
  new.owner_name     := nullif(btrim(new.owner_name), '');
  new.updated_at := now(); new.updated_by := auth.uid();
  return new;
end $$;
-- written AFTER the change, so that one save is one entry
create or replace function public.property_source_log()
returns trigger language plpgsql security definer set search_path = public as $$
declare d jsonb := '{}'; a jsonb := '{}'; b jsonb; k text;
begin
  if tg_op = 'UPDATE' then a := to_jsonb(old); end if;
  b := to_jsonb(new);
  foreach k in array array['reference_link', 'company_name', 'owner_name'] loop
    if (a ->> k) is distinct from (b ->> k) then d := d || jsonb_build_object(k, jsonb_build_object('from', left(a ->> k, 300), 'to', left(b ->> k, 300))); end if;
  end loop;
  if d <> '{}' then
    insert into public.audit_logs (actor, action, entity, entity_id, detail)
    values (auth.uid(), 'property.source', 'property', new.property_id::text, jsonb_build_object('changes', d));
  end if;
  return null;
end $$;
revoke execute on function public.property_source_tidy(), public.property_source_log() from public, anon, authenticated;
drop trigger if exists property_source_tidy on public.property_sources;
create trigger property_source_tidy before insert or update on public.property_sources
  for each row execute function public.property_source_tidy();
drop trigger if exists property_source_log on public.property_sources;
create trigger property_source_log after insert or update on public.property_sources
  for each row execute function public.property_source_log();

notify pgrst, 'reload schema';
select 'fix36 applied' as status, (select count(*) from public.property_sources) as with_source;
