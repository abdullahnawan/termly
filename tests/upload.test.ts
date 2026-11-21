import { describe, expect, it } from "vitest";

import {
  courseCodePathSegment,
  normalizeCourseCode,
} from "../src/lib/course-code";
import {
  MAX_SYLLABUS_BYTES,
  assertPdfFile,
  courseCodeSchema,
  uploadMetaSchema,
} from "../src/lib/validation/upload";

describe("normalizeCourseCode", () => {
  it("accepts the canonical Guelph form", () => {
    expect(normalizeCourseCode("CIS*1250")).toBe("CIS*1250");
  });

  it("normalizes dashes and spaces", () => {
    expect(normalizeCourseCode("cis-1250")).toBe("CIS*1250");
    expect(normalizeCourseCode("ENGG 2120")).toBe("ENGG*2120");
  });

  it("rejects junk", () => {
    expect(normalizeCourseCode("Fall 2026")).toBeNull();
    expect(normalizeCourseCode("CIS")).toBeNull();
    expect(normalizeCourseCode("CIS*125")).toBeNull();
  });

  it("builds a storage-safe folder name", () => {
    expect(courseCodePathSegment("CIS*1250")).toBe("CIS-1250");
  });
});

describe("upload schemas", () => {
  it("accepts a normalized course code", () => {
    expect(courseCodeSchema.parse("cis-1250")).toBe("CIS*1250");
  });

  it("rejects a bad course code", () => {
    expect(courseCodeSchema.safeParse("nope").success).toBe(false);
  });

  it("accepts a storage path under a uuid folder", () => {
    const uid = "11111111-1111-4111-8111-111111111111";
    const file = "22222222-2222-4222-8222-222222222222.pdf";
    expect(
      uploadMetaSchema.parse({
        courseCode: "CIS*1250",
        filePath: `${uid}/CIS-1250/${file}`,
      }).courseCode,
    ).toBe("CIS*1250");
  });

  it("rejects a path that is not under a uuid", () => {
    expect(
      uploadMetaSchema.safeParse({
        courseCode: "CIS*1250",
        filePath: "not-a-uid/CIS-1250/file.pdf",
      }).success,
    ).toBe(false);
  });
});

describe("assertPdfFile", () => {
  it("allows a small PDF", () => {
    const file = new File(["%PDF"], "outline.pdf", { type: "application/pdf" });
    expect(assertPdfFile(file)).toBeNull();
  });

  it("rejects a non-PDF", () => {
    const file = new File(["x"], "photo.png", { type: "image/png" });
    expect(assertPdfFile(file)).toBe("PDF only.");
  });

  it("rejects oversized files", () => {
    const file = new File([new Uint8Array(MAX_SYLLABUS_BYTES + 1)], "big.pdf", {
      type: "application/pdf",
    });
    expect(assertPdfFile(file)).toBe("Keep the PDF under 20 MB.");
  });
});
