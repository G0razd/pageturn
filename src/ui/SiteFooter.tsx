import { featureOn } from "../features/flags.ts";
import { appShell } from "../shell.ts";
import { useLocale, useT } from "../i18n/I18nProvider.tsx";
import { aboutHref, convertHref, privacyHref, readerLinks, termsHref } from "./siteLinks.ts";

const REPOSITORY = "https://github.com/G0razd/pageturn";
const BLOG_LOCALES = new Set([
  "cs",
  "sk",
  "de",
  "fr",
  "es",
  "it",
  "pt",
  "pl",
  "nl",
  "uk",
  "ru",
  "tr",
  "ar",
  "hi",
  "ja",
  "ko",
  "zh",
  "id",
]);

export const blogHref = (locale: string) => (BLOG_LOCALES.has(locale) ? `/${locale}/blog/` : "/blog/");

const FEATURE_REQUEST = `${REPOSITORY}/issues/new?labels=enhancement&title=Feature%20request%3A%20`;

const SUPPORT_PAGE = featureOn(import.meta.env.VITE_SUPPORT_PAGE);
const SYNC = Boolean(import.meta.env.VITE_SYNC_URL);

export function SiteFooter() {
  const t = useT();
  const { locale } = useLocale();
  const links = [
    ...readerLinks(locale),
    { label: t("nav.convert"), href: convertHref(locale) },
    { label: t("nav.about"), href: aboutHref(locale) },
  ];
  const shell = appShell();
  return (
    <footer className="pt-site-footer">
      {!shell && (
        <ul className="pt-site-links">
          {links.map(({ label, href }) => (
            <li key={href}>
              <a href={href}>{label}</a>
            </li>
          ))}
        </ul>
      )}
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
        {shell?.privacyPage && (
          <>
            {" · "}
            <a href={shell.privacyPage} target="_blank" rel="noopener">
              {t("footer.privacy")}
            </a>
          </>
        )}
        {!shell && (
          <>
            {" · "}
            <a href={blogHref(locale)}>{t("footer.blog")}</a>
          </>
        )}
        {SUPPORT_PAGE && !shell && (
          <>
            {" · "}
            <a href="/support/">{t("footer.support")}</a>
          </>
        )}
        {SYNC && (
          <>
            {" · "}
            <a href={privacyHref(locale)}>{t("sync.privacy")}</a>
            {" · "}
            <a href={termsHref(locale)}>{t("sync.terms")}</a>
          </>
        )}
      </p>
    </footer>
  );
}
