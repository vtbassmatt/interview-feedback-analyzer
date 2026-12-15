import { average } from "./analysis";
import type { Feature, Feedback } from "./feedback";

export const simulatedDates = ["2026-03-01", "2026-07-01", "2026-09-01"] as const;

export function simulatedDateForId(id: string): string {
  let hash = 2166136261;
  for (let index = 0; index < id.length; index++) {
    hash = Math.imul(hash ^ id.charCodeAt(index), 16777619);
  }
  return simulatedDates[(hash >>> 0) % simulatedDates.length];
}

export function summarizeTrends(items: Feedback[], feature: Feature) {
  return simulatedDates.map((date) => {
    const responses = items.filter((item) => item.simulatedAt === date);
    const satisfaction = responses.flatMap((item) =>
      item.satisfaction !== null && Number.isInteger(item.satisfaction) && item.satisfaction >= 1 && item.satisfaction <= 5 ? [item.satisfaction] : [],
    );
    const featureRatings = responses.flatMap((item) => {
      const score = item.ratings[feature];
      return score !== undefined && Number.isInteger(score) && score >= 1 && score <= 5 ? [score] : [];
    });
    const share = (count: number) => satisfaction.length ? 100 * count / satisfaction.length : null;
    return {
      date,
      responses: responses.length,
      satisfactionCount: satisfaction.length,
      satisfied: share(satisfaction.filter((score) => score >= 4).length),
      neutral: share(satisfaction.filter((score) => score === 3).length),
      dissatisfied: share(satisfaction.filter((score) => score <= 2).length),
      satisfactionMean: average(satisfaction),
      featureMean: average(featureRatings),
      featureCount: featureRatings.length,
    };
  });
}
