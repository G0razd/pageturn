import { useT } from "../i18n/I18nProvider.tsx";

const REPOSITORY = "https://github.com/G0razd/pageturn";
const FEATURE_REQUEST = `${REPOSITORY}/issues/new?labels=enhancement&title=Feature%20request%3A%20`;

export function SiteFooter() {
  const t = useT();
  return (
    <footer className="pt-site-footer">
      <a className="pt-site-request" href={FEATURE_REQUEST} target="_blank" rel="noopener">
        {t("footer.request")}
      </a>
      <p>
        {t("footer.madeWithStart")}
        <span className="pt-site-heart" role="img" aria-label={t("footer.love")}>
          ♥
        </span>
        {t("footer.madeWithEnd")}
        <a href="https://github.com/G0razd" target="_blank" rel="noopener">
          G0razd
        </a>
        {" · "}
        <a href={REPOSITORY} target="_blank" rel="noopener">
          {t("footer.source")}
        </a>
      </p>
    </footer>
  );
}
