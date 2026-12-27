-- ============================================================
-- fix30: AUDIT LOG FOR PROPERTY CHANGES
-- Every change to a property (inline editing on the property page, the property
-- table, the full form) is written to audit_logs: who, when, which fields,
-- old and new value. Only the admin can read the log (rule from schema_booking.sql).
-- Run once in the Supabase SQL Editor — safe to re-run. Deletes or changes no data.
-- ============================================================
create or replace function public.audit_property_change()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  a jsonb; b jsonb; d jsonb;
begin
  if tg_op = 'DELETE' then
    insert into public.audit_logs (actor, action, entity, entity_id, detail)
    values (auth.uid(), 'property.deleted', 'property', old.id::text, jsonb_build_object('title', old.title, 'vendor_code', old.vendor_code));
    return old;
  end if;
  if tg_op = 'INSERT' then
    insert into public.audit_logs (actor, action, entity, entity_id, detail)
    values (auth.uid(), 'property.created', 'property', new.id::text, jsonb_build_object('title', new.title));
    return new;
  end if;
  a := to_jsonb(old); b := to_jsonb(new);
  select jsonb_object_agg(k, jsonb_build_object('from', left(a ->> k, 300), 'to', left(b ->> k, 300))) into d
  from jsonb_object_keys(b) as k
  where k not in ('updated_at', 'created_at') and (a -> k) is distinct from (b -> k);
  if d is not null then
    insert into public.audit_logs (actor, action, entity, entity_id, detail)
    values (auth.uid(), 'property.updated', 'property', new.id::text, jsonb_build_object('title', new.title, 'changes', d));
  end if;
  return new;
end $$;
revoke execute on function public.audit_property_change() from public, anon, authenticated;

drop trigger if exists audit_property_change on public.properties;
create trigger audit_property_change after insert or update or delete on public.properties
  for each row execute function public.audit_property_change();

create index if not exists audit_entity_idx on public.audit_logs (entity, entity_id, created_at desc);
select 'fix30 applied' as status;
