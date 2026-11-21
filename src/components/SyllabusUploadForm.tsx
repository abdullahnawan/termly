"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";

import { registerSyllabusUpload } from "@/app/syllabus/actions";
import { EVENTS, capture } from "@/lib/analytics/posthog";
import { courseCodePathSegment, normalizeCourseCode } from "@/lib/course-code";
import { createClient } from "@/lib/supabase/client";
import {
  MAX_SYLLABUS_BYTES,
  assertPdfFile,
} from "@/lib/validation/upload";

function newObjectId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export function SyllabusUploadForm() {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [courseCode, setCourseCode] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [dragging, setDragging] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function pickFile(next: File | null) {
    setError(null);
    if (!next) {
      setFile(null);
      return;
    }
    const problem = assertPdfFile(next);
    if (problem) {
      setFile(null);
      setError(problem);
      return;
    }
    setFile(next);
  }

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setError(null);

    const code = normalizeCourseCode(courseCode);
    if (!code) {
      setError("Use a code like CIS*1250.");
      return;
    }
    if (!file) {
      setError("Choose a PDF first.");
      return;
    }
    const problem = assertPdfFile(file);
    if (problem) {
      setError(problem);
      return;
    }

    setPending(true);
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      setError("Sign in again.");
      setPending(false);
      return;
    }

    const filePath = `${user.id}/${courseCodePathSegment(code)}/${newObjectId()}.pdf`;
    const upload = await supabase.storage.from("syllabi").upload(filePath, file, {
      contentType: "application/pdf",
      upsert: false,
    });

    if (upload.error) {
      setError(
        upload.error.message.toLowerCase().includes("already exists")
          ? "That upload collided. Try again."
          : "Couldn't upload the PDF. Try again.",
      );
      setPending(false);
      return;
    }

    const result = await registerSyllabusUpload({
      courseCode: code,
      filePath,
    });

    if (!result.ok) {
      await supabase.storage.from("syllabi").remove([filePath]);
      setError(result.error ?? "Couldn't save that. Try again.");
      setPending(false);
      return;
    }

    capture(EVENTS.syllabusUploaded, {
      course_code: result.courseCode,
      syllabus_id: result.syllabusId,
    });
    router.replace(`/syllabus/${result.syllabusId}`);
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="mt-8 max-w-[28rem]" noValidate>
      <div>
        <label htmlFor="courseCode" className="text-[0.875rem] text-ink">
          Course code
        </label>
        <input
          id="courseCode"
          name="courseCode"
          value={courseCode}
          onChange={(event) => setCourseCode(event.target.value)}
          placeholder="CIS*1250"
          autoComplete="off"
          spellCheck={false}
          required
          className="mt-1.5 w-full rounded-sm border border-rule bg-paper-raised px-3 py-2.5 font-mono text-[0.9375rem] text-ink placeholder:text-ink-faint"
        />
        <p className="mt-1.5 text-[0.8125rem] text-ink-faint">
          Guelph style — CIS*1250 or CIS-1250 both work.
        </p>
      </div>

      <div className="mt-5">
        <span className="text-[0.875rem] text-ink">Outline PDF</span>
        <div
          role="button"
          tabIndex={0}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              inputRef.current?.click();
            }
          }}
          onClick={() => inputRef.current?.click()}
          onDragEnter={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={(event) => {
            event.preventDefault();
            setDragging(false);
          }}
          onDrop={(event) => {
            event.preventDefault();
            setDragging(false);
            const dropped = event.dataTransfer.files?.[0] ?? null;
            pickFile(dropped);
          }}
          className={`mt-1.5 flex min-h-[9rem] cursor-pointer flex-col items-center justify-center rounded-sm border border-dashed px-4 py-6 text-center transition-colors ${
            dragging
              ? "border-cool bg-cool-wash"
              : "border-rule bg-paper-raised hover:border-cool"
          }`}
        >
          <p className="text-[0.9375rem] text-ink">
            {file ? file.name : "Drop a PDF here, or click to choose"}
          </p>
          <p className="mt-1.5 max-w-[32ch] text-[0.8125rem] text-ink-faint">
            PDF only, up to {MAX_SYLLABUS_BYTES / (1024 * 1024)} MB. On a phone,
            pick a scanned outline or a saved PDF.
          </p>
          {file && (
            <p className="mt-2 text-[0.8125rem] text-ink-soft">
              {(file.size / (1024 * 1024)).toFixed(1)} MB
            </p>
          )}
        </div>
        <input
          ref={inputRef}
          type="file"
          accept="application/pdf,.pdf"
          className="sr-only"
          onChange={(event) => {
            pickFile(event.target.files?.[0] ?? null);
            event.target.value = "";
          }}
        />
      </div>

      {error && (
        <p role="alert" className="mt-4 text-[0.875rem] text-load">
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={pending}
        className="mt-7 rounded-sm bg-ink px-4 py-2.5 font-display text-[0.9375rem] font-medium text-paper transition-colors hover:bg-ink-soft disabled:opacity-60"
      >
        {pending ? "Uploading…" : "Upload outline"}
      </button>
    </form>
  );
}
