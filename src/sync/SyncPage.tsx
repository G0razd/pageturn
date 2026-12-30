import { useT } from "../i18n/I18nProvider.tsx";
import { LanguageSwitcher } from "../i18n/LanguageSwitcher.tsx";
import { LIBRARY_HASH } from "../library/shelf.ts";
import { Icon } from "../ui/Icon.tsx";
import { SiteFooter } from "../ui/SiteFooter.tsx";
import { AccountPanel } from "./AccountPanel.tsx";
import type { SyncClient } from "./client.ts";
import { CodeForm } from "./CodeForm.tsx";
import { SignInForm } from "./SignInForm.tsx";
import { useSyncView } from "./useSyncView.ts";
import "./sync.css";

export function SyncPage({ client }: { client: SyncClient }) {
  const t = useT();
  const view = useSyncView(client);
  return (
    <div className="pt-library">
      <header className="pt-brandbar">
        <a className="pt-brand" href="#/">
          <img src="/icon.svg" alt="" width={28} height={28} />
          Pageturn
        </a>
        <nav>
          <a className="pt-link-button" href={LIBRARY_HASH}>
            <Icon name="back" /> <span className="pt-nav-label">{t("nav.library")}</span>
          </a>
          <LanguageSwitcher />
        </nav>
      </header>
      <main className="pt-sync">
        <h1>{t(view.stage === "on" ? "sync.onTitle" : "sync.title")}</h1>
        {view.stage === "out" && (
          <>
            <p>{t("sync.lead")}</p>
            {view.sentTo ? (
              <CodeForm client={client} sentTo={view.sentTo} />
            ) : (
              <>
                <p className="pt-muted">{t("sync.stored")}</p>
                <SignInForm client={client} ended={view.ended} />
              </>
            )}
          </>
        )}
        {view.stage === "on" && <AccountPanel client={client} email={view.email} syncing={view.busy} />}
      </main>
      <SiteFooter />
    </div>
  );
}
