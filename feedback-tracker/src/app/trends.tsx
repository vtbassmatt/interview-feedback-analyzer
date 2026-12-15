"use client";

import { classify, themes } from "@/lib/analysis";
import { features, type Feedback, type Feature } from "@/lib/feedback";
import { issueMatches, issues } from "@/lib/priorities";
import { summarizeTrends } from "@/lib/trends";

interface ChartSeries {
  label: string;
  color: string;
  dash?: string;
  values: (number | null)[];
}

const dates = ["Mar 1, 2026", "Jul 1, 2026", "Sep 1, 2026"];
const xPositions = [60, 60 + 520 * 122 / 184, 580];

function isFeature(value: string): value is Feature {
  return Object.prototype.hasOwnProperty.call(features, value);
}

function LineChart({ label, min, max, ticks, series }: {
  label: string;
  min: number;
  max: number;
  ticks: number[];
  series: ChartSeries[];
}) {
  const y = (value: number) => 180 - (value - min) / (max - min) * 150;
  return (
    <div>
      <div className="chart-legend">
        {series.map((line) => <span key={line.label}><i style={{ borderColor: line.color, borderStyle: line.dash ? "dashed" : "solid" }} />{line.label}</span>)}
      </div>
      <div className="chart-scroll">
      <svg viewBox="0 0 640 220" role="img" aria-label={`${label}. Values and sample sizes are in the table below.`} className="trend-chart">
        {ticks.map((tick) => <g key={tick}>
          <line x1="60" x2="580" y1={y(tick)} y2={y(tick)} stroke="#dce3e9" />
          <text x="50" y={y(tick) + 4} textAnchor="end" className="chart-axis">{tick}{max === 100 ? "%" : ""}</text>
        </g>)}
        {xPositions.map((x, index) => <text key={dates[index]} x={x} y="205" textAnchor="middle" className="chart-axis">{dates[index]}</text>)}
        {series.map((line) => <g key={line.label}>
          {line.values.slice(1).map((value, index) => {
            const previous = line.values[index];
            return value === null || previous === null ? null : <line key={index}
              x1={xPositions[index]} y1={y(previous)} x2={xPositions[index + 1]} y2={y(value)}
              stroke={line.color} strokeWidth="2.5" strokeDasharray={line.dash} />;
          })}
          {line.values.map((value, index) => value === null ? null : <circle key={index}
            cx={xPositions[index]} cy={y(value)} r="4" fill={line.color} />)}
        </g>)}
      </svg>
      </div>
    </div>
  );
}

export default function Trends({ feedback, scope, setScope, feature, setFeature }: {
  feedback: Feedback[];
  scope: string;
  setScope: (value: string) => void;
  feature: Feature;
  setFeature: (value: Feature) => void;
}) {
  const selected = feedback.filter((item) =>
    scope.startsWith("issue:") ? issueMatches(item, scope.slice(6)) :
    scope.startsWith("theme:") ? classify(item).some((match) => match.themeId === scope.slice(6)) :
    true,
  );
  const data = summarizeTrends(selected, feature);
  const datedCount = data.reduce((sum, row) => sum + row.responses, 0);
  const format = (value: number | null, suffix = "") => value === null ? "—" : `${value.toFixed(1)}${suffix}`;
  const shares: ChartSeries[] = [
    { label: "Satisfied (4–5)", color: "#33755c", values: data.map((row) => row.satisfied) },
    { label: "Neutral (3)", color: "#7b6694", dash: "6 4", values: data.map((row) => row.neutral) },
    { label: "Dissatisfied (1–2)", color: "#b14e38", dash: "2 4", values: data.map((row) => row.dissatisfied) },
  ];
  const means: ChartSeries[] = [
    { label: "Overall satisfaction", color: "#245f91", values: data.map((row) => row.satisfactionMean) },
    { label: features[feature], color: "#a65c31", dash: "6 4", values: data.map((row) => row.featureMean) },
  ];
  return (
    <section className="panel trend-panel" aria-labelledby="trends-title">
      <div className="section-heading trend-heading">
        <div>
          <h2 id="trends-title">Sentiment over simulated time</h2>
          <p className="section-description"><strong>Illustration only:</strong> dates are assigned pseudo-randomly, not collected. Changes do not represent real trends or product impact.</p>
        </div>
        <span className="badge">Simulated dates</span>
      </div>
      <div className="trend-controls">
        <label>Chart feedback scope
          <select value={scope} onChange={(event) => setScope(event.target.value)}>
            <option value="">All feedback</option>
            <optgroup label="Specific issues (dislike field)">
              {issues.map((issue) => <option key={issue.id} value={`issue:${issue.id}`}>{issue.label}</option>)}
            </optgroup>
            <optgroup label="Themes (dislike or request)">
              {themes.map((theme) => <option key={theme.id} value={`theme:${theme.id}`}>{theme.label}</option>)}
            </optgroup>
          </select>
        </label>
        <label>Compare feature rating
          <select value={feature} onChange={(event) => {
            if (isFeature(event.target.value)) setFeature(event.target.value);
          }}>
            {(Object.entries(features) as [Feature, string][]).map(([key, name]) =>
              <option value={key} key={key}>{name}</option>,
            )}
          </select>
        </label>
      </div>
      <p className="trend-note">{datedCount} of {selected.length} responses in this chart scope have simulated dates. Charts follow the cohort filters and their own scope; selecting an issue or theme in the evidence list does not change them. Ratings are unweighted and are not text sentiment.</p>
      <div className="trend-grid">
        <div>
          <h3>Overall satisfaction distribution</h3>
          <p className="section-description">Percent of responses with an overall rating at each date. 1–2 dissatisfied, 3 neutral, 4–5 satisfied.</p>
          <LineChart label="Overall satisfaction distribution by simulated date" min={0} max={100} ticks={[0, 25, 50, 75, 100]} series={shares} />
        </div>
        <div>
          <h3>Average ratings</h3>
          <p className="section-description">Overall satisfaction and selected feature rating, each on a 1–5 scale.</p>
          <LineChart label={`Average overall satisfaction and ${features[feature]} rating by simulated date`} min={1} max={5} ticks={[1, 2, 3, 4, 5]} series={means} />
        </div>
      </div>
      <div className="table-scroll">
        <table className="trend-table">
          <caption>Chart values and sample sizes by simulated date</caption>
          <thead><tr><th scope="col">Simulated date</th><th scope="col">Responses</th><th scope="col">Overall rated</th><th scope="col">Satisfied</th><th scope="col">Neutral</th><th scope="col">Dissatisfied</th><th scope="col">Overall average</th><th scope="col">{features[feature]} average (n)</th></tr></thead>
          <tbody>{data.map((row, index) => <tr key={row.date}>
            <th scope="row">{dates[index]}</th><td>{row.responses}</td><td>{row.satisfactionCount}</td>
            <td>{format(row.satisfied, "%")}</td><td>{format(row.neutral, "%")}</td><td>{format(row.dissatisfied, "%")}</td>
            <td>{format(row.satisfactionMean)}</td><td>{format(row.featureMean)} ({row.featureCount})</td>
          </tr>)}</tbody>
        </table>
      </div>
      <p className="trend-note">A dash means no ratings for that date; gaps are not connected. Small groups can vary sharply. These are separate groups of respondents, not changes in individual sentiment.</p>
    </section>
  );
}
