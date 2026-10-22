import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { Database } from "@/types/database";

/**
 * Makes two throwaway users and has each one try to get at the other's data.
 *
 * The policies in 0003 are only a claim until Postgres actually enforces
 * them, which is what this checks. Both users are deleted at the end, so
 * point it at a dev project rather than anything real.
 *
 * Skips itself if the keys aren't in .env.local, so `npm test` still works
 * with no database around.
 */

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

const configured = Boolean(url && publishableKey && serviceKey);

/** Postgres for "you're not allowed to do that". */
const NOT_PERMITTED = "42501";

type Client = SupabaseClient<Database>;

type Person = {
  id: string;
  email: string;
  password: string;
  client: Client;
};

describe.skipIf(!configured)("row-level security", () => {
  let admin: Client;
  let anon: Client;
  let alice: Person;
  let bob: Person;

  // Rows Alice owns, which Bob will try to reach.
  let aliceCourseId: string;
  let aliceSyllabusId: string;
  let aliceAssessmentId: string;
  let aliceAttemptId: string;

  async function makePerson(tag: string): Promise<Person> {
    const email = `rls-${tag}-${Date.now()}-${Math.random()
      .toString(36)
      .slice(2, 8)}@example.com`;
    const password = `pw-${Math.random().toString(36).slice(2)}-Aa1!`;

    const { data, error } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
    });
    if (error || !data.user) {
      throw new Error(`could not create ${tag}: ${error?.message}`);
    }

    const client = createClient<Database>(url!, publishableKey!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const signIn = await client.auth.signInWithPassword({ email, password });
    if (signIn.error) {
      throw new Error(`could not sign in ${tag}: ${signIn.error.message}`);
    }

    return { id: data.user.id, email, password, client };
  }

  beforeAll(async () => {
    admin = createClient<Database>(url!, serviceKey!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    anon = createClient<Database>(url!, publishableKey!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    alice = await makePerson("a");
    bob = await makePerson("b");

    // Written as Alice, so the policies let it through.
    const course = await alice.client
      .from("courses")
      .insert({
        user_id: alice.id,
        course_code: "ENGG*2120",
        title: "Material Science",
        term: "W27",
      })
      .select("id")
      .single();
    if (course.error) throw new Error(`seed course: ${course.error.message}`);
    aliceCourseId = course.data.id;

    const syllabus = await alice.client
      .from("syllabi")
      .insert({
        user_id: alice.id,
        course_id: aliceCourseId,
        file_path: `${alice.id}/engg2120/outline.pdf`,
      })
      .select("id")
      .single();
    if (syllabus.error) throw new Error(`seed syllabus: ${syllabus.error.message}`);
    aliceSyllabusId = syllabus.data.id;

    const assessment = await alice.client
      .from("assessments")
      .insert({
        course_id: aliceCourseId,
        user_id: alice.id,
        name: "Midterm",
        type: "midterm",
        weight_pct: 25,
      })
      .select("id")
      .single();
    if (assessment.error) {
      throw new Error(`seed assessment: ${assessment.error.message}`);
    }
    aliceAssessmentId = assessment.data.id;

    const attempt = await alice.client
      .from("attempts")
      .insert({
        user_id: alice.id,
        course_id: aliceCourseId,
        topic: "thermo",
        verdict: "error_found",
        wrong_step_index: 1,
        explanation: "net force is not just gravity",
        mistake_tag: "missing-force",
      })
      .select("id")
      .single();
    if (attempt.error) throw new Error(`seed attempt: ${attempt.error.message}`);
    aliceAttemptId = attempt.data.id;
  });

  afterAll(async () => {
    // Deleting the auth user takes everything they own with it.
    for (const person of [alice, bob]) {
      if (person?.id) await admin.auth.admin.deleteUser(person.id);
    }
  });

  // ------------------------------------------------------------- provisioning

  it("creates a profile for a new user via trigger", async () => {
    const { data, error } = await alice.client
      .from("profiles")
      .select("id, daily_ai_cap")
      .eq("id", alice.id)
      .single();

    expect(error).toBeNull();
    expect(data?.id).toBe(alice.id);
    // Default cap, so there's a limit from the very first request.
    expect(data?.daily_ai_cap).toBe(10);
  });

  it("creates a calendar token for a new user via trigger", async () => {
    const { data, error } = await admin
      .from("calendar_tokens")
      .select("token")
      .eq("user_id", alice.id)
      .single();

    expect(error).toBeNull();
    // Two UUIDs, dashes removed.
    expect(data?.token).toMatch(/^[0-9a-f]{64}$/);
  });

  // -------------------------------------------------------- owner isolation

  it("hides Alice's courses from Bob", async () => {
    const { data, error } = await bob.client.from("courses").select("id");
    expect(error).toBeNull();
    expect(data?.map((r) => r.id)).not.toContain(aliceCourseId);
    expect(data).toHaveLength(0);
  });

  it("hides Alice's syllabi from Bob", async () => {
    const { data } = await bob.client
      .from("syllabi")
      .select("id")
      .eq("id", aliceSyllabusId);
    expect(data).toHaveLength(0);
  });

  it("hides Alice's assessments from Bob", async () => {
    const { data } = await bob.client
      .from("assessments")
      .select("id")
      .eq("id", aliceAssessmentId);
    expect(data).toHaveLength(0);
  });

  it("hides Alice's attempts from Bob", async () => {
    const { data } = await bob.client
      .from("attempts")
      .select("id, explanation")
      .eq("id", aliceAttemptId);
    expect(data).toHaveLength(0);
  });

  it("hides Alice's calendar token from Bob", async () => {
    const { data } = await bob.client
      .from("calendar_tokens")
      .select("token")
      .eq("user_id", alice.id);
    expect(data).toHaveLength(0);
  });

  it("hides Alice's profile from Bob", async () => {
    const { data } = await bob.client
      .from("profiles")
      .select("id")
      .eq("id", alice.id);
    expect(data).toHaveLength(0);
  });

  it("stops Bob updating Alice's course", async () => {
    const { data } = await bob.client
      .from("courses")
      .update({ title: "owned by bob now" })
      .eq("id", aliceCourseId)
      .select("id");

    // Bob can't see the row, so there's nothing to update.
    expect(data ?? []).toHaveLength(0);

    const check = await alice.client
      .from("courses")
      .select("title")
      .eq("id", aliceCourseId)
      .single();
    expect(check.data?.title).toBe("Material Science");
  });

  it("stops Bob deleting Alice's course", async () => {
    await bob.client.from("courses").delete().eq("id", aliceCourseId);

    const check = await alice.client
      .from("courses")
      .select("id")
      .eq("id", aliceCourseId);
    expect(check.data).toHaveLength(1);
  });

  // ------------------------------------------------- forged ownership attempt

  it("stops Bob attaching an assessment to Alice's course", async () => {
    // The trigger replaces user_id with the course's real owner before the
    // policy runs, so saying you're Alice gets you nowhere.
    const { error } = await bob.client.from("assessments").insert({
      course_id: aliceCourseId,
      user_id: bob.id,
      name: "injected",
      type: "quiz",
      weight_pct: 5,
    });

    expect(error).not.toBeNull();

    const check = await alice.client
      .from("assessments")
      .select("name")
      .eq("course_id", aliceCourseId);
    expect(check.data?.map((r) => r.name)).not.toContain("injected");
  });

  it("stops Bob writing a course owned by Alice", async () => {
    const { error } = await bob.client.from("courses").insert({
      user_id: alice.id,
      course_code: "FAKE*1000",
      term: "W27",
    });
    expect(error).not.toBeNull();
  });

  // --------------------------------------------------- read-only to clients

  it("stops a student writing ai_usage", async () => {
    const { error } = await alice.client.from("ai_usage").insert({
      user_id: alice.id,
      feature: "checkmywork",
      model: "test",
      cost_usd: 0,
    });
    // If you could write these, the daily limit wouldn't hold.
    expect(error).not.toBeNull();
  });

  it("stops a student resetting their daily check count", async () => {
    const { error } = await alice.client
      .from("usage_daily")
      .insert({ user_id: alice.id, checks_used: 0 });
    expect(error).not.toBeNull();
  });

  it("stops a student writing shared_syllabi", async () => {
    const { error } = await alice.client.from("shared_syllabi").insert({
      school: "guelph",
      course_code: "ENGG*2120",
      term: "W27",
      assessments_json: [],
    });
    // Otherwise one person could push wrong dates to a whole class.
    expect(error).not.toBeNull();
  });

  it("stops a student writing the course catalog", async () => {
    const { error } = await alice.client
      .from("catalog")
      .insert({ school: "guelph", course_code: "FAKE*9999" });
    expect(error).not.toBeNull();
  });

  it("stops a student writing prerequisites", async () => {
    const { error } = await alice.client.from("prereqs").insert({
      school: "guelph",
      course_code: "FAKE*9999",
      expression: { op: "and", items: [] },
      raw_text: "none",
    });
    expect(error).not.toBeNull();
  });

  it("lets any signed-in student read the reference tables", async () => {
    for (const table of ["catalog", "prereqs", "shared_syllabi"] as const) {
      const { error } = await bob.client.from(table).select("*").limit(1);
      expect(error, `${table} should be readable`).toBeNull();
    }
  });

  // ------------------------------------------------ attempts column grant

  it("lets a student rate their own attempt", async () => {
    const { error } = await alice.client
      .from("attempts")
      .update({ helpful: true, flagged: false })
      .eq("id", aliceAttemptId);
    expect(error).toBeNull();
  });

  it("stops a student rewriting the AI's verdict on their own attempt", async () => {
    // Only helpful and flagged are writable. Editing the explanation would
    // make the helpful-rate number meaningless.
    const { error } = await alice.client
      .from("attempts")
      .update({ explanation: "rewritten by the student" })
      .eq("id", aliceAttemptId);

    expect(error?.code).toBe(NOT_PERMITTED);
  });

  // -------------------------------------------------------- sealed waitlist

  it("keeps the waitlist unreadable without the service key", async () => {
    const { data, error } = await anon.from("waitlist").select("email");
    // No policies, so nothing comes back. Not because of the filter.
    expect(error ? true : data?.length === 0).toBe(true);
  });

  it("keeps the waitlist unwritable without the service key", async () => {
    const { error } = await anon
      .from("waitlist")
      .insert({ email: `sealed-${Date.now()}@example.com` });
    expect(error).not.toBeNull();
  });

  it("keeps the waitlist unreadable even when signed in", async () => {
    const { data, error } = await alice.client.from("waitlist").select("email");
    expect(error ? true : data?.length === 0).toBe(true);
  });

  it("lets the service-role key through to the waitlist", async () => {
    const email = `admin-write-${Date.now()}@example.com`;
    const insert = await admin
      .from("waitlist")
      .insert({ email, source: "rls-test" })
      .select("id")
      .single();

    expect(insert.error).toBeNull();
    if (insert.data) {
      await admin.from("waitlist").delete().eq("id", insert.data.id);
    }
  });

  // ------------------------------------------------------- storage isolation

  it("stops Bob uploading into Alice's storage folder", async () => {
    const { error } = await bob.client.storage
      .from("syllabi")
      .upload(`${alice.id}/stolen.pdf`, new Blob(["x"], { type: "application/pdf" }));
    // First folder in the path has to be your own uid.
    expect(error).not.toBeNull();
  });
});

describe.skipIf(configured)("row-level security (skipped)", () => {
  it("needs Supabase credentials in .env.local", () => {
    expect(configured).toBe(false);
  });
});
