-- ============================================================
-- fix22: PHOTO SEARCH ("which property is this picture?")
-- Every property photo gets a 64-bit fingerprint (dHash). A picture
-- someone uploads in the search is fingerprinted in the browser and
-- compared here — the closest photos give the property.
-- Run in Supabase SQL Editor.
-- ============================================================

alter table public.property_images add column if not exists phash bigint;
create index if not exists property_images_phash_todo
  on public.property_images (id) where phash is null;

-- Find the closest photos (fewest different bits). Runs with the caller's
-- rights, so agents only match properties they are allowed to see.
create or replace function public.match_image_hash(p_hash bigint, p_max int default 14)
returns table (property_id uuid, url text, distance int)
language sql stable security invoker set search_path = public as $$
  select m.property_id, m.url, m.distance from (
    select i.property_id, i.url,
           bit_count((i.phash # p_hash)::bit(64))::int as distance
    from public.property_images i
    where i.phash is not null
  ) m
  where m.distance <= p_max
  order by m.distance asc
  limit 30
$$;
revoke execute on function public.match_image_hash(bigint, int) from public, anon;
grant  execute on function public.match_image_hash(bigint, int) to authenticated;

-- Save many fingerprints in one call: [{"id":"…","h":"-123456789"}, …]  (admin only)
create or replace function public.set_image_hashes(p_rows jsonb)
returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not public.is_admin() then
    raise exception 'Admins only' using errcode = '42501';
  end if;
  update public.property_images i
     set phash = (r->>'h')::bigint
    from jsonb_array_elements(p_rows) r
   where i.id = (r->>'id')::uuid;
  get diagnostics n = row_count;
  return n;
end $$;
revoke execute on function public.set_image_hashes(jsonb) from public, anon;
grant  execute on function public.set_image_hashes(jsonb) to authenticated;

-- How many photos still need a fingerprint (admin progress counter)
create or replace function public.image_hash_todo()
returns int language sql stable security definer set search_path = public as $$
  select case when public.is_admin()
              then (select count(*)::int from public.property_images where phash is null)
              else 0 end
$$;
revoke execute on function public.image_hash_todo() from public, anon;
grant  execute on function public.image_hash_todo() to authenticated;
