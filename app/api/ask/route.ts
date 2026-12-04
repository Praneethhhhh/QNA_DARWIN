import { AppError, errorResponse, json, readJson } from "../../../lib/http.ts";
import { answerQuestion } from "../../../lib/qa.ts";
import { acquireQaQuota } from "../../../lib/qa-quota.ts";
import { isSource, MAX_QUESTION, record } from "../../../lib/source.ts";

export const runtime = "nodejs";
export const maxDuration = 20;

export async function POST(request: Request) {
  try {
    const input = await readJson(request, 1_000_000);
    if (!record(input) || !isSource(input.source) || typeof input.question !== "string") {
      throw new AppError(400, "INVALID_INPUT", "Load a source and enter a question.");
    }
    const question = input.question.trim();
    if (!question || question.length > MAX_QUESTION) {
      throw new AppError(400, "INVALID_INPUT", "Enter a question of 1 to 500 characters.");
    }
    return json(await answerQuestion(input.source, question, fetch, () => acquireQaQuota(request)));
  } catch (error) {
    return errorResponse(error);
  }
}
