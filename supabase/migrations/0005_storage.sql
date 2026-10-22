-- Two private buckets. Everything goes under a folder named with the owner's
-- uid:
--
--   syllabi/<uid>/<course>/<file>.pdf
--   checkmywork/<uid>/<attempt>/<n>.jpg
--
-- The policies check that first folder against auth.uid(), so the path is
-- what decides access. Reads go through signed URLs from the server.
--
-- If this fails with "must be owner of table objects", make the buckets from
-- the Storage UI and add the policies there. The SQL editor role doesn't
-- always get policy rights on storage.objects.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('syllabi', 'syllabi', false, 20971520, array['application/pdf']),
  ('checkmywork', 'checkmywork', false, 10485760,
   array['image/jpeg', 'image/png', 'image/webp', 'image/heic'])
on conflict (id) do nothing;

-- ===================================================================  syllabi

create policy "syllabi: owner reads"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'syllabi'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "syllabi: owner uploads"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'syllabi'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "syllabi: owner deletes"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'syllabi'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

-- ===============================================================  checkmywork

create policy "checkmywork: owner reads"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'checkmywork'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "checkmywork: owner uploads"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'checkmywork'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "checkmywork: owner deletes"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'checkmywork'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
