import { describe, expect, it } from "vitest";

import { buildIcsCalendar } from "@/lib/calendar/ics";
import { assessmentEventTitle } from "@/lib/calendar/title";

describe("assessmentEventTitle", () => {
  it("formats course, name, and integer weight", () => {
    expect(
      assessmentEventTitle({
        courseCode: "ENGG*2120",
        name: "Midterm 1",
        weightPct: 20,
      }),
    ).toBe("ENGG*2120 · Midterm 1 (20%)");
  });

  it("omits weight when null", () => {
    expect(
      assessmentEventTitle({
        courseCode: "CIS*1500",
        name: "Lab 2",
        weightPct: null,
      }),
    ).toBe("CIS*1500 · Lab 2");
  });
});

describe("buildIcsCalendar", () => {
  it("emits all-day and timed events with CRLF lines", () => {
    const ics = buildIcsCalendar({
      assessments: [
        {
          id: "a1",
          name: "Essay",
          dueAt: "2026-03-15T00:00:00.000Z",
          hasDueTime: false,
          weightPct: 25,
          courseCode: "ENGL*1080",
        },
        {
          id: "a2",
          name: "Quiz 3",
          dueAt: "2026-03-20T16:00:00.000Z",
          hasDueTime: true,
          weightPct: 5,
          courseCode: "STAT*2040",
        },
      ],
    });

    expect(ics).toContain("BEGIN:VCALENDAR");
    expect(ics).toContain("X-WR-CALNAME:Termly");
    expect(ics).toContain("UID:a1@termly");
    expect(ics).toContain("DTSTART;VALUE=DATE:20260315");
    expect(ics).toContain("SUMMARY:ENGL*1080 · Essay (25%)");
    expect(ics).toContain("UID:a2@termly");
    expect(ics).toContain("DTSTART:20260320T160000Z");
    expect(ics).toContain("SUMMARY:STAT*2040 · Quiz 3 (5%)");
    expect(ics).toContain("END:VCALENDAR");
    expect(ics.includes("\r\n")).toBe(true);
  });

  it("skips nothing when the list is empty", () => {
    const ics = buildIcsCalendar({ assessments: [] });
    expect(ics).toContain("BEGIN:VCALENDAR");
    expect(ics).not.toContain("BEGIN:VEVENT");
  });
});
