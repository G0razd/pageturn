import { asArray, asRecord, asString } from "./text.ts";

export interface WikiSummary {
  title: string;
  extract: string;
  url: string;
  thumbnail?: string;
  language: string;
}

export function parseSummary(json: unknown, language: string): WikiSummary | null {
  const summary = asRecord(json);
  const extract = asString(summary?.extract);
  const title = asString(summary?.title);
  const url = asString(asRecord(asRecord(summary?.content_urls)?.desktop)?.page);
  if (!summary || !extract || !title || !url) return null;
  const thumbnail = asString(asRecord(summary.thumbnail)?.source);
  return thumbnail ? { title, extract, url, thumbnail, language } : { title, extract, url, language };
}

export function parseSearchTitle(json: unknown): string | null {
  const first = asRecord(asArray(asRecord(json)?.pages)[0]);
  return asString(first?.key) ?? null;
}
