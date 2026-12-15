"use client";

import { useState } from "react";
import {
  average, classify, emptyFilters, filterFeedback, rankThemes, summarize, themes,
  type Filters,
} from "@/lib/analysis";
import { features, satisfactionLabel, type Feature, type Feedback } from "@/lib/feedback";
import { issueMatches, issues, matchesAnyIssue, priorityWeight, rankIssues } from "@/lib/priorities";
import Trends from "./trends";

const segments = [
  ["userType", "User type"],
  ["experience", "Experience"],
  ["companySize", "Company size"],
  ["language", "Language"],
] as const;

const percent = (part: number, total: number) => total ? `${Math.round(100 * part / total)}%` : "-";
const decimal = (value: number | null) => value === null ? "-" : value.toFixed(1);
const points = (value: number) => value.toLocaleString("en-US", { maximumFractionDigits: 2 });

export default function Workbench({ feedback }: { feedback: Feedback[] }) {
  const [filters, setFilters] = useState<Filters>(emptyFilters);
  const [selectedTheme, setSelectedTheme] = useState("");
  const [selectedIssue, setSelectedIssue] = useState("");
  const [limit, setLimit] = useState(20);
  const [order, setOrder] = useState("original");
  const [trendScope, setTrendScope] = useState("");
  const [trendFeature, setTrendFeature] = useState<Feature>("agent");
  const filtered = filterFeedback(feedback, filters);
  const summary = summarize(filtered);
  const ranked = rankThemes(filtered);
  const priorities = rankIssues(filtered);
  const issueUnmatched = filtered.filter((item) => !matchesAnyIssue(item));
  const unclassified = filtered.filter((item) => classify(item).length === 0);
  const theme = themes.find((entry) => entry.id === selectedTheme);
  const issue = issues.find((entry) => entry.id === selectedIssue);
  const evidence = filtered.filter((item) =>
    selectedIssue === "unmatched" ? !matchesAnyIssue(item) :
    selectedIssue ? issueMatches(item, selectedIssue) :
    selectedTheme === "unclassified" ? classify(item).length === 0 :
    !selectedTheme || classify(item).some((match) => match.themeId === selectedTheme),
  ).sort((a, b) => {
    if (order === "original") return 0;
    if (order === "priority") return (priorityWeight(b) ?? -1) - (priorityWeight(a) ?? -1);
    if (a.satisfaction === null) return b.satisfaction === null ? 0 : 1;
    if (b.satisfaction === null) return -1;
    return order === "lowest" ? a.satisfaction - b.satisfaction : b.satisfaction - a.satisfaction;
  });
  const featureStats = (Object.entries(features) as [Feature, string][]).map(([key, label]) => {
    const scores = filtered.flatMap((item) => item.ratings[key] === undefined ? [] : [item.ratings[key]]);
    return { key, label, mean: average(scores), low: scores.filter((score) => score <= 2).length, count: scores.length };
  }).sort((a, b) => (a.mean ?? Infinity) - (b.mean ?? Infinity));

  function updateFilter(key: keyof Filters, value: string) {
    setFilters((current) => ({ ...current, [key]: value }));
    setLimit(20);
  }

  function selectTheme(id: string) {
    setSelectedIssue("");
    setSelectedTheme(id);
    setLimit(20);
    if (order === "priority") setOrder("original");
  }

  function selectIssue(id: string) {
    setSelectedTheme("");
    setSelectedIssue(id);
    setOrder(id && id !== "unmatched" ? "priority" : "original");
    setLimit(20);
  }

  function reset() {
    setFilters(emptyFilters);
    setSelectedTheme("");
    setSelectedIssue("");
    setOrder("original");
    setTrendScope("");
    setTrendFeature("agent");
    setLimit(20);
  }

  return (
    <main className="shell">
      <header className="page-header">
        <div>
          <p className="eyebrow">VS CODE / AI INTEGRATIONS</p>
          <h1>Feedback workbench</h1>
          <p className="subtitle">Find recurring pain points. Inspect the evidence. Decide what to investigate.</p>
        </div>
        <div className="source-note">
          <strong>Sample survey</strong>
          <span>{feedback.length} responses / bundled CSV</span>
          <span>Read-only / rule-based analysis</span>
        </div>
      </header>

      <section className="filters panel" aria-label="Feedback filters">
        <div className="section-heading">
          <h2>Explore a cohort</h2>
          <button className="text-button" onClick={reset}>Reset all</button>
        </div>
        <div className="filter-grid">
          <label className="search-field">
            Search feedback
            <input type="search" placeholder="Search quotes, requests or response IDs" value={filters.query}
              onChange={(event) => updateFilter("query", event.target.value)} />
          </label>
          {segments.map(([key, label]) => (
            <label key={key}>{label}
              <select value={filters[key]} onChange={(event) => updateFilter(key, event.target.value)}>
                <option value="">All</option>
                {[...new Set(feedback.map((item) => item.segments[key]))].sort().map((value) =>
                  <option key={value} value={value}>{value || "Not provided"}</option>,
                )}
              </select>
            </label>
          ))}
          <label>Overall satisfaction
            <select value={filters.satisfaction} onChange={(event) => updateFilter("satisfaction", event.target.value)}>
              <option value="">All</option>
              <option>Satisfied</option>
              <option>Neutral</option>
              <option>Dissatisfied</option>
              <option>Not rated</option>
            </select>
          </label>
        </div>
      </section>

      <div className="cohort-line" role="status">
        <strong>{filtered.length} of {feedback.length} responses</strong>
        <span>All summaries below reflect these filters. Issue and theme selection only narrow the evidence list.</span>
      </div>
      <section className="panel priority-panel" aria-labelledby="priorities-title">
        <div className="section-heading">
          <div>
            <h2 id="priorities-title">Top issues to investigate</h2>
            <p className="section-description">The strongest signals among a limited set of specific, rule-matched concerns in this cohort—not a ranking of every possible issue. Scores are investigation signals, not measured impact or validated priorities.</p>
          </div>
          <span className="badge">Top {Math.min(3, priorities.length)} / {priorities.length} scored issues</span>
        </div>
        {priorities.length === 0 ? (
          <p className="empty">No scored issue matches in this cohort. Try different filters or review unmatched responses below.</p>
        ) : (
          <div className="priority-grid">
            {priorities.slice(0, 3).map((entry, index) => (
              <article className="priority-card" key={entry.id}>
                <div className="priority-heading">
                  <span className="priority-rank">0{index + 1}</span>
                  <div><h3>{entry.label}</h3><span>{points(entry.score)} weighted points</span></div>
                </div>
                <p className="priority-stats">
                  <strong>{entry.count}</strong> matching {entry.count === 1 ? "response" : "responses"}
                  {" · "}<strong>{entry.low}</strong> rated 1–2 overall ({entry.one} rated 1)
                  {" · "}<strong>{entry.preferred}</strong> {entry.preferred === 1 ? "is" : "are"} students or freelancers
                </p>
                <p className="priority-breakdown">
                  Students/freelancers: {points(entry.preferredScore)} points; other cohorts: {points(entry.otherScore)} points.
                  {entry.rated < entry.count && ` ${entry.count - entry.rated} without a valid overall rating excluded from score.`}
                </p>
                <blockquote className="priority-quote">“{entry.example.concern}”</blockquote>
                <p className="priority-example">Highest-weight example · {entry.example.segments.userType} · overall {entry.example.satisfaction}/5 · Response {entry.example.id.split(":").slice(1).join(":")}</p>
                <a className="priority-link" href="#evidence-title" onClick={() => selectIssue(entry.id)}>Inspect {entry.count} matching {entry.count === 1 ? "response" : "responses"} <span aria-hidden="true">→</span></a>
              </article>
            ))}
          </div>
        )}
        <div className="priority-notes">
          <p><strong>How it works:</strong> Each matching response contributes its overall-satisfaction weight (1: 4, 2: 2, 3: 1, 4: 0.5, 5: 0.25) multiplied by its cohort weight (students/freelancers: 3×; all others: 1×). Only the dislike field is matched. An overall rating is a proxy for intensity, not sentiment about the issue.</p>
          <p><strong>Coverage:</strong> {filtered.length - issueUnmatched.length} of {filtered.length} responses match at least one of {issues.length} specific rules. Rules overlap and do not cover every concern; small counts and keyword errors can distort rankings. <a href="#evidence-title" onClick={() => selectIssue("unmatched")}>Review {issueUnmatched.length} unmatched responses</a>.</p>
          <details>
            <summary>Inspect issue matching rules</summary>
            <ul>{issues.map((entry) => <li key={entry.id}><strong>{entry.label}:</strong> {entry.description} <code>{entry.pattern.source}</code></li>)}</ul>
            <p>Each response counts once per matching issue; issues may overlap. Unrated matches are shown in evidence but excluded from points. Ties use match count, then issue name.</p>
          </details>
        </div>
      </section>
      <section className="metrics" aria-label="Cohort summary">
        <div className="metric"><span>Responses in cohort</span><strong>{summary.count}</strong><small>Not representative of all VS Code users</small></div>
        <div className="metric"><span>Overall satisfaction</span><strong>{decimal(summary.satisfaction)}<em> / 5</em></strong><small>{summary.satisfactionCount} rated responses</small></div>
        <div className="metric"><span>Dissatisfied</span><strong>{percent(summary.dissatisfied, summary.satisfactionCount)}</strong><small>{summary.dissatisfied} of {summary.satisfactionCount} rated 1 or 2 / 5</small></div>
        <div className="metric"><span>Net Promoter Score</span><strong>{summary.nps === null ? "-" : Math.round(summary.nps)}</strong><small>{summary.npsCount} scores / range -100 to +100</small></div>
      </section>

      <Trends feedback={filtered} scope={trendScope} setScope={setTrendScope} feature={trendFeature} setFeature={setTrendFeature} />

      <div className="analysis-grid">
        <section className="panel themes-panel" aria-labelledby="themes-title">
          <div className="section-heading">
            <h2 id="themes-title">Where to investigate</h2>
            <span className="badge">Keyword themes</span>
          </div>
          <p className="section-description">Ranked by responses matching the dislike field; ties use dissatisfied counts, then total mentions. This is frequency, not impact or a roadmap score.</p>
          <div className="table-scroll">
            <table>
              <caption className="sr-only">Themes ranked by dislike-field mentions in the filtered cohort</caption>
              <thead><tr>
                <th scope="col">Theme / share of cohort</th>
                <th scope="col" title="Responses with a match in What_Dont_You_Like">Dislike<br />field</th>
                <th scope="col" title="Of the dislike-field matches, responses with overall satisfaction 1 or 2">Dissatisfied<br />subset</th>
                <th scope="col" title="Responses with a match in What_Would_You_Like_Added">Request<br />field</th>
              </tr></thead>
              <tbody>
                {ranked.map((entry) => (
                  <tr key={entry.id} className={selectedTheme === entry.id ? "selected-row" : ""}>
                    <td>
                      <button className="theme-button" aria-pressed={selectedTheme === entry.id}
                        onClick={() => selectTheme(selectedTheme === entry.id ? "" : entry.id)}>
                        {entry.label}
                      </button>
                      <div className="theme-share">
                        <span className="bar-track" aria-hidden="true"><span style={{ width: percent(entry.count, filtered.length) }} /></span>
                        <span>{entry.count} total ({percent(entry.count, filtered.length)})</span>
                      </div>
                    </td>
                    <td>{entry.concerns}</td><td>{entry.dissatisfied}</td><td>{entry.requests}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!ranked.length && <p className="empty">No theme matches in this cohort.</p>}
          <div className="panel-footer">
            <span>A response may match multiple themes or both fields. Counts are not additive.</span>
            <button className="text-button" aria-pressed={selectedTheme === "unclassified"} onClick={() => selectTheme("unclassified")}>
              Review unclassified ({unclassified.length})
            </button>
          </div>
        </section>

        <aside className="panel" aria-labelledby="ratings-title">
          <h2 id="ratings-title">Feature health</h2>
          <p className="section-description">Lowest average rating first. All cohort responses, independent of theme.</p>
          <div className="feature-list">
            {featureStats.map((feature) => (
              <div className="feature" key={feature.key}>
                <div><strong>{feature.label}</strong><span>{decimal(feature.mean)} / 5</span></div>
                <meter min={1} max={5} value={feature.mean ?? 1} aria-label={`${feature.label} average rating`}
                  aria-valuetext={feature.mean === null ? "No ratings" : `${decimal(feature.mean)} out of 5`} />
                <small>{feature.low} of {feature.count} rated 1 or 2</small>
              </div>
            ))}
          </div>
        </aside>
      </div>

      <section className="panel evidence-panel" aria-labelledby="evidence-title">
        <div className="section-heading evidence-heading">
          <div>
            <h2 id="evidence-title" tabIndex={-1}>Evidence: {issue?.label ?? (selectedIssue === "unmatched" ? "Unmatched issue rules" : theme?.label ?? (selectedTheme === "unclassified" ? "Unclassified" : "All responses"))}</h2>
            <p className="section-description" role="status">{evidence.length} matching responses. Original wording, not generated summaries.</p>
          </div>
          <div className="evidence-actions">
            {(selectedTheme || selectedIssue) && <button className="text-button" onClick={() => selectTheme("")}>Show all responses</button>}
            <label>Evidence order
              <select value={order} onChange={(event) => { setOrder(event.target.value); setLimit(20); }}>
                <option value="original">Original CSV order</option>
                <option value="priority">Highest weighted response first</option>
                <option value="lowest">Lowest satisfaction first</option>
                <option value="highest">Highest satisfaction first</option>
              </select>
            </label>
          </div>
        </div>
        {theme && <p className="rule-note"><strong>Matching rule:</strong> {theme.description} Case-insensitive matches in the dislike or request fields, not the general comment.</p>}
        {issue && <p className="rule-note"><strong>Issue rule:</strong> {issue.description} Case-insensitive matches in the dislike field only. Scores use overall satisfaction, not issue-specific sentiment.</p>}
        {!evidence.length && (
          <div className="empty"><h3>No matching feedback</h3><p>Change the filters or select another theme. No conclusions can be drawn from an empty cohort.</p><button onClick={reset}>Reset all filters</button></div>
        )}
        <div className="evidence-list">
          {evidence.slice(0, limit).map((item) => {
            const matches = classify(item);
            const selectedMatch = matches.find((match) => match.themeId === selectedTheme);
            const label = satisfactionLabel(item.satisfaction);
            return (
              <article className="response" key={item.id}>
                <div className="response-heading">
                  <strong>{item.source.label} / Response {item.id.split(":").slice(1).join(":")}</strong>
                  <span className={`sentiment ${label.toLowerCase().replace(" ", "-")}`}>{label}{item.satisfaction !== null && ` (${item.satisfaction}/5)`}</span>
                </div>
                <p className="response-meta">{item.segments.userType} / {item.segments.experience} / {item.segments.companySize} company / {item.segments.language}
                  {item.nps !== null && ` / NPS response ${item.nps}/10`}
                  {" / "}{item.occurredAt ? `Original date: ${item.occurredAt}` : "Original date not provided"}
                  {item.simulatedAt && ` / Simulated date: ${item.simulatedAt}`}
                  {item.sourceUrl && <> / <a href={item.sourceUrl} target="_blank" rel="noreferrer">Original source</a></>}
                </p>
                <div className="quotes">
                  <div className={selectedMatch?.inConcern || issue ? "matched-field" : ""}><h3>What don&apos;t you like? {issue ? <span className="match-label">Issue match</span> : selectedMatch?.inConcern && <span className="match-label">Theme match</span>}</h3><blockquote>{item.concern || "(No response)"}</blockquote></div>
                  <div className={selectedMatch?.inRequest ? "matched-field" : ""}><h3>What would you like added? {selectedMatch?.inRequest && <span className="match-label">Theme match</span>}</h3><blockquote>{item.request || "(No response)"}</blockquote></div>
                  <div><h3>General comment</h3><blockquote>{item.comment || "(No response)"}</blockquote></div>
                </div>
                <div className="tags" aria-label="Matched themes">
                  {matches.length ? matches.map((match) =>
                    <button key={match.themeId} aria-pressed={selectedTheme === match.themeId} onClick={() => selectTheme(match.themeId)}>
                      {themes.find((entry) => entry.id === match.themeId)?.label}
                    </button>,
                  ) : <span className="muted">No keyword theme matched; review manually.</span>}
                </div>
              </article>
            );
          })}
        </div>
        {limit < evidence.length && <div className="load-more"><span>Showing {Math.min(limit, evidence.length)} of {evidence.length}</span><button onClick={() => setLimit((current) => current + 20)}>Show 20 more</button></div>}
      </section>

      <section className="methodology panel">
        <h2>How to read this analysis</h2>
        <div className="method-grid">
          <div><h3>Signals, not conclusions</h3><p>Tags use fixed keyword rules and can miss context, negation, or sarcasm. The dislike field itself sometimes contains requests or praise. Inspect quotes before treating a match as a pain point. Unclassified responses remain available.</p></div>
          <div><h3>Satisfaction is not text sentiment</h3><p>Satisfied = 4-5, neutral = 3, dissatisfied = 1-2 on the overall survey rating. These are rating-based proxies, not sentiment assigned to a theme. NPS = % scoring 9-10 minus % scoring 0-6; 7-8 are passive.</p></div>
          <div><h3>Simulated dates, not real trends</h3><p>The sample has no response dates. Chart dates are assigned deterministically for demonstration and must not be used to claim real changes. Original dates remain separate for future sources, which should be compared separately.</p></div>
        </div>
        <details>
          <summary>Inspect all theme rules</summary>
          <ul>{themes.map((entry) => <li key={entry.id}><strong>{entry.label}:</strong> {entry.description} <code>{entry.pattern.source}</code></li>)}</ul>
          <p>No model service is called. Each response is counted at most once per theme, even if a keyword repeats. Unclassified means neither field matched any rule; it does not mean the response is positive.</p>
        </details>
      </section>
      <footer className="page-footer">Exploratory sample data / weighted investigation signals, not population estimates, causal claims, or roadmap decisions.</footer>
    </main>
  );
}
