import type { ParsedAssessment } from "@/lib/validation/parser";

export type AssessmentCorrection = {
  before: ParsedAssessment | null;
  after: ParsedAssessment | null;
};

function identityKey(row: ParsedAssessment): string {
  return `${row.name.trim().toLowerCase()}|${row.type}`;
}

function sameDeadline(a: ParsedAssessment, b: ParsedAssessment): boolean {
  return (
    a.name === b.name &&
    a.type === b.type &&
    a.due_date === b.due_date &&
    a.due_time === b.due_time &&
    a.weight_pct === b.weight_pct
  );
}

/**
 * Diff the parser output against what the student confirmed. One entry per
 * changed, added, or removed assessment. Unchanged rows are omitted.
 */
export function diffAssessmentCorrections(
  before: ParsedAssessment[],
  after: ParsedAssessment[],
): AssessmentCorrection[] {
  const corrections: AssessmentCorrection[] = [];
  const usedAfter = new Set<number>();

  for (const left of before) {
    const exact = after.findIndex(
      (right, i) => !usedAfter.has(i) && sameDeadline(left, right),
    );
    if (exact >= 0) {
      usedAfter.add(exact);
      continue;
    }

    const editIndex = after.findIndex(
      (right, i) => !usedAfter.has(i) && identityKey(right) === identityKey(left),
    );
    if (editIndex >= 0) {
      usedAfter.add(editIndex);
      corrections.push({ before: left, after: after[editIndex]! });
      continue;
    }

    corrections.push({ before: left, after: null });
  }

  after.forEach((right, index) => {
    if (!usedAfter.has(index)) {
      corrections.push({ before: null, after: right });
    }
  });

  return corrections;
}
