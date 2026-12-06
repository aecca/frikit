import type { JsonError, JsonProblem } from "./json";

export type JsonProblemTexts = {
  where: (line: number, column: number) => string;
  problems: Record<JsonProblem, (error: JsonError) => string>;
};

export function describeJsonError(texts: JsonProblemTexts, error: JsonError) {
  return `${texts.where(error.line, error.column)} ${texts.problems[error.problem](error)}`;
}
