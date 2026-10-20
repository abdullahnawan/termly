-- 0005  storage buckets
--
-- Two private buckets. Every object must be stored under a top-level folder
-- named with the owner's uid:
--
--   syllabi/<uid>/<course>/<file>.pdf
--   checkmywork/<uid>/<attempt>/<n>.jpg
--
-- The policies compare that first path segment to auth.uid(), so the path is
-- the authorisation boundary. Signed URLs are issued server-side for reads.
--
-- If this file fails with "must be owner of table objects", create the two
-- buckets from the Storage UI and add these four policies there instead: the
-- SQL role is not always granted policy rights on storage.objects.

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
