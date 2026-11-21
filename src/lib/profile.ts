/**
 * School and term, as stored on profiles.
 *
 * School is a short id (`guelph`) so it matches `shared_syllabi.school` later.
 * The term a student is working in is the last `:A` entry in `term_sequence`.
 * `:A` is an academic term and `:WT` a work term; onboarding only writes `:A`.
 */

export const SCHOOLS = [{ id: "guelph", label: "University of Guelph" }] as const;

export type SchoolId = (typeof SCHOOLS)[number]["id"];

const SEASON_LABEL = { F: "Fall", W: "Winter", S: "Summer" } as const;
type Season = keyof typeof SEASON_LABEL;

/** Winter, then summer, then fall. Fall rolls into next year's winter. */
const SEASON_ORDER: Season[] = ["W", "S", "F"];

const TERM_CODE = /^[FWS]\d{2}$/;
const ACADEMIC_ENTRY = /^([FWS]\d{2}):A$/;

export function schoolLabel(id: string | null | undefined): string | null {
  if (!id) return null;
  return SCHOOLS.find((school) => school.id === id)?.label ?? id;
}

export function termCode(season: Season, year: number): string {
  return `${season}${String(year).slice(-2)}`;
}

export function termLabel(code: string | null | undefined): string | null {
  if (!code || !TERM_CODE.test(code)) return null;
  const season = code[0] as Season;
  const year = 2000 + Number(code.slice(1));
  return `${SEASON_LABEL[season]} ${year}`;
}

/** Guelph: winter through April, summer through August, fall through December. */
export function seasonOf(month: number): Season {
  if (month <= 3) return "W";
  if (month <= 7) return "S";
  return "F";
}

export function currentTermCode(now: Date): string {
  return termCode(seasonOf(now.getMonth()), now.getFullYear());
}

export function shiftTerm(code: string, delta: number): string {
  const season = code[0] as Season;
  let year = 2000 + Number(code.slice(1));
  let index = SEASON_ORDER.indexOf(season) + delta;
  while (index >= SEASON_ORDER.length) {
    index -= SEASON_ORDER.length;
    year += 1;
  }
  while (index < 0) {
    index += SEASON_ORDER.length;
    year -= 1;
  }
  return termCode(SEASON_ORDER[index], year);
}

/** Previous, current, and next. Enough to start a term, not a history. */
export function termChoices(now: Date): { code: string; label: string }[] {
  const current = currentTermCode(now);
  return [shiftTerm(current, -1), current, shiftTerm(current, 1)].map((code) => ({
    code,
    label: termLabel(code) ?? code,
  }));
}

export function isOfferedTerm(code: string, now: Date): boolean {
  return termChoices(now).some((choice) => choice.code === code);
}

/** The term they're working in, or null when onboarding isn't done. */
export function currentAcademicTerm(sequence: readonly string[]): string | null {
  for (let i = sequence.length - 1; i >= 0; i--) {
    const match = ACADEMIC_ENTRY.exec(sequence[i] ?? "");
    if (match) return match[1];
  }
  return null;
}

/**
 * Puts `term` at the end of the sequence as an academic term. A work term
 * already in the list stays where it is. Repeating the same term doesn't
 * duplicate it.
 */
export function withCurrentTerm(sequence: readonly string[], term: string): string[] {
  const entry = `${term}:A`;
  return [...sequence.filter((item) => item !== entry), entry];
}

export function onboardingDone(
  school: string | null | undefined,
  sequence: readonly string[] | null | undefined,
): boolean {
  return Boolean(school) && currentAcademicTerm(sequence ?? []) !== null;
}
