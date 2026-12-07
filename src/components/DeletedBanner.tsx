"use client";

import { useSearchParams } from "next/navigation";

export function DeletedBanner() {
  const params = useSearchParams();
  if (params.get("deleted") !== "1") return null;

  return (
    <p
      role="status"
      className="mt-6 border-l-2 border-cool bg-cool-wash/40 px-3 py-2.5 text-[0.875rem] text-ink"
    >
      Your Termly account and data were deleted.
    </p>
  );
}
