"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";

import { confirmSyllabusReview } from "@/app/syllabus/[id]/review/actions";
import { EVENTS, capture } from "@/lib/analytics/posthog";
import {
  ASSESSMENT_TYPES,
  isLowConfidence,
  weightSum,
  weightsLookOff,
  type ReviewAssessment,
} from "@/lib/review";

function updateRow(
  rows: ReviewAssessment[],
  index: number,
  patch: Partial<ReviewAssessment>,
): ReviewAssessment[] {
  return rows.map((row, i) => (i === index ? { ...row, ...patch } : row));
}

function lowClass(confidence: number, extra = ""): string {
  const base =
    "w-full rounded-sm border bg-paper-raised px-2 py-1.5 text-[0.875rem] text-ink";
  if (isLowConfidence(confidence)) {
    return `${base} border-load bg-load-wash ${extra}`.trim();
  }
  return `${base} border-rule ${extra}`.trim();
}

export function SyllabusReviewForm({
  syllabusId,
  courseCode,
  initialAssessments,
  initialNotes,
}: {
  syllabusId: string;
  courseCode: string;
  initialAssessments: ReviewAssessment[];
  initialNotes: string | null;
}) {
  const router = useRouter();
  const [rows, setRows] = useState(initialAssessments);
  const [notes, setNotes] = useState(initialNotes ?? "");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sum = useMemo(() => weightSum(rows), [rows]);
  const off = useMemo(() => weightsLookOff(rows), [rows]);

  async function onConfirm() {
    if (pending) return;
    setPending(true);
    setError(null);

    const result = await confirmSyllabusReview(syllabusId, {
      assessments: rows,
      grading_notes: notes.trim() ? notes.trim() : null,
    });

    if (!result.ok) {
      setError(result.error ?? "Couldn't confirm that. Try again.");
      setPending(false);
      return;
    }

    capture(EVENTS.assessmentsConfirmed, {
      course_code: courseCode,
      syllabus_id: syllabusId,
      assessment_count: rows.length,
      shared_ok: result.sharedOk !== false,
    });

    if (result.sharedOk === false) {
      setError(
        "Deadlines are saved for you, but classmates didn't get the shared copy. You can keep using your list.",
      );
      setPending(false);
      // Still leave them on the page so they see the warning, then go home.
      window.setTimeout(() => {
        router.replace("/dashboard");
        router.refresh();
      }, 2500);
      return;
    }

    router.replace("/dashboard");
    router.refresh();
  }

  return (
    <div className="mt-8">
      {off && (
        <p
          role="status"
          className="mb-4 max-w-[52ch] rounded-sm border border-load bg-load-wash px-3 py-2 text-[0.875rem] text-ink"
        >
          Weights add up to {sum.toFixed(1)}%, not ~100%. Fix them or confirm
          anyway if the outline is incomplete.
        </p>
      )}

      <div className="overflow-x-auto border-t border-rule">
        <table className="w-full min-w-[40rem] border-collapse text-left text-[0.875rem]">
          <thead>
            <tr className="border-b border-rule text-ink-faint">
              <th className="py-2 pr-3 font-medium">Name</th>
              <th className="py-2 pr-3 font-medium">Type</th>
              <th className="py-2 pr-3 font-medium">Due</th>
              <th className="py-2 pr-3 font-medium">Time</th>
              <th className="py-2 pr-3 font-medium">Weight %</th>
              <th className="py-2 font-medium">Quote</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => (
              <tr key={`${row.name}-${index}`} className="border-b border-rule-soft align-top">
                <td className="py-2 pr-3">
                  <input
                    value={row.name}
                    onChange={(event) =>
                      setRows(updateRow(rows, index, { name: event.target.value }))
                    }
                    className={lowClass(row.confidence)}
                    aria-label={`Name for row ${index + 1}`}
                  />
                </td>
                <td className="py-2 pr-3">
                  <select
                    value={row.type}
                    onChange={(event) =>
                      setRows(
                        updateRow(rows, index, {
                          type: event.target.value as ReviewAssessment["type"],
                        }),
                      )
                    }
                    className={lowClass(row.confidence)}
                    aria-label={`Type for row ${index + 1}`}
                  >
                    {ASSESSMENT_TYPES.map((type) => (
                      <option key={type} value={type}>
                        {type}
                      </option>
                    ))}
                  </select>
                </td>
                <td className="py-2 pr-3">
                  <input
                    type="date"
                    value={row.due_date ?? ""}
                    onChange={(event) =>
                      setRows(
                        updateRow(rows, index, {
                          due_date: event.target.value || null,
                          due_time: event.target.value ? row.due_time : null,
                        }),
                      )
                    }
                    className={lowClass(row.confidence, "tnum")}
                    aria-label={`Due date for row ${index + 1}`}
                  />
                </td>
                <td className="py-2 pr-3">
                  <input
                    type="time"
                    value={row.due_time ?? ""}
                    disabled={!row.due_date}
                    onChange={(event) =>
                      setRows(
                        updateRow(rows, index, {
                          due_time: event.target.value || null,
                        }),
                      )
                    }
                    className={lowClass(row.confidence, "tnum disabled:opacity-50")}
                    aria-label={`Due time for row ${index + 1}`}
                  />
                </td>
                <td className="py-2 pr-3">
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step={0.01}
                    value={row.weight_pct ?? ""}
                    onChange={(event) => {
                      const raw = event.target.value;
                      setRows(
                        updateRow(rows, index, {
                          weight_pct: raw === "" ? null : Number(raw),
                        }),
                      );
                    }}
                    className={lowClass(row.confidence, "tnum w-[5.5rem]")}
                    aria-label={`Weight for row ${index + 1}`}
                  />
                </td>
                <td className="py-2">
                  <p className="max-w-[18rem] text-[0.8125rem] leading-snug text-ink-soft">
                    {row.source_quote}
                  </p>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="mt-6 max-w-[36rem]">
        <label htmlFor="grading_notes" className="text-[0.875rem] text-ink">
          Grading notes
        </label>
        <textarea
          id="grading_notes"
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
          rows={3}
          className="mt-1.5 w-full rounded-sm border border-rule bg-paper-raised px-3 py-2 text-[0.875rem] text-ink"
        />
      </div>

      {error && (
        <p role="alert" className="mt-4 text-[0.875rem] text-load">
          {error}
        </p>
      )}

      <button
        type="button"
        disabled={pending}
        onClick={onConfirm}
        className="mt-6 rounded-sm bg-ink px-4 py-2.5 font-display text-[0.9375rem] font-medium text-paper transition-colors hover:bg-ink-soft disabled:opacity-60"
      >
        {pending ? "Confirming…" : "Confirm deadlines"}
      </button>
    </div>
  );
}
