export const features = {
  agent: "Agent mode",
  completion: "Code completion",
  chat: "Chat edit",
  nextEdit: "Next edit suggestions",
  models: "Model choice",
  enterprise: "Enterprise features",
  performance: "Performance",
  ease: "Ease of use",
} as const;

export type Feature = keyof typeof features;

export interface FeedbackSource {
  id: string;
  label: string;
  kind: "survey" | "github" | "hacker-news";
}

// Adapters preserve provenance and leave unavailable measurements absent.
// occurredAt is the original response/post time, never an import timestamp.
export interface Feedback {
  id: string;
  source: FeedbackSource;
  sourceUrl?: string;
  occurredAt: string | null;
  simulatedAt?: string;
  concern: string;
  request: string;
  comment: string;
  satisfaction: number | null;
  nps: number | null;
  ratings: Partial<Record<Feature, number>>;
  segments: {
    userType: string;
    experience: string;
    companySize: string;
    language: string;
  };
}

export type Satisfaction = "Satisfied" | "Neutral" | "Dissatisfied" | "Not rated";

export function satisfactionLabel(score: number | null): Satisfaction {
  if (score === null) return "Not rated";
  if (score >= 4) return "Satisfied";
  if (score <= 2) return "Dissatisfied";
  return "Neutral";
}
