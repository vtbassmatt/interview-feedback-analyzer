import { parse } from "csv-parse/sync";
import { features, type Feedback, type Feature } from "./feedback";
import { simulatedDateForId } from "./trends";

const ratingColumns: Record<Feature, string> = {
  agent: "Agent_Mode_Rating",
  completion: "Code_Completion_Rating",
  chat: "Chat_Edit_Rating",
  nextEdit: "Next_Edit_Suggestions_Rating",
  models: "Model_Choice_Rating",
  enterprise: "Enterprise_Features_Rating",
  performance: "Performance_Rating",
  ease: "Ease_of_Use_Rating",
};

const requiredColumns = [
  "ResponseID", "NPS_Score", "Overall_Satisfaction",
  ...Object.values(ratingColumns),
  "What_Dont_You_Like", "What_Would_You_Like_Added", "General_Comments",
  "User_Type", "Experience_Level", "Company_Size", "Primary_Language",
];

export function parseSurvey(csv: string): Feedback[] {
  const rows: unknown = parse(csv, {
    bom: true,
    skip_empty_lines: true,
    columns: (header: string[]) => {
      const missing = requiredColumns.filter((column) => !header.includes(column));
      if (missing.length) throw new Error(`Survey is missing columns: ${missing.join(", ")}`);
      if (new Set(header).size !== header.length) throw new Error("Survey contains duplicate columns");
      return header;
    },
  });
  if (!Array.isArray(rows) || rows.length === 0) throw new Error("Survey contains no responses");
  const seen = new Set<string>();
  return rows.map((row: unknown, index: number) => {
    if (typeof row !== "object" || row === null) throw new Error(`Invalid survey row ${index + 2}`);
    const text = (column: string): string => {
      const value: unknown = Reflect.get(row, column);
      if (typeof value !== "string") throw new Error(`Missing ${column} on row ${index + 2}`);
      return value.trim();
    };
    const score = (column: string, min: number, max: number): number => {
      const value = text(column);
      const number = Number(value);
      if (!/^\d+$/.test(value) || !Number.isSafeInteger(number) || number < min || number > max) {
        throw new Error(`Invalid ${column} on row ${index + 2}: expected ${min}-${max}`);
      }
      return number;
    };
    const responseId = String(score("ResponseID", 1, Number.MAX_SAFE_INTEGER));
    if (seen.has(responseId)) throw new Error(`Duplicate survey ResponseID: ${responseId}`);
    seen.add(responseId);
    const ratings: Feedback["ratings"] = {};
    for (const key of Object.keys(features) as Feature[]) {
      ratings[key] = score(ratingColumns[key], 1, 5);
    }
    return {
      id: `survey:${responseId}`,
      source: { id: "bundled-survey", label: "Sample survey", kind: "survey" },
      occurredAt: null,
      simulatedAt: simulatedDateForId(`survey:${responseId}`),
      concern: text("What_Dont_You_Like"),
      request: text("What_Would_You_Like_Added"),
      comment: text("General_Comments"),
      satisfaction: score("Overall_Satisfaction", 1, 5),
      nps: score("NPS_Score", 0, 10),
      ratings,
      segments: {
        userType: text("User_Type"),
        experience: text("Experience_Level"),
        companySize: text("Company_Size"),
        language: text("Primary_Language"),
      },
    };
  });
}
