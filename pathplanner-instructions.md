PathPlanner: Instructions

Feature 3 of 3 in Termly. Read termly-instructions.md first for the stack, shared rules and conventions.

Purpose

PathPlanner is why students keep coming back. It turns the university's course calendar into a visual prerequisite graph, shows where the student is in their degree, and plans around co-op work terms. That co-op planning is a gap most degree-audit tools ignore.

User flow
The student's school comes from their profile. In-progress courses come automatically from Syllabus Sync (courses.status = in_progress).
The student marks completed courses: by search, by selecting several at once, or by pasting a transcript as text.
The graph view shows every course in one of four states: completed, in progress, unlocked (all prerequisites met) or locked.
Clicking a course shows its description, prerequisites, which terms it's offered in and what it unlocks.
Term planner: the student lays out future terms, including co-op work terms from their profile's term sequence, and drags courses into academic terms.
Conflicts are flagged:
A course placed before its prerequisites
A course placed in a term it isn't offered in
A course only offered in a term the student will be on work term
Data
Table	Columns
catalog	school, course_code, title, description, credits, terms_offered[] (F / W / S), source_url, scraped_at
prereqs	school, course_code, expression (JSON tree), raw_text
profiles	school, program, term_sequence (e.g. ["F24:A","W25:A","S25:WT","F25:A",...])
courses	user_id, course_code, term, status (planned / in_progress / completed)

Prerequisites are often written as "A and (B or C)." Store them as a tree, not as flat pairs:

json
{"op": "and", "items": ["ENGG*1500", {"op": "or", "items": ["MATH*1200", "MATH*1210"]}]}

Always keep raw_text next to the tree, so a bad parse can be fixed by hand.

Scraper (Python, run by hand)
One script per school: scrapers/guelph.py, scrapers/waterloo.py, and so on.
Output: data/<school>/catalog.json and data/<school>/prereqs.json. Commit these files.
Parse prerequisite text into the tree with a rule-based parser first. Only send lines the parser can't handle to the Claude API, and mark those needs_review.
A separate scripts/seed-catalog.ts upserts the JSON into Postgres.
Respect robots.txt, add a delay between requests, and cache the raw HTML locally.
Graph view
Use React Flow with automatic layout (dagre or elk), arranged left to right by year level.
Filter by subject code and by "show only my path."
Use one accent color for unlocked courses and a muted color for locked ones. Completed and in-progress courses each get their own clear style.
Must stay usable at 300+ nodes: show only the student's subjects by default, with the rest behind a filter.
Done when
 Guelph's full course calendar is scraped, and 95%+ of prerequisite lines parse into trees without help from the AI
 My own degree path shows correctly, checked against the official program page
 All three conflict types are detected in hand-made test plans
 A second school (Waterloo or McMaster) is scraped and works with no code changes outside its scraper
 The graph loads in under 2 seconds on a mid-range phone for a single program
Tests
Prerequisite parser: 30+ real prerequisite strings with expected trees
Unlock logic: given completed courses and a tree, check the state
Conflict detection for each of the three conflict types
Seed script is idempotent (running it twice gives the same database state)
Out of scope for now

Crowdsourced difficulty ratings, real-time course section availability, official degree audit integration.