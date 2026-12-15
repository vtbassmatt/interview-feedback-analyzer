import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { classify, emptyFilters, filterFeedback, rankThemes, summarize } from "./analysis";
import { satisfactionLabel, type Feedback } from "./feedback";
import { parseSurvey } from "./survey";
import { issueMatches, matchesAnyIssue, priorityWeight, rankIssues } from "./priorities";
import { simulatedDateForId, simulatedDates, summarizeTrends } from "./trends";

const csv = readFileSync(new URL("../../../vscode_ai_feedback.csv", import.meta.url), "utf8");
const survey = parseSurvey(csv);

function item(overrides: Partial<Feedback> = {}): Feedback {
  return {
    id: "test:1", source: { id: "test", label: "Test", kind: "survey" },
    occurredAt: null, concern: "", request: "", comment: "",
    satisfaction: 3, nps: null, ratings: {},
    segments: { userType: "Professional", experience: "Senior", companySize: "Large", language: "Python" },
    ...overrides,
  };
}

test("bundled CSV preserves all 250 unique responses, ratings, provenance, and absent dates", () => {
  assert.equal(survey.length, 250);
  assert.equal(new Set(survey.map((response) => response.id)).size, 250);
  assert.equal(survey[0].concern, "Agent mode sometimes generates non-compliant code that doesn't pass our linters");
  assert.equal(survey[0].ratings.agent, 5);
  assert.equal(survey[249].id, "survey:250");
  assert.ok(survey.every((response) => response.occurredAt === null && response.source.kind === "survey"));
});

test("CSV handles commas, escaped quotes, CRLF and multiline feedback without losing alignment", () => {
  const [header, first] = csv.split("\n");
  const special = first.replace(
    '"Agent mode sometimes generates non-compliant code that doesn\'t pass our linters"',
    '"Slow, says ""done""\r\nbut fails"',
  );
  const parsed = parseSurvey(`\ufeff${header}\r\n${special}\r\n`);
  assert.equal(parsed[0].concern, 'Slow, says "done"\r\nbut fails');
  assert.equal(parsed[0].segments.language, "TypeScript");
});

test("malformed survey input fails explicitly rather than yielding misleading partial data", () => {
  const [header, first] = csv.split("\n");
  assert.throws(() => parseSurvey("ResponseID\n1"), /missing columns/);
  assert.throws(() => parseSurvey(header), /no responses/);
  assert.throws(() => parseSurvey(`${header}\n${first.replace("1,9,4,", "1,11,4,")}`), /Invalid NPS_Score/);
  assert.throws(() => parseSurvey(`${header}\n${first.replace("1,9,4,", "1,9,,")}`), /Invalid Overall_Satisfaction/);
  assert.throws(() => parseSurvey(`${header}\n${first}\n${first}`), /Duplicate survey ResponseID/);
  assert.throws(() => parseSurvey(`${header},ResponseID\n${first},1`), /duplicate columns/);
  assert.throws(() => parseSurvey(`${header}\n${first},extra`));
});

test("keyword classification tracks evidence fields, not general praise, with one match per theme", () => {
  const tagged = item({ concern: "Slow, slow responses and unreliable errors", request: "Better reliability", comment: "I love next edit suggestions" });
  assert.deepEqual(classify(tagged).find((match) => match.themeId === "reliability"),
    { themeId: "reliability", inConcern: true, inRequest: true });
  assert.equal(classify(tagged).filter((match) => match.themeId === "performance").length, 1);
  assert.ok(!classify(tagged).some((match) => match.themeId === "suggestions"));
  assert.deepEqual(classify(item({ concern: "Nothing major", comment: "Wonderful!" })), []);
});

test("ranking prioritizes dislike-field frequency, then dissatisfied subset; requests do not inflate concerns", () => {
  const ranked = rankThemes([
    item({ concern: "Unreliable", request: "Better reliability", satisfaction: 1 }),
    item({ concern: "Unreliable", satisfaction: 5 }),
    item({ concern: "Slow", request: "Faster", satisfaction: 1 }),
    item({ request: "Faster" }),
    item({ concern: "Model choice", satisfaction: 1 }),
    item({ concern: "Model availability", satisfaction: 2 }),
  ]);
  assert.deepEqual(ranked.slice(0, 3).map((theme) => theme.id), ["models", "reliability", "performance"]);
  const performance = ranked.find((theme) => theme.id === "performance");
  assert.equal(performance?.count, 2);
  assert.equal(performance.concerns, 1);
  assert.equal(performance.requests, 2);
  assert.equal(performance.dissatisfied, 1);
});

test("cohort filters compose and search is literal, trimmed, and case-insensitive", () => {
  const matches = filterFeedback(survey, {
    ...emptyFilters, query: " AGENT ", experience: "Senior", language: "Python", satisfaction: "Neutral",
  });
  assert.ok(matches.length > 0);
  assert.ok(matches.every((response) => response.segments.experience === "Senior" &&
    response.segments.language === "Python" && response.satisfaction === 3));
  assert.equal(filterFeedback(survey, { ...emptyFilters, query: "[no such text]" }).length, 0);
  assert.equal(filterFeedback(survey, { ...emptyFilters, query: "survey:250" })[0].id, "survey:250");
});

