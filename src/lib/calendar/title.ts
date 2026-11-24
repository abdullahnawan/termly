/** Same title shape for Google Calendar events and the .ics feed. */
export function assessmentEventTitle(args: {
  courseCode: string;
  name: string;
  weightPct: number | null;
}): string {
  if (args.weightPct == null) {
    return `${args.courseCode} · ${args.name}`;
  }
  const weight = Number.isInteger(args.weightPct)
    ? String(args.weightPct)
    : args.weightPct.toFixed(1).replace(/\.0$/, "");
  return `${args.courseCode} · ${args.name} (${weight}%)`;
}
