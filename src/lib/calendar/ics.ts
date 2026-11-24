import { assessmentEventTitle } from "@/lib/calendar/title";

export type IcsAssessment = {
  id: string;
  name: string;
  dueAt: string;
  hasDueTime: boolean;
  weightPct: number | null;
  courseCode: string;
};

function fold(line: string): string {
  // RFC 5545 line folding at 75 octets; keep it simple for ASCII titles.
  if (line.length <= 75) return line;
  const parts: string[] = [];
  let rest = line;
  parts.push(rest.slice(0, 75));
  rest = rest.slice(75);
  while (rest.length > 0) {
    parts.push(` ${rest.slice(0, 74)}`);
    rest = rest.slice(74);
  }
  return parts.join("\r\n");
}

function escapeText(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\n/g, "\\n");
}

function formatUtcStamp(iso: string): string {
  const d = new Date(iso);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  const h = String(d.getUTCHours()).padStart(2, "0");
  const min = String(d.getUTCMinutes()).padStart(2, "0");
  const s = String(d.getUTCSeconds()).padStart(2, "0");
  return `${y}${m}${day}T${h}${min}${s}Z`;
}

function formatAllDay(iso: string): string {
  return iso.slice(0, 10).replace(/-/g, "");
}

export function buildIcsCalendar(args: {
  assessments: IcsAssessment[];
  productId?: string;
}): string {
  const now = formatUtcStamp(new Date().toISOString());
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    `PRODID:${args.productId ?? "-//Termly//Syllabus Sync//EN"}`,
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "X-WR-CALNAME:Termly",
  ];

  for (const row of args.assessments) {
    const title = escapeText(
      assessmentEventTitle({
        courseCode: row.courseCode,
        name: row.name,
        weightPct: row.weightPct,
      }),
    );
    const uid = `${row.id}@termly`;
    lines.push("BEGIN:VEVENT");
    lines.push(fold(`UID:${uid}`));
    lines.push(`DTSTAMP:${now}`);
    if (row.hasDueTime) {
      lines.push(`DTSTART:${formatUtcStamp(row.dueAt)}`);
      lines.push(`DTEND:${formatUtcStamp(row.dueAt)}`);
    } else {
      const day = formatAllDay(row.dueAt);
      lines.push(`DTSTART;VALUE=DATE:${day}`);
      lines.push(`DTEND;VALUE=DATE:${day}`);
    }
    lines.push(fold(`SUMMARY:${title}`));
    lines.push("END:VEVENT");
  }

  lines.push("END:VCALENDAR");
  return `${lines.join("\r\n")}\r\n`;
}
