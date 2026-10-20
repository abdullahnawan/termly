-- 0001  extensions and enumerated types
-- Enums rather than text + check constraints: a bad value fails at the type
-- level, and the allowed set is discoverable from the schema.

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
-- Terms a course is offered in: Fall / Winter / Summer.
create type public.term_offering as enum ('F', 'W', 'S');

-- A prerequisite row is one of three relationships to its course.
create type public.prereq_kind as enum ('prereq', 'coreq', 'restriction');

-- Shared -------------------------------------------------------------------
-- Which feature spent the tokens, for per-feature cost reporting.
create type public.ai_feature as enum ('syllabus_parse', 'checkmywork', 'prereq_parse', 'leak_guard');
