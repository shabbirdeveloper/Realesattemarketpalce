-- ============================================================
-- fix28: IMAGES ON SUPABASE STORAGE (instead of Cloudinary)
-- * New uploads go to the public "property-images" bucket (two sizes:
--   full ≤2000px and small ≤800px, made in the browser at upload time,
--   so no paid Supabase image transformations are used).
-- * Admin → Listings → "Image storage" copies the existing Cloudinary
--   images into the bucket and switches each row's URL. Every switch is
--   logged in public.image_moves (old + new URL), so it can be undone.
-- Nothing is deleted from Cloudinary. Safe to run more than once.
-- Run in Supabase SQL Editor.
-- ============================================================

-- 1) Bucket (already exists from schema.sql — make sure it is there and public)
insert into storage.buckets (id, name, public)
values ('property-images', 'property-images', true)
on conflict (id) do update set public = true;

-- 2) Storage rights
--    read:    anyone (public bucket, same as before)
--    upload:  any signed-in user (same as before: admin, vendor, agent, chat)
--    replace / delete: only the person who uploaded the file, or an admin
--    (before: any signed-in user could overwrite or delete any file)
drop policy if exists "admin update property images" on storage.objects;
create policy "admin update property images"
  on storage.objects for update to authenticated
  using (bucket_id = 'property-images'
         and (owner_id = (select auth.uid())::text or (select public.is_admin())))
  with check (bucket_id = 'property-images');

drop policy if exists "admin delete property images" on storage.objects;
create policy "admin delete property images"
  on storage.objects for delete to authenticated
  using (bucket_id = 'property-images'
         and (owner_id = (select auth.uid())::text or (select public.is_admin())));

-- 3) Log of every URL switch (for undo). Admin only.
create table if not exists public.image_moves (
  id          bigserial primary key,
  src_table   text not null,
  src_id      uuid not null,
  src_column  text not null,
  old_url     text not null,
  new_url     text not null,
  moved_at    timestamptz not null default now(),
  unique (src_table, src_id, src_column)
);
alter table public.image_moves enable row level security;
drop policy if exists "image moves admin" on public.image_moves;
create policy "image moves admin" on public.image_moves
  for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

-- 4) Every stored image URL, with the property / person it belongs to.
--    p_only_cloudinary = true → only the ones still on Cloudinary.
create or replace function public.image_sources(p_only_cloudinary boolean default true)
returns table (src_table text, src_id uuid, src_column text, url text, property_id uuid, sort_order int, label text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then
    raise exception 'Admins only' using errcode = '42501';
  end if;
  return query
  select * from (
    select 'property_images'::text, i.id, 'url'::text, i.url, i.property_id, i.sort_order,
           coalesce(nullif(p.vendor_code, ''), p.title)::text
      from public.property_images i left join public.properties p on p.id = i.property_id
    union all
    select 'properties', p.id, 'map_image', p.map_image, p.id, -1,
           coalesce(nullif(p.vendor_code, ''), p.title)::text || ' (map)'
      from public.properties p where coalesce(p.map_image, '') <> ''
    union all
    select 'agents', a.id, 'avatar', a.avatar, null::uuid, 0, a.name::text || ' (agent photo)'
      from public.agents a where coalesce(a.avatar, '') <> ''
    union all
    select 'profiles', pr.id, 'avatar', pr.avatar, null::uuid, 0, coalesce(pr.full_name, 'profile')::text || ' (profile photo)'
      from public.profiles pr where coalesce(pr.avatar, '') <> ''
  ) s(src_table, src_id, src_column, url, property_id, sort_order, label)
  where not p_only_cloudinary or s.url ilike '%res.cloudinary.com%'
  order by s.label nulls last, s.property_id, s.sort_order, s.src_id;
end $$;
revoke execute on function public.image_sources(boolean) from public, anon;
grant  execute on function public.image_sources(boolean) to authenticated;

-- 5) Switch ONE row to its new Supabase URL. Only changes the row if it
--    still has the old URL (so an edit made meanwhile is never overwritten).
--    Quotations that copied the same photo get the new URL too.
create or replace function public.apply_image_move(
  p_table text, p_id uuid, p_column text, p_old text, p_new text)
