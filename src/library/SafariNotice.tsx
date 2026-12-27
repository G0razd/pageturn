import { useState } from "react";
import { useT } from "../i18n/I18nProvider.tsx";
import { useStored } from "../reader/useStored.ts";
import { Icon } from "../ui/Icon.tsx";
import { forgettingSafari, thisVisit } from "./safari.ts";

const CLOSED_KEY = "pageturn-safari-notice-closed";

const parseClosed = (value: unknown) => value === true;

const followStored = (_shown: boolean, stored: boolean) => stored;

export function SafariNotice() {
  const t = useT();
  const [safari] = useState(() => forgettingSafari(thisVisit()));
  const [closed, change] = useStored(CLOSED_KEY, parseClosed, followStored);
  if (!safari || closed) return null;
  return (
    <aside className="pt-safari-notice">
      <p>{t(safari === "phone" ? "shelf.safariPhone" : "shelf.safariMac")}</p>
      <button
        className="pt-icon-button"
        onClick={() => change(() => ({ stored: true, shown: true }))}
        aria-label={t("lookup.close")}
      >
        <Icon name="close" />
      </button>
    </aside>
  );
}
