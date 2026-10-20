const WEEKS = 12;

type Item = {
  week: number;
  weight: number;
  name: string;
  /** Exams and midterms carry the weight, so they read in ochre. */
  heavy?: boolean;
};

type Course = { code: string; title: string; items: Item[] };

/**
 * One term as it actually arrives: three courses whose midterms all land in
 * the same week. Nobody plans that -- it is just what three separate PDFs add
 * up to, which is the thing Termly exists to show you in August.
 */
const COURSES: Course[] = [
  {
    code: "ENGG*2120",
    title: "Material Science",
    items: [
      { week: 3, weight: 10, name: "Quiz 1" },
      { week: 7, weight: 25, name: "Midterm", heavy: true },
      { week: 10, weight: 15, name: "Lab report" },
    ],
  },
  {
    code: "CIS*2500",
    title: "Intermediate Programming",
    items: [
      { week: 4, weight: 12, name: "Assignment 2" },
      { week: 7, weight: 20, name: "Midterm", heavy: true },
      { week: 11, weight: 18, name: "Final project" },
    ],
  },
  {
    code: "MATH*2270",
    title: "Applied Differential Equations",
    items: [
      { week: 2, weight: 8, name: "Quiz 1" },
      { week: 7, weight: 20, name: "Midterm", heavy: true },
      { week: 9, weight: 10, name: "Quiz 3" },
    ],
  },
];

const CRUNCH_WEEK = 7;

const crunch = COURSES.flatMap((c) =>
  c.items.filter((i) => i.week === CRUNCH_WEEK),
);
const crunchWeight = crunch.reduce((sum, i) => sum + i.weight, 0);

export function TermGrid() {
  // Column 1 holds course codes, so week n lives in column n + 1.
  const columns = `6.5rem repeat(${WEEKS}, minmax(0, 1fr))`;

  return (
    <figure className="m-0">
      <div className="overflow-hidden rounded-sm border border-rule bg-paper-raised">
        <div className="flex items-baseline justify-between gap-3 border-b border-rule-soft px-3 py-2 sm:px-4">
          <span className="font-display text-[0.9375rem] font-semibold tracking-wide text-ink">
            Winter 2027
          </span>
          <span className="text-[0.75rem] text-ink-faint">
            3 courses · 9 assessments
          </span>
        </div>

        <div className="px-3 pb-3 pt-2 sm:px-4 sm:pb-4">
          <div className="grid gap-y-1" style={{ gridTemplateColumns: columns }}>
            {/* Week ruler */}
            <div aria-hidden className="pr-2" />
            {Array.from({ length: WEEKS }, (_, i) => (
              <div
                key={`wk-${i + 1}`}
                aria-hidden
                className={`pb-1 text-center text-[0.625rem] tnum ${
                  i + 1 === CRUNCH_WEEK
                    ? "font-semibold text-load"
                    : "text-ink-faint"
                }`}
              >
                {i + 1}
              </div>
            ))}

            {/* The crunch column, drawn behind the blocks. */}
            <div
              aria-hidden
              className="crunch-band -mx-px rounded-sm bg-load-wash"
              style={{
                gridColumn: CRUNCH_WEEK + 1,
                gridRow: `2 / span ${COURSES.length}`,
              }}
            />

            {COURSES.map((course) => (
              <CourseRow key={course.code} course={course} />
            ))}
          </div>
        </div>

        <figcaption className="border-t border-rule-soft bg-load-wash/40 px-3 py-2.5 sm:px-4">
          <p className="text-[0.8125rem] leading-snug text-ink">
            <span className="font-display font-semibold">
              Week {CRUNCH_WEEK}
            </span>{" "}
            holds {crunch.length} assessments worth{" "}
            <span className="tnum font-medium">{crunchWeight}%</span> of the
            term. None of the three outlines mentions the other two.
          </p>
        </figcaption>
      </div>
    </figure>
  );
}

function CourseRow({ course }: { course: Course }) {
  const byWeek = new Map(course.items.map((i) => [i.week, i]));

  return (
    <>
      <div className="relative z-10 flex items-center pr-2">
        <span
          className="font-display text-[0.8125rem] font-medium leading-none text-ink-soft"
          title={course.title}
        >
          {course.code}
        </span>
      </div>

      {Array.from({ length: WEEKS }, (_, i) => {
        const week = i + 1;
        const item = byWeek.get(week);

        return (
          <div key={week} className="relative z-10 px-px py-1">
            {item ? (
              <span
                className={`block h-5 rounded-[2px] ${
                  item.heavy
                    ? "bg-load/85 ring-1 ring-load"
                    : "bg-cool/35 ring-1 ring-cool/40"
                }`}
              >
                <span className="sr-only">
                  {course.code} {item.name}, week {week}, worth {item.weight}%
                </span>
              </span>
            ) : (
              <span className="block h-5 rounded-[2px] border border-dashed border-rule-soft" />
            )}
          </div>
        );
      })}
    </>
  );
}
