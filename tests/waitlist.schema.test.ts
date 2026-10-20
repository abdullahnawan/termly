import { describe, expect, it } from "vitest";

import {
  waitlistInputSchema,
  waitlistResponseSchema,
} from "@/lib/validation/waitlist";

describe("waitlistInputSchema", () => {
  it("accepts a plain address", () => {
    const result = waitlistInputSchema.safeParse({ email: "a@uoguelph.ca" });
    expect(result.success).toBe(true);
  });

  it("normalises case and surrounding whitespace", () => {
    const result = waitlistInputSchema.parse({
      email: "  Abdullah@UoGuelph.CA  ",
    });
    expect(result.email).toBe("abdullah@uoguelph.ca");
  });

  it("keeps the source when given", () => {
    const result = waitlistInputSchema.parse({
      email: "a@b.co",
      source: "hero",
    });
    expect(result.source).toBe("hero");
  });

  it("treats source as optional", () => {
    const result = waitlistInputSchema.parse({ email: "a@b.co" });
    expect(result.source).toBeUndefined();
  });

  it("rejects a missing email", () => {
    expect(waitlistInputSchema.safeParse({}).success).toBe(false);
  });

  it("rejects a non-string email", () => {
    expect(waitlistInputSchema.safeParse({ email: 42 }).success).toBe(false);
    expect(waitlistInputSchema.safeParse({ email: null }).success).toBe(false);
  });

  it("rejects a malformed address", () => {
    for (const email of [
      "not-an-email",
      "@uoguelph.ca",
      "a@",
      "a b@uoguelph.ca",
      "",
    ]) {
      expect(
        waitlistInputSchema.safeParse({ email }).success,
        `expected ${JSON.stringify(email)} to be rejected`,
      ).toBe(false);
    }
  });

  it("rejects an address past the RFC 5321 length limit", () => {
    const tooLong = `${"a".repeat(250)}@b.co`;
    expect(waitlistInputSchema.safeParse({ email: tooLong }).success).toBe(false);
  });

  it("rejects a source that is far too long", () => {
    const result = waitlistInputSchema.safeParse({
      email: "a@b.co",
      source: "x".repeat(200),
    });
    expect(result.success).toBe(false);
  });

  it("reports a usable message rather than a type code", () => {
    const result = waitlistInputSchema.safeParse({ email: "nope" });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]?.message).toMatch(/email address/i);
    }
  });
});

describe("waitlistResponseSchema", () => {
  it("accepts the success shape", () => {
    expect(waitlistResponseSchema.parse({ ok: true })).toEqual({ ok: true });
  });

  it("accepts the already-joined shape", () => {
    const parsed = waitlistResponseSchema.parse({ ok: true, alreadyJoined: true });
    expect(parsed.alreadyJoined).toBe(true);
  });

  it("accepts the failure shape", () => {
    const parsed = waitlistResponseSchema.parse({ ok: false, error: "nope" });
    expect(parsed.ok).toBe(false);
    expect(parsed.error).toBe("nope");
  });

  it("rejects a response with no ok flag", () => {
    expect(waitlistResponseSchema.safeParse({ error: "x" }).success).toBe(false);
  });
});
