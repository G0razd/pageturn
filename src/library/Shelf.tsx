import { ACCEPTED_EXTENSIONS } from "../book/open.ts";
import { useT } from "../i18n/I18nProvider.tsx";
import { formatPercent, t } from "../i18n/translate.ts";
import { Icon } from "../ui/Icon.tsx";
import { progressPercent } from "./shelf.ts";
import type { LibraryEntry } from "./store.ts";

const SKELETON_COUNT = 6;

export const describeBook = (entry: LibraryEntry) => {
  const label = entry.author
    ? t("shelf.openBy", { title: entry.title, author: entry.author })
    : t("shelf.open", { title: entry.title });
  const percent = progressPercent(entry);
  return percent > 0 ? t("shelf.openProgress", { label, percent: formatPercent(percent / 100) }) : label;
};

export function ProgressBar({ entry }: { entry: LibraryEntry }) {
  return (
    <span className="pt-book-bar" aria-hidden="true">
      <span style={{ transform: `scaleX(${progressPercent(entry) / 100})` }} />
    </span>
  );
}

export function Skeletons() {
  return (
    <ul className="pt-book-grid" aria-hidden="true">
      {Array.from({ length: SKELETON_COUNT }, (_, index) => (
        <li key={index} className="pt-book-skeleton">
          <span className="pt-cover-art loading" />
          <span className="pt-book-line" />
          <span className="pt-book-line short" />
        </li>
      ))}
    </ul>
  );
}

export function EmptyShelf({ onBrowse }: { onBrowse(): void }) {
  const t = useT();
  return (
    <div className="pt-shelf-empty">
      <Icon name="book" />
      <h3>{t("shelf.emptyTitle")}</h3>
      <p>{t("shelf.emptyText")}</p>
      <ul>
        <li>{t("shelf.emptyDrop")}</li>
        <li>{t("shelf.emptyPress")}</li>
        <li>{t("shelf.emptyPaste")}</li>
      </ul>
      <button className="pt-button" onClick={onBrowse}>
        <Icon name="upload" /> {t("home.openBook")}
      </button>
      <p className="pt-muted" title={ACCEPTED_EXTENSIONS.join(" ")}>
        {t("shelf.supported", { formats: t("home.formatGroups") })}
      </p>
    </div>
  );
}
