"use client";

import { useState, useTransition } from "react";

import { deleteMyData } from "@/app/dashboard/account-actions";
import { EVENTS, capture } from "@/lib/analytics/posthog";

export function DeleteAccountPanel() {
  const [open, setOpen] = useState(false);
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function submit() {
    setError(null);
    startTransition(async () => {
      capture(EVENTS.accountDeleteStarted);
      const result = await deleteMyData(confirmation);
      // Successful path redirects; only errors return.
      if (result?.error) {
        setError(result.error);
      }
    });
  }

  return (
    <section className="mt-10 border-t border-rule pt-6">
      <h2 className="font-display text-[1.125rem] font-medium text-ink">
        Your data
      </h2>
      <p className="mt-0.5 max-w-[52ch] text-[0.875rem] text-ink-soft">
        Delete your account, outline PDFs, assessments, and the Termly Google
        calendar. This cannot be undone.
      </p>

      {!open ? (
        <button
          type="button"
          onClick={() => {
            setOpen(true);
            setError(null);
          }}
          className="mt-4 rounded-sm border border-rule bg-paper-raised px-3.5 py-2 font-display text-[0.875rem] font-medium text-ink transition-colors hover:border-ink-faint"
        >
          Delete my data
        </button>
      ) : (
        <div className="mt-4 max-w-[28rem] space-y-3">
          <p className="text-[0.875rem] text-ink-soft">
            Type <span className="font-mono text-ink">DELETE</span> to confirm.
          </p>
          <input
            value={confirmation}
            onChange={(event) => setConfirmation(event.target.value)}
            autoComplete="off"
            spellCheck={false}
            aria-label="Type DELETE to confirm"
            className="w-full rounded-sm border border-rule bg-paper-raised px-2.5 py-1.5 font-mono text-[0.875rem] text-ink outline-none focus:border-ink-faint"
          />
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={submit}
              disabled={pending || confirmation.trim().toUpperCase() !== "DELETE"}
              className="rounded-sm bg-load px-3.5 py-2 font-display text-[0.875rem] font-medium text-paper transition-colors hover:opacity-90 disabled:opacity-60"
            >
              {pending ? "Deleting…" : "Delete everything"}
            </button>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                setConfirmation("");
                setError(null);
              }}
              disabled={pending}
              className="rounded-sm border border-rule bg-paper-raised px-3.5 py-2 font-display text-[0.875rem] font-medium text-ink transition-colors hover:border-ink-faint disabled:opacity-60"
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
      )}
    </section>
  );
}
