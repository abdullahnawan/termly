-- Enums instead of text plus a check constraint. A bad value fails on the
-- type, and you can see what's allowed by looking at the schema.

create extension if not exists citext;      -- case-insensitive waitlist email

-- Syllabus Sync ------------------------------------------------------------
create type public.course_status as enum ('planned', 'in_progress', 'completed');

create type public.parse_status as enum ('pending', 'parsed', 'failed', 'confirmed');

create type public.assessment_type as enum (
  'exam', 'midterm', 'quiz', 'assignment',
  'lab', 'project', 'participation', 'other'
);

-- CheckMyWork --------------------------------------------------------------
create type public.cmw_verdict as enum ('correct', 'error_found', 'unreadable');

-- PathPlanner --------------------------------------------------------------
-- Fall, Winter, Summer.
create type public.term_offering as enum ('F', 'W', 'S');

-- How a prereq row relates to its course.
create type public.prereq_kind as enum ('prereq', 'coreq', 'restriction');

-- Shared -------------------------------------------------------------------
-- Which feature spent the tokens.
create type public.ai_feature as enum ('syllabus_parse', 'checkmywork', 'prereq_parse', 'leak_guard');
