import { useT } from "../i18n/I18nProvider.tsx";

export function Splash() {
  const t = useT();
  return (
    <div className="pt-splash" role="status" aria-label={t("splash.loading")}>
      <svg className="pt-splash-logo" viewBox="0 0 64 64" aria-hidden="true">
        <rect width="64" height="64" rx="14" fill="#1d1915" />
        <path d="M10 18c7-3 14-3 22 2v30c-8-5-15-5-22-2z" fill="#f5efe3" />
        <path d="M54 18c-7-3-14-3-22 2v30c8-5 15-5 22-2z" fill="#e8dcc4" />
        <path className="pt-splash-page" d="M32 20c6-6 14-8 20-6-5 4-11 13-20 36z" fill="#c8642d" />
        <path d="M15 25h11M15 30h11M15 35h9" stroke="#b9ab92" strokeWidth="2" strokeLinecap="round" />
      </svg>
      <span className="pt-splash-name">Pageturn</span>
    </div>
  );
}
