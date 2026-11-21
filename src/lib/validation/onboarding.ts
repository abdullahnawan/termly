import { z } from "zod";

import { SCHOOLS } from "@/lib/profile";

const schoolIds = SCHOOLS.map((school) => school.id) as [string, ...string[]];

/** What the onboarding form is allowed to send. */
export const onboardingInputSchema = z.object({
  school: z.enum(schoolIds, "Pick your school."),
  term: z
    .string()
    .regex(/^[FWS]\d{2}$/, "Pick a term."),
});

export type OnboardingInput = z.infer<typeof onboardingInputSchema>;
