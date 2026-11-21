import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";
import {
  sharedAssessmentsMatch,
  sharedAssessmentsSchema,
  type SharedAssessments,
} from "@/lib/shared-syllabi";
import type { Json } from "@/types/database";

export type UpsertSharedResult =
  | { action: "inserted" }
  | { action: "incremented"; count: number }
  | { action: "replaced" }
  | { action: "kept"; count: number };

/**
 * Publish a confirmed list for classmates. Uses the service role because
 * students must not write shared_syllabi directly (RLS).
 *
 * Same list → bump confirmed_by_count. Different list → keep the version
 * with more confirmations; replace only when the existing count is 1.
 */
export async function upsertSharedOnConfirm(args: {
  school: string;
  courseCode: string;
  term: string;
  assessments: SharedAssessments;
}): Promise<UpsertSharedResult> {
  const admin = createAdminClient();
  const payload = args.assessments as unknown as Json;

  const { data: existing, error } = await admin
    .from("shared_syllabi")
    .select("id, assessments_json, confirmed_by_count")
    .eq("school", args.school)
    .eq("course_code", args.courseCode)
    .eq("term", args.term)
    .maybeSingle();

  if (error) {
    throw new Error(`shared_syllabi read failed: ${error.message}`);
  }

  if (!existing) {
    const inserted = await admin.from("shared_syllabi").insert({
      school: args.school,
      course_code: args.courseCode,
      term: args.term,
      assessments_json: payload,
      confirmed_by_count: 1,
    });
    if (inserted.error) {
      throw new Error(`shared_syllabi insert failed: ${inserted.error.message}`);
    }
    return { action: "inserted" };
  }

  const current = sharedAssessmentsSchema.safeParse(existing.assessments_json);
  const matches =
    current.success &&
    sharedAssessmentsMatch(current.data, args.assessments);

  if (matches) {
    const next = existing.confirmed_by_count + 1;
    const updated = await admin
      .from("shared_syllabi")
      .update({ confirmed_by_count: next })
      .eq("id", existing.id);
    if (updated.error) {
      throw new Error(`shared_syllabi increment failed: ${updated.error.message}`);
    }
    return { action: "incremented", count: next };
  }

  if (existing.confirmed_by_count > 1) {
    return { action: "kept", count: existing.confirmed_by_count };
  }

  const replaced = await admin
    .from("shared_syllabi")
    .update({
      assessments_json: payload,
      confirmed_by_count: 1,
    })
    .eq("id", existing.id);
  if (replaced.error) {
    throw new Error(`shared_syllabi replace failed: ${replaced.error.message}`);
  }
  return { action: "replaced" };
}
