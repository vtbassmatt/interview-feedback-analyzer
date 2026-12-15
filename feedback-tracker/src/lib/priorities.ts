import type { Feedback } from "./feedback";

// These deliberately specific rules are hypotheses, not a complete taxonomy.
export const issues = [
  {
    id: "reliability",
    label: "Agent and product reliability reports",
    description: "Reports of unreliable, unstable, unusable, or failing agent/product behavior; some do not specify a failure mode.",
    pattern: /\b(?:(?:reliability|unreliable|unstable|instability|feature stability)\b|agent mode\b.*\b(?:unusable|errors?|failures?|unpredictable|breaks|loops|careless mistakes|fundamentally flawed|more problems)|(?:current implementation|features?)\b.*\b(?:reliability|unreliable))\b/i,
  },
  {
    id: "code-correctness",
    label: "Generated code correctness and validation",
    description: "Generated code that fails to work, misses edge cases, uses obsolete practices, or lacks validation.",
    pattern: /\b(?:generat\w* code\b.*\b(?:rarely runs|rarely works|outdated|deprecated|edge cases|error handling|quality|correctness)|code generation\b.*\b(?:outdated|deprecated|edge cases|error scenarios|error handling|quality)|(?:quality (?:assurance|control))\b.*\b(?:generated|ai-generated)|suggests deprecated or insecure coding practices)\b/i,
  },
  {
    id: "suggestion-interruption",
    label: "Next edit interrupts existing workflows",
    description: "Next edit suggestions, or snippet workflows disrupted by Copilot.",
    pattern: /\b(?:next edit suggestions|snippets? workflow\b.*\b(?:broken|copilot))\b/i,
  },
  {
    id: "suggestion-quality",
    label: "Suggestion quality and relevance",
    description: "Suggestion quality, incomplete suggestions, relevance, and limited filtering.",
    pattern: /\b(?:suggestion quality|incomplete suggestions|suggestion relevance|suggestion filtering)\b/i,
  },
  {
    id: "learning",
    label: "Documentation and learning resources",
    description: "Inadequate documentation, help, learning resources or training materials.",
    pattern: /\b(?:learning resources|training materials|proper training|documentation\b.*\b(?:could be (?:better|clearer)|poor|outdated|incomplete|fragmented|weaknesses|scattered))\b/i,
  },
  {
    id: "onboarding",
    label: "Steep learning curve and onboarding",
    description: "Difficulty becoming productive and complex onboarding.",
    pattern: /\b(?:learning curve|onboarding\b.*\b(?:complex|discourages))\b/i,
  },
  {
    id: "pricing",
    label: "Pricing and quota limits",
    description: "Restrictive quota, pricing, or the cost of using the product.",
    pattern: /\b(?:quotas?|pricing|cost(?:s| structure|-benefit)?)\b/i,
  },
  {
    id: "billing",
    label: "Billing and usage transparency",
    description: "Confusing subscription management, billing or cost transparency.",
    pattern: /\b(?:billing|subscription management|cost transparency)\b/i,
  },
  {
    id: "context",
    label: "Project context and conventions",
    description: "Failure to follow project-specific conventions, architecture, instructions or context.",
    pattern: /\b(?:project.specific conventions|project context|existing (?:architectural decisions|patterns and conventions)|project.specific instructions|previous mistakes|same mistakes)\b/i,
  },
  {
    id: "speed",
    label: "Response speed and IDE performance",
    description: "Slow responses, slow codebase analysis and resource impact on the IDE.",
    pattern: /\b(?:slow responses|performance is inconsistent|takes too long to analyze|performance impact on (?:ide|development environment))\b/i,
  },
  {
    id: "models",
    label: "Model selection and availability",
    description: "Confusing model switching or temporarily unavailable models.",
    pattern: /\b(?:model switching|claude\b.*\bdisabled|model availability)\b/i,
  },
  {
    id: "setup",
    label: "Difficult setup and configuration",
    description: "Complex setup or configuration that blocks adoption.",
    pattern: /\b(?:setup(?: and configuration| complexity)?\b.*\b(?:complex|difficult|barrier|discourages)|configuration\b.*\b(?:complex|difficult|cumbersome))\b/i,
  },
  {
    id: "support",
    label: "Insufficient support responsiveness",
    description: "Inadequate support responsiveness, resolution or support quality.",
    pattern: /\bsupport\b.*\b(?:responsiveness|resolution|response times|quality)\b/i,
  },
  {
    id: "maintainability",
    label: "Generated code creates technical debt",
    description: "Agent-created technical debt and generated-code maintainability concerns.",
    pattern: /\b(?:agent mode\b.*\btechnical debt|code generation\b.*\bmaintainability)\b/i,
  },
];

const satisfactionWeights: Record<number, number> = { 1: 4, 2: 2, 3: 1, 4: 0.5, 5: 0.25 };

export function issueMatches(item: Feedback, issueId: string): boolean {
  const issue = issues.find((entry) => entry.id === issueId);
  return issue ? issue.pattern.test(item.concern) : false;
}

export function matchesAnyIssue(item: Feedback): boolean {
  return issues.some((issue) => issue.pattern.test(item.concern));
}

export function priorityWeight(item: Feedback): number | null {
  if (item.satisfaction === null || !(item.satisfaction in satisfactionWeights)) return null;
  const cohortWeight = item.segments.userType === "Student" || item.segments.userType === "Freelancer" ? 3 : 1;
  return satisfactionWeights[item.satisfaction] * cohortWeight;
}

export function rankIssues(items: Feedback[]) {
  return issues.flatMap((issue) => {
    const matches = items.filter((item) => issue.pattern.test(item.concern));
    const scored = matches.flatMap((item) => {
      const weight = priorityWeight(item);
      return weight === null ? [] : [{ item, weight }];
    });
    if (!scored.length) return [];
    const preferred = scored.filter(({ item }) => item.segments.userType === "Student" || item.segments.userType === "Freelancer");
    const score = scored.reduce((sum, entry) => sum + entry.weight, 0);
    const preferredScore = preferred.reduce((sum, entry) => sum + entry.weight, 0);
    const example = scored.reduce((best, entry) => entry.weight > best.weight ? entry : best);
    return [{
      ...issue, score, count: matches.length, rated: scored.length,
      low: scored.filter(({ item }) => item.satisfaction !== null && item.satisfaction <= 2).length,
      one: scored.filter(({ item }) => item.satisfaction === 1).length,
      preferred: matches.filter((item) => item.segments.userType === "Student" || item.segments.userType === "Freelancer").length,
      preferredScore, otherScore: score - preferredScore,
      example: example.item,
    }];
  }).sort((a, b) => b.score - a.score || b.count - a.count || a.label.localeCompare(b.label));
}
