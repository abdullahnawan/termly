"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import {
  deleteCourse,
  updateCourse,
} from "@/app/dashboard/course-actions";
import { EVENTS, capture } from "@/lib/analytics/posthog";

type Props = {
  courseId: string;
  courseCode: string;
  title: string | null;
  syllabusId: string;
  parseStatus: string;
  statusLabel: string;
};

export function CourseListItem({
  courseId,
  courseCode,
  title,
  syllabusId,
  parseStatus,
  statusLabel,
}: Props) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [code, setCode] = useState(courseCode);
  const [courseTitle, setCourseTitle] = useState(title ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function statusControl() {
    if (parseStatus === "pending" || parseStatus === "failed") {
      return (
        <Link
          href={`/syllabus/${syllabusId}`}
          className="text-cool underline decoration-rule underline-offset-4 hover:decoration-cool"
        >
          {statusLabel}
        </Link>
      );
    }
    if (parseStatus === "parsed") {
      return (
        <Link
          href={`/syllabus/${syllabusId}/review`}
          className="text-cool underline decoration-rule underline-offset-4 hover:decoration-cool"
        >
          {statusLabel}
        </Link>
      );
    }
    return <span>{statusLabel}</span>;
  }

  function save() {
    setError(null);
    startTransition(async () => {
      const result = await updateCourse({
        courseId,
        courseCode: code,
        title: courseTitle,
      });
      if (result.error) {
        setError(result.error);
        return;
      }
      capture(EVENTS.courseEdited, { course_id: courseId });
      setEditing(false);
      router.refresh();
    });
  }

  function remove() {
    setError(null);
    startTransition(async () => {
      const result = await deleteCourse(courseId);
      if (result.error) {
        setError(result.error);
        setConfirmingDelete(false);
        return;
      }
      capture(EVENTS.courseDeleted, { course_id: courseId });
      router.refresh();
    });
  }

  if (editing) {
    return (
      <li className="border-b border-rule-soft py-3.5">
        <div className="grid max-w-[28rem] gap-3">
          <label className="grid gap-1">
            <span className="text-[0.75rem] text-ink-faint">Course code</span>
            <input
              value={code}
              onChange={(event) => setCode(event.target.value)}
              autoComplete="off"
              spellCheck={false}
              className="rounded-sm border border-rule bg-paper-raised px-2.5 py-1.5 font-mono text-[0.875rem] text-ink outline-none focus:border-ink-faint"
            />
          </label>
          <label className="grid gap-1">
            <span className="text-[0.75rem] text-ink-faint">Title</span>
            <input
              value={courseTitle}
              onChange={(event) => setCourseTitle(event.target.value)}
              autoComplete="off"
              className="rounded-sm border border-rule bg-paper-raised px-2.5 py-1.5 text-[0.875rem] text-ink outline-none focus:border-ink-faint"
            />
          </label>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={save}
              disabled={pending}
              className="rounded-sm bg-ink px-3 py-1.5 font-display text-[0.8125rem] font-medium text-paper transition-colors hover:bg-ink-soft disabled:opacity-60"
            >
              {pending ? "Saving…" : "Save"}
            </button>
            <button
              type="button"
              onClick={() => {
                setEditing(false);
                setCode(courseCode);
                setCourseTitle(title ?? "");
                setError(null);
              }}
              disabled={pending}
              className="rounded-sm border border-rule bg-paper-raised px-3 py-1.5 font-display text-[0.8125rem] font-medium text-ink transition-colors hover:border-ink-faint disabled:opacity-60"
            >
              Cancel
            </button>
          </div>
          {error && (
            <p role="alert" className="text-[0.8125rem] text-load">
              {error}
            </p>
          )}
        </div>
      </li>
    );
  }

  return (
    <li className="flex flex-col gap-2 border-b border-rule-soft py-3.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-6">
      <div className="min-w-0">
        <p className="font-mono text-[0.9375rem] text-ink">{courseCode}</p>
        {title && (
          <p className="mt-0.5 text-[0.875rem] text-ink-soft">{title}</p>
        )}
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[0.8125rem]">
          <button
            type="button"
            onClick={() => {
              setConfirmingDelete(false);
              setEditing(true);
              setError(null);
            }}
            className="text-cool underline decoration-rule underline-offset-4 hover:decoration-cool"
          >
            Edit
          </button>
          {confirmingDelete ? (
            <>
              <span className="text-ink-faint">Delete this course and its calendar events?</span>
              <button
                type="button"
                onClick={remove}
                disabled={pending}
                className="text-load underline decoration-rule underline-offset-4 hover:decoration-load disabled:opacity-60"
              >
                {pending ? "Deleting…" : "Confirm delete"}
              </button>
              <button
                type="button"
                onClick={() => setConfirmingDelete(false)}
                disabled={pending}
                className="text-ink-faint underline decoration-rule underline-offset-4 hover:decoration-cool disabled:opacity-60"
              >
                Cancel
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => {
                setConfirmingDelete(true);
                setError(null);
              }}
              className="text-ink-faint underline decoration-rule underline-offset-4 hover:decoration-cool"
            >
              Delete
            </button>
          )}
        </div>
        {error && (
          <p role="alert" className="mt-1.5 text-[0.8125rem] text-load">
            {error}
          </p>
        )}
      </div>
      <span className="shrink-0 text-[0.8125rem] text-ink-faint">
        {statusControl()}
      </span>
    </li>
  );
}
