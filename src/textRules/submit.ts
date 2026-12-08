import { ruleSetToJson } from "./ruleSetJson.ts";
import type { TextRuleSet } from "./rules.ts";

export const ISSUE_URL_LIMIT = 8000;
export const ISSUE_FORM = "https://github.com/G0razd/pageturn/issues/new";
export const ISSUE_TEMPLATE = "text-fix-rule.yml";
export const ISSUE_LABEL = "text-fix";

export interface Submission {
  set: Pick<TextRuleSet, "name" | "language" | "rules">;
  language: string;
  format: string;
  encoding: string;
  snippet?: string;
}

export interface IssueLink {
  url: string;
  complete: boolean;
}

function formUrl(fields: Record<string, string>): string {
  const params = new URLSearchParams({ template: ISSUE_TEMPLATE, labels: ISSUE_LABEL, ...fields });
  return `${ISSUE_FORM}?${params.toString()}`;
}

export function issueTitle(set: Submission["set"]): string {
  return `Text fix: ${set.name || set.language || "rule set"}`;
}

export function issueLink(submission: Submission): IssueLink {
  const base = {
    title: issueTitle(submission.set),
    language: submission.language,
    format: submission.format,
    encoding: submission.encoding,
  };
  const full = formUrl({
    ...base,
    rules: ruleSetToJson(submission.set),
    ...(submission.snippet ? { snippet: submission.snippet } : {}),
  });
  if (full.length <= ISSUE_URL_LIMIT) return { url: full, complete: true };
  return { url: formUrl(base), complete: false };
}
