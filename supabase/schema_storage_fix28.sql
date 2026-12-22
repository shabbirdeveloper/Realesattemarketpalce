-- ============================================================
-- fix28: PHOTOS IN SUPABASE STORAGE (bucket "property-images")
-- Photos are saved here again (Cloudinary is no longer used), in three
-- sizes each (…-1600.webp, …-800.webp, …-300.webp).
--   * only pictures, at most 25 MB each
--   * anyone signed in may ADD a picture (admin photos, agent profile
--     photos, chat pictures) — but only the admin, or the person who
--     uploaded it, may replace or delete it
--   * everyone may view (public bucket, served through the CDN)
-- Run once in the Supabase SQL Editor — safe to re-run.
-- ============================================================

insert into storage.buckets (id, name, public)
values ('property-images', 'property-images', true)
on conflict (id) do nothing;

update storage.buckets
   set public = true,
       file_size_limit = 26214400,                                   -- 25 MB
       allowed_mime_types = array['image/webp', 'image/jpeg', 'image/png', 'image/gif']
 where id = 'property-images';

drop policy if exists "admin update property images" on storage.objects;
create policy "admin update property images"
  on storage.objects for update to authenticated
  using (bucket_id = 'property-images' and (owner_id = (select auth.uid())::text or (select public.is_admin())))
  with check (bucket_id = 'property-images');

drop policy if exists "admin delete property images" on storage.objects;
create policy "admin delete property images"
  on storage.objects for delete to authenticated
  using (bucket_id = 'property-images' and (owner_id = (select auth.uid())::text or (select public.is_admin())));

select 'fix28 applied' as status;
