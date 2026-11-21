/**
 * Guelph course codes look like CIS*1250. Students also type CIS-1250 or
 * CIS 1250. Everything else we reject rather than guess.
 */

const COURSE_CODE_RE = /^[A-Z]{2,5}\*\d{4}$/;

/** Words people type when they mean a term, not a subject. */
const NOT_SUBJECTS = new Set([
  "FALL",
  "WINTER",
  "SUMMER",
  "SPRING",
  "TERM",
]);

/** Turn common typings into the canonical SUBJECT*#### form, or null. */
export function normalizeCourseCode(raw: string): string | null {
  const cleaned = raw
    .trim()
    .toUpperCase()
    .replace(/[\s\-–—_/]+/g, "*")
    .replace(/\*+/g, "*");

  if (!COURSE_CODE_RE.test(cleaned)) return null;

  const subject = cleaned.slice(0, cleaned.indexOf("*"));
  if (NOT_SUBJECTS.has(subject)) return null;

  return cleaned;
}

/** Safe folder segment for storage paths (* is awkward in object keys). */
export function courseCodePathSegment(code: string): string {
  return code.replace(/\*/g, "-");
}

export function isCourseCode(raw: string): boolean {
  return normalizeCourseCode(raw) !== null;
}
