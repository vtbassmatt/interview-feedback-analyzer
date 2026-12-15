import { readFile } from "node:fs/promises";
import path from "node:path";
import { parseSurvey } from "@/lib/survey";
import Workbench from "./workbench";

export default async function Home() {
  const csv = await readFile(path.resolve(process.cwd(), "../vscode_ai_feedback.csv"), "utf8");
  return <Workbench feedback={parseSurvey(csv)} />;
}
