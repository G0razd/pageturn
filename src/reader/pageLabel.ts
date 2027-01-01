import type { Translate } from "../i18n/I18nProvider.tsx";

export function pageLabel(t: Translate, page: number, pages: number): string {
  const total = pages - 2;
  if (page === 0) return t("reader.coverOf", { total });
  return t("reader.pageOf", { page: Math.min(page, total), total });
}