test("NPS uses promoter/detractor boundaries and excludes missing ratings from denominators", () => {
  const summary = summarize([
    item({ nps: 10, satisfaction: 5 }), item({ nps: 9, satisfaction: 4 }),
    item({ nps: 8, satisfaction: 3 }), item({ nps: 7, satisfaction: 2 }),
    item({ nps: 6, satisfaction: 1 }), item({ nps: 0, satisfaction: null }),
    item({ nps: null, satisfaction: null }),
  ]);
  assert.equal(summary.nps, 0);
  assert.equal(summary.npsCount, 6);
  assert.equal(summary.satisfaction, 3);
  assert.equal(summary.satisfactionCount, 5);
  assert.equal(summary.dissatisfied, 2);
  assert.equal(satisfactionLabel(4), "Satisfied");
  assert.equal(satisfactionLabel(3), "Neutral");
  assert.equal(satisfactionLabel(2), "Dissatisfied");
});

test("empty or unrated cohorts do not fabricate zero-valued satisfaction or NPS", () => {
  assert.equal(summarize([]).nps, null);
  assert.equal(summarize([]).satisfaction, null);
  assert.equal(summarize([item({ satisfaction: null })]).satisfactionCount, 0);
  assert.equal(satisfactionLabel(null), "Not rated");
  assert.deepEqual(rankThemes([]), []);
});

test("issue points apply satisfaction and cohort weights without treating missing ratings as neutral", () => {
  const student = { userType: "Student", experience: "", companySize: "", language: "" };
  const freelancer = { ...student, userType: "Freelancer" };
  assert.equal(priorityWeight(item({ satisfaction: 1, segments: student })), 12);
  assert.equal(priorityWeight(item({ satisfaction: 2, segments: freelancer })), 6);
  assert.equal(priorityWeight(item({ satisfaction: 3 })), 1);
  assert.equal(priorityWeight(item({ satisfaction: 4 })), 0.5);
  assert.equal(priorityWeight(item({ satisfaction: 5 })), 0.25);
  assert.equal(priorityWeight(item({ satisfaction: null })), null);
});

test("issue ranking sums each matching dislike once, counts cohorts, and keeps unrated evidence unscored", () => {
  const student = { userType: "Student", experience: "", companySize: "", language: "" };
  const rows = [
    item({ id: "test:1", concern: "Documentation quality is poor", satisfaction: 1, segments: student }),
    item({ id: "test:2", concern: "Documentation is poor and outdated", satisfaction: 2 }),
    item({ id: "test:3", concern: "Documentation quality is poor", satisfaction: null }),
    item({ id: "test:4", concern: "My quota is restrictive", satisfaction: 2 }),
    item({ id: "test:5", concern: "No complaint", request: "Better documentation", satisfaction: 1 }),
  ];
  const ranked = rankIssues(rows);
  assert.equal(ranked[0].id, "learning");
  assert.equal(ranked[0].score, 14);
  assert.equal(ranked[0].count, 3);
  assert.equal(ranked[0].rated, 2);
  assert.equal(ranked[0].low, 2);
  assert.equal(ranked[0].one, 1);
  assert.equal(ranked[0].preferred, 1);
  assert.equal(ranked[0].preferredScore, 12);
  assert.equal(ranked[0].otherScore, 2);
  assert.equal(ranked[0].example.id, "test:1");
  assert.equal(issueMatches(rows[4], "learning"), false);
  assert.equal(matchesAnyIssue(rows[4]), false);
  assert.deepEqual(rankIssues([rows[2]]), []);
});

test("simulated dates are stable across parsing and order, while original dates remain absent", () => {
  const reversed = parseSurvey(csv.split("\n").filter(Boolean).slice(1).reverse().reduce(
    (result, line) => `${result}\n${line}`, csv.split("\n")[0],
  ));
  const byId = new Map(reversed.map((response) => [response.id, response.simulatedAt]));
  assert.ok(survey.every((response) =>
    response.occurredAt === null && response.simulatedAt === byId.get(response.id) &&
    simulatedDates.some((date) => date === response.simulatedAt),
  ));
  assert.equal(simulatedDateForId("survey:1"), survey[0].simulatedAt);
  assert.ok(simulatedDates.every((date) => survey.some((response) => response.simulatedAt === date)));
});

test("trend aggregation uses per-date rated denominators and leaves empty dates as gaps", () => {
  const data = summarizeTrends([
    item({ simulatedAt: simulatedDates[0], satisfaction: 1, ratings: { agent: 2 } }),
    item({ simulatedAt: simulatedDates[0], satisfaction: 4, ratings: { agent: 4 } }),
    item({ simulatedAt: simulatedDates[0], satisfaction: null }),
    item({ simulatedAt: simulatedDates[2], satisfaction: 3 }),
    item({ satisfaction: 5, ratings: { agent: 5 } }),
  ], "agent");
  assert.equal(data[0].responses, 3);
  assert.equal(data[0].satisfactionCount, 2);
  assert.equal(data[0].dissatisfied, 50);
  assert.equal(data[0].satisfied, 50);
  assert.equal(data[0].neutral, 0);
  assert.equal(data[0].satisfactionMean, 2.5);
  assert.equal(data[0].featureMean, 3);
  assert.equal(data[0].featureCount, 2);
  assert.equal(data[1].responses, 0);
  assert.equal(data[1].satisfactionMean, null);
  assert.equal(data[1].dissatisfied, null);
  assert.equal(data[2].neutral, 100);
  assert.equal(data[2].featureMean, null);
});
