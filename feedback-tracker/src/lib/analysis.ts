import { type Feedback, satisfactionLabel } from "./feedback";

export const themes = [
  {
    id: "reliability", label: "Reliability & code quality",
    description: "Reliability, errors, failures, broken code, validation, maintainability, code quality.",
    pattern: /\b(reliab\w*|unreliab\w*|errors?|fail\w*|break\w*|broken|bugs?|correct\w*|mistakes?|validation|quality|maintainab\w*|technical debt|loops?|unpredictab\w*|unusable|rarely (?:runs|works))\b/i,
  },
  {
    id: "context", label: "Context & instruction following",
    description: "Context, intent, conventions, instructions, memory, repeated mistakes, project awareness.",
    pattern: /\b(context|intent|conventions?|instructions?|retention|memory|project.aware|codebase|previous mistakes|same mistakes|understand\w*)\b/i,
  },
  {
    id: "performance", label: "Speed & resource use",
    description: "Slowness, latency, response times, IDE resources, indexing. Excludes generic code-performance requests.",
    pattern: /\b(slow\w*|latency|faster|caching|indexing|resource (?:usage|consumption)|response times?|takes? too long|performance (?:is inconsistent|degrades|impact))\b/i,
  },
  {
    id: "suggestions", label: "Suggestion interruptions & control",
    description: "Next edit suggestions, snippets, interruptions, shortcuts, timing, acceptance and dismissal.",
    pattern: /\b(next edit|snippets?|interrupt\w*|keybindings?|shortcuts?|dismiss\w*|suggestion (?:frequency|acceptance)|coding rhythm|muscle memory)\b/i,
  },
  {
    id: "cost", label: "Pricing, quotas & usage",
    description: "Quota, token usage, pricing, affordability, subscription and billing.",
    pattern: /\b(quotas?|tokens?|pricing|price|expensive|affordab\w*|billing|subscription|costs?)\b/i,
  },
  {
    id: "models", label: "Model choice & availability",
    description: "Model choice, switching, availability, model options, named models, local/offline models.",
    pattern: /\b(models?|claude|gpt|offline)\b/i,
  },
  {
    id: "learning", label: "Documentation & onboarding",
    description: "Documentation, tutorials, onboarding, training, guides, learning curve and adoption.",
    pattern: /\b(documentation|docs|tutorials?|onboarding|training|guides?|learning curve|adoption)\b/i,
  },
  {
    id: "governance", label: "Security, privacy & governance",
    description: "Security, privacy, compliance, governance, policies, sensitive code, approval and licensing.",
    pattern: /\b(secur\w*|privacy|compliance|governance|polic\w*|sensitive|approval|approved|licens\w*)\b/i,
  },
  {
    id: "tools", label: "Toolchain & workflow integration",
    description: "Integrations, tools, linters, formatters, debugging, testing, dependencies, Git and CI/CD.",
    pattern: /\b(integrat\w*|tools?|toolchains?|linters?|formatters?|debugg\w*|testing|tests?|dependencies|dependency|git|github|ci\/cd)\b/i,
  },
  {
    id: "coverage", label: "Language & domain coverage",
    description: "Languages, frameworks, architecture, infrastructure, mobile, databases, accessibility and localization.",
    pattern: /\b(languages?|frameworks?|architectur\w*|infrastructure|devops|mobile|ios|android|database|sql|accessibility|localization|internationalization|legacy|migration|cloud|design patterns)\b/i,
  },
  {
    id: "customization", label: "Prompts & customization",
    description: "Prompts, templates, customization, configuration, profiles and settings.",
    pattern: /\b(prompts?|templates?|customiz\w*|configur\w*|profiles?|settings)\b/i,
  },
  {
    id: "collaboration", label: "Team collaboration",
    description: "Collaboration, sharing, team-wide workflows, pair programming and productivity analytics.",
    pattern: /\b(collaborat\w*|shar\w*|team.wide|pair programming|team productivity|workflow (?:analysis|optimization))\b/i,
  },
];

export interface ThemeMatch {
  themeId: string;
  inConcern: boolean;
  inRequest: boolean;
}

export function classify(item: Feedback): ThemeMatch[] {
  return themes.flatMap((theme) => {
    const inConcern = theme.pattern.test(item.concern);
    const inRequest = theme.pattern.test(item.request);
    return inConcern || inRequest ? [{ themeId: theme.id, inConcern, inRequest }] : [];
  });
}

export interface Filters {
  query: string;
  userType: string;
  experience: string;
  companySize: string;
  language: string;
  satisfaction: string;
}

export const emptyFilters: Filters = {
  query: "", userType: "", experience: "", companySize: "", language: "", satisfaction: "",
};

export function filterFeedback(items: Feedback[], filters: Filters): Feedback[] {
  const query = filters.query.trim().toLowerCase();
  return items.filter((item) =>
    (!query || `${item.id} ${item.concern} ${item.request} ${item.comment}`.toLowerCase().includes(query)) &&
    (!filters.satisfaction || satisfactionLabel(item.satisfaction) === filters.satisfaction) &&
    (["userType", "experience", "companySize", "language"] as const).every(
      (key) => !filters[key] || filters[key] === item.segments[key],
    ),
  );
}

export function average(values: number[]): number | null {
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
}

export function summarize(items: Feedback[]) {
  const npsScores = items.flatMap((item) => item.nps === null ? [] : [item.nps]);
  const satisfaction = items.flatMap((item) => item.satisfaction === null ? [] : [item.satisfaction]);
  const promoters = npsScores.filter((score) => score >= 9).length;
  const detractors = npsScores.filter((score) => score <= 6).length;
  return {
    count: items.length,
    satisfaction: average(satisfaction),
    satisfactionCount: satisfaction.length,
    dissatisfied: satisfaction.filter((score) => score <= 2).length,
    nps: npsScores.length ? 100 * (promoters - detractors) / npsScores.length : null,
    npsCount: npsScores.length,
  };
}

export function rankThemes(items: Feedback[]) {
  const tagged = items.map((item) => ({ item, matches: classify(item) }));
  return themes.map((theme) => {
    const matched = tagged.filter(({ matches }) => matches.some((match) => match.themeId === theme.id));
    const concerns = matched.filter(({ matches }) => matches.some((match) => match.themeId === theme.id && match.inConcern));
    return {
      id: theme.id,
      label: theme.label,
      count: matched.length,
      concerns: concerns.length,
      requests: matched.filter(({ matches }) => matches.some((match) => match.themeId === theme.id && match.inRequest)).length,
      dissatisfied: concerns.filter(({ item }) => item.satisfaction !== null && item.satisfaction <= 2).length,
    };
  }).filter((theme) => theme.count > 0).sort(
    (a, b) => b.concerns - a.concerns || b.dissatisfied - a.dissatisfied || b.count - a.count || a.label.localeCompare(b.label),
  );
}
