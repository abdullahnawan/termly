"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

import {
  importSharedSyllabus,
  parseUploadedSyllabus,
} from "@/app/syllabus/[id]/actions";
import { EVENTS, capture } from "@/lib/analytics/posthog";

export function SyllabusProcessForm({
  syllabusId,
  courseCode,
  sharedCount,
}: {
  syllabusId: string;
  courseCode: string;
  /** Null when no classmate match. */
  sharedCount: number | null;
}) {
  const router = useRouter();
  const [pending, setPending] = useState<"shared" | "parser" | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function run(kind: "shared" | "parser") {
    if (pending) return;
    setPending(kind);
    setError(null);

    const result =
      kind === "shared"
        ? await importSharedSyllabus(syllabusId)
        : await parseUploadedSyllabus(syllabusId);

    if (!result.ok) {
      setError(result.error ?? "That didn't work. Try again.");
      setPending(null);
      return;
    }

    capture(EVENTS.syllabusParsed, {
      course_code: courseCode,
      syllabus_id: syllabusId,
      source: result.source,
      assessment_count: sharedCount,
    });

    router.replace(`/syllabus/${syllabusId}/review`);
    router.refresh();
  }

  if (sharedCount !== null) {
    return (
      <div className="mt-8 max-w-[32rem]">
        <p className="text-[0.9375rem] leading-relaxed text-ink">
          Classmates already confirmed{" "}
          <span className="font-mono">{courseCode}</span>. Import their
          deadlines and skip reading the PDF.
        </p>
        {error && (
          <p role="alert" className="mt-4 text-[0.875rem] text-load">
            {error}
          </p>
        )}
        <button
          type="button"
          disabled={pending !== null}
          onClick={() => run("shared")}
          className="mt-6 rounded-sm bg-ink px-4 py-2.5 font-display text-[0.9375rem] font-medium text-paper transition-colors hover:bg-ink-soft disabled:opacity-60"
        >
          {pending === "shared"
            ? "Importing…"
            : `Import ${sharedCount} deadline${sharedCount === 1 ? "" : "s"} confirmed by classmates`}
        </button>
      </div>
    );
  }

  return (
    <div className="mt-8 max-w-[32rem]">
      <p className="text-[0.9375rem] leading-relaxed text-ink-soft">
        No classmate-confirmed outline for this course yet. Termly will read
        your PDF with the rules parser.
      </p>
      {error && (
        <p role="alert" className="mt-4 text-[0.875rem] text-load">
          {error}
        </p>
      )}
      <button
        type="button"
        disabled={pending !== null}
        onClick={() => run("parser")}
        className="mt-6 rounded-sm bg-ink px-4 py-2.5 font-display text-[0.9375rem] font-medium text-paper transition-colors hover:bg-ink-soft disabled:opacity-60"
      >
        {pending === "parser" ? "Reading…" : "Read this outline"}
      </button>
    </div>
  );
}