returns boolean language plpgsql security definer set search_path = public as $$
declare n int := 0;
begin
  if not public.is_admin() then
    raise exception 'Admins only' using errcode = '42501';
  end if;
  if p_new not like 'https://%/storage/v1/object/public/property-images/%' then
    raise exception 'New URL must be in the property-images bucket';
  end if;

  if p_table = 'property_images' and p_column = 'url' then
    update public.property_images set url = p_new where id = p_id and url = p_old;
  elsif p_table = 'properties' and p_column = 'map_image' then
    update public.properties set map_image = p_new where id = p_id and map_image = p_old;
  elsif p_table = 'agents' and p_column = 'avatar' then
    update public.agents set avatar = p_new where id = p_id and avatar = p_old;
  elsif p_table = 'profiles' and p_column = 'avatar' then
    update public.profiles set avatar = p_new where id = p_id and avatar = p_old;
  else
    raise exception 'Unknown image column %.%', p_table, p_column;
  end if;
  get diagnostics n = row_count;
  if n = 0 then return false; end if;

  insert into public.image_moves (src_table, src_id, src_column, old_url, new_url)
  values (p_table, p_id, p_column, p_old, p_new)
  on conflict (src_table, src_id, src_column)
  do update set old_url = excluded.old_url, new_url = excluded.new_url, moved_at = now();

  if p_table = 'property_images' then
    update public.quotation_items set image_url = p_new where image_url = p_old;
    -- agent avatars are copied into profiles in some setups
  elsif p_table = 'agents' then
    update public.profiles set avatar = p_new where avatar = p_old;
  end if;
  return true;
end $$;
revoke execute on function public.apply_image_move(text, uuid, text, text, text) from public, anon;
grant  execute on function public.apply_image_move(text, uuid, text, text, text) to authenticated;

-- 6) UNDO: put every moved row back on its old Cloudinary URL
--    (only rows that still have the new URL). Returns how many.
create or replace function public.undo_image_moves()
returns int language plpgsql security definer set search_path = public as $$
declare n int := 0; k int;
begin
  if not public.is_admin() then
    raise exception 'Admins only' using errcode = '42501';
  end if;
  update public.property_images t set url = m.old_url from public.image_moves m
   where m.src_table = 'property_images' and t.id = m.src_id and t.url = m.new_url;
  get diagnostics k = row_count; n := n + k;
  update public.properties t set map_image = m.old_url from public.image_moves m
   where m.src_table = 'properties' and t.id = m.src_id and t.map_image = m.new_url;
  get diagnostics k = row_count; n := n + k;
  update public.agents t set avatar = m.old_url from public.image_moves m
   where m.src_table = 'agents' and t.id = m.src_id and t.avatar = m.new_url;
  get diagnostics k = row_count; n := n + k;
  update public.profiles t set avatar = m.old_url from public.image_moves m
   where m.src_table in ('profiles', 'agents') and t.avatar = m.new_url;
  get diagnostics k = row_count; n := n + k;
  update public.quotation_items t set image_url = m.old_url from public.image_moves m
   where m.src_table = 'property_images' and t.image_url = m.new_url;
  return n;
end $$;
revoke execute on function public.undo_image_moves() from public, anon;
grant  execute on function public.undo_image_moves() to authenticated;

-- Undo by hand (same as the function above), if ever needed:
--   select public.undo_image_moves();   -- run while signed in as admin, or:
--   update public.property_images t set url = m.old_url from public.image_moves m
--    where m.src_table = 'property_images' and t.id = m.src_id and t.url = m.new_url;
