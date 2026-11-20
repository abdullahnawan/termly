-- Scope cut, 2026-11-19: Termly is Syllabus Sync only, and extraction runs on
-- a model we train and host ourselves instead of a paid API.
--
-- So two groups of things go:
--
--   1. CheckMyWork and PathPlanner — tables, enums and the image bucket
--   2. dollar accounting — a self-hosted parse costs no money, so there is
--      nothing to meter. The per-student daily count stays: our own hardware
--      is still finite, and consume_ai_check() is what rations it
--
-- Nothing was ever written to any of this; neither feature was built. Still
-- irreversible, so run it against a dev project before production.

-- ==========================================================  dropped features

-- Policies and indexes go with the table.
drop table if exists public.attempts;
drop table if exists public.prereqs;
drop table if exists public.catalog;

drop type if exists public.cmw_verdict;
drop type if exists public.prereq_kind;
drop type if exists public.term_offering;

-- ============================================================  dollar columns

-- Which model version parsed a syllabus is worth keeping; what it cost is not.
alter table public.syllabi  drop column if exists token_cost;

-- ai_usage stops being a cost ledger and becomes a parse log: who parsed what,
-- with which model version. Accuracy comes from joining it to the corrections
-- students make on the review screen, so tokens and dollars buy us nothing.
alter table public.ai_usage drop column if exists cost_usd;
alter table public.ai_usage drop column if exists input_tokens;
alter table public.ai_usage drop column if exists output_tokens;

drop function if exists public.ai_spend_this_month();

-- ================================================================  ai_feature

-- Trim the enum to the features that still exist. Recreated rather than left
-- alone so the schema stops advertising features we removed. ai_usage.feature
-- is the only column using it.
alter table public.ai_usage
  alter column feature type text using feature::text;

drop type if exists public.ai_feature;
create type public.ai_feature as enum ('syllabus_parse');

alter table public.ai_usage
  alter column feature type public.ai_feature using feature::public.ai_feature;

-- ==========================================================  storage bucket

-- The CheckMyWork photo bucket. Delete the objects first or the bucket row
-- won't go. If this fails with "must be owner of table objects", do it from
-- the Storage UI instead — same note as 0005.
delete from storage.objects where bucket_id = 'checkmywork';
delete from storage.buckets where id = 'checkmywork';

drop policy if exists "checkmywork: owner reads"   on storage.objects;
drop policy if exists "checkmywork: owner uploads" on storage.objects;
drop policy if exists "checkmywork: owner deletes" on storage.objects;

notify pgrst, 'reload schema';
