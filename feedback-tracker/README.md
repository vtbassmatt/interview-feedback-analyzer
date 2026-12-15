# Feedback workbench

A read-only, CSV-backed workbench for exploring VS Code AI feedback. Built for a
PM to identify recurring concerns and inspect original evidence, not to
automatically generate a roadmap.

## Run in the Codespace

From this directory:

```bash
npm install
npm run dev
```

Open the forwarded port 3000. No credentials, external model service, database,
or login are needed. The input is the repository's
[`vscode_ai_feedback.csv`](../vscode_ai_feedback.csv); run commands from this
directory so the server can resolve it.

```bash
npm test
npm run lint
npx tsc --noEmit
npm run build
```

## Explore

- Search feedback and combine user type, experience, company size, language,
  and overall satisfaction filters.
- Review the top three weighted issue signals and drill into their original
  evidence. The shortlist follows the cohort filters; an issue selection only
  narrows the evidence list. Review responses not matched by any issue rule.
- Inspect cohort satisfaction, NPS, and feature ratings.
- Explore illustrative line charts for overall satisfaction distribution and a
  selected feature rating over three **simulated** dates. Choose an issue or
  theme as chart scope and inspect the underlying sample sizes and values.
- Select a theme to see its original dislike, request, and general-comment fields.
  Theme selection narrows evidence only; summaries still describe the cohort.
- Sort evidence by satisfaction to inspect both dissatisfied and satisfied
  respondents. Load additional responses in batches of 20.
- Inspect the matching rules and review unclassified responses.

## Interpretation

Themes are fixed, overlapping keyword matches in dislike/request fields.
Each response counts once per theme, even if a keyword repeats. Dislike and
request counts can overlap and are not additive. Ranking uses dislike-field
count descending, then its dissatisfied subset, then total matching respondents,
then label. This is separate from the issue shortlist.

The shortlist uses a narrower set of hand-authored patterns against the dislike
field only. For each matching response, multiply its overall satisfaction weight
(1: 4, 2: 2, 3: 1, 4: 0.5, 5: 0.25) by its cohort weight (student/freelancer:
3; everyone else, including unknown types: 1). Sum those contributions and
order by score descending, then matching response count, then label. Every
response contributes at most once to each issue but can match multiple issues.
The highest-weight response is shown as an example (ties use input order). A
missing or invalid overall rating cannot contribute points; such matches remain
visible in evidence, and an issue with no scored matches is not ranked.

These are relative investigation signals, **not** validated priorities or
population impact. Overall satisfaction is not issue-specific sentiment, and
high ratings still contribute a smaller positive weight rather than cancelling
negative feedback. The selected cohort weights are hypothetical business
preferences; the student and freelancer sample sizes are small. Candidate rules
are incomplete and can be wrong or overlap. Coverage and unmatched feedback are
visible so other problems are not silently dismissed.

The dislike field sometimes contains praise or feature ideas; a match is not
proof of a negative experience. Rules do not interpret negation, sarcasm, or
causality and are not intended to provide exhaustive classification. The UI
exposes original quotes and rule expressions for review.

Satisfaction labels come from the overall 1-5 survey rating: 1-2 dissatisfied,
3 neutral, 4-5 satisfied. They are **not** per-theme text sentiment. NPS uses
the 0-10 survey score: percentage of promoters (9-10) minus detractors (0-6).
Missing measurements are excluded from measurement denominators; empty results
display no score. The sample is not representative of the VS Code population.

## Adding sources and time later

- [`src/lib/feedback.ts`](src/lib/feedback.ts) defines the normalized input:
  stable namespaced ID, source provenance, original text, optional source URL,
  nullable scores, partial feature ratings, segments, and nullable `occurredAt`.
- [`src/lib/survey.ts`](src/lib/survey.ts) is the CSV adapter. It validates
  required headers, score ranges, and unique response IDs and fails explicitly
  on invalid input. CSV quoting and multiline fields use `csv-parse`.
- [`src/lib/analysis.ts`](src/lib/analysis.ts) contains pure filtering,
  classification, ranking, and aggregation functions, independent of file I/O.
- [`src/lib/priorities.ts`](src/lib/priorities.ts) defines the narrower issue
  rules and the transparent weighted investigation scoring.
- [`src/lib/trends.ts`](src/lib/trends.ts) defines deterministic simulated dates
  and chart aggregations.
- The server page reads the bundled input and sends normalized records to the
  interactive workbench.

Future GitHub/Hacker News adapters can map into the same record structure.
Do not fabricate survey ratings for discussions. Add source selection and
source-specific evidence labels before enabling those adapters; counts from
different sampling methods must not be presented as comparable population reach.

The CSV has **no actual response dates**. For this exercise the survey adapter
maps each stable response ID using a deterministic FNV-1a hash to March 1,
July 1, or September 1, 2026. Dates are held in `simulatedAt`, never written to
the CSV, and are not evidence of when feedback occurred. `occurredAt` remains
reserved for an original response/post time, not an import timestamp. The
charts deliberately use only simulated dates; undated records are excluded and
the chart scope displays the number excluded.

The line charts use rating-based categories, not text sentiment. Their values are
unweighted even though the issue shortlist applies cohort weights. Per-date
denominators are shown; a missing rating is excluded, and a date with no ratings
is a gap, not zero. Date positions reflect the actual intervals. Differences
between the three groups are an artifact of the assignment and are **not real
trends**. Future time analysis requires actual dates, comparable collection
windows, and attention to sample size and changing source/cohort mix.
