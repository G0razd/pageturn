import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import publisher from "../../publisher.json";
import { App } from "../App.tsx";
import { configureAssets } from "../book/assets.ts";
import { PACK_EXTENSION } from "../handover/pack.ts";
import { I18nProvider, initialLocale } from "../i18n/I18nProvider.tsx";
import { loadMessages } from "../i18n/messages/index.ts";
import { allowedUrl } from "../remote/allowedUrl.ts";
import { configureShell } from "../shell.ts";
import { BringBooks } from "./BringBooks.tsx";
import { openOutside, readAsDataUrl, saveFile } from "./bridge.ts";
import { inlineBlobs } from "./inlineBlobs.ts";
import { onBook, openPickedBook, watchIncoming } from "./incoming.ts";
import "../reader/reader.css";
import "../styles.css";

declare global {
  interface Window {
    PageturnPrinter?: { print(html: string, title: string): void };
  }
}

const ANDROID = /Android/.test(navigator.userAgent);

configureAssets({
  djvuScript: "/vendor/djvu/djvu.js",
  pdfCharacterMaps: import.meta.env.CHARACTER_MAPS,
});

configureShell({
  webApp: publisher.webApp,
  privacyPage: publisher.privacyPage,
  Bring: BringBooks,
  bookFiles: [PACK_EXTENSION],
  openPicked: openPickedBook,
  onBook,
  download(url) {
    if (!allowedUrl(url)) throw new Error("This link is not allowed");
    return `https://download.localhost/?url=${encodeURIComponent(url)}`;
  },
  saveFile: ANDROID ? saveFile : undefined,
  printHtml: ANDROID
    ? async (html, title) => window.PageturnPrinter?.print(await inlineBlobs(html, readAsDataUrl), title)
    : undefined,
});

const isOutside = (address: string) => {
  const url = new URL(address, window.location.href);
  return /^(?:https?|mailto):$/.test(url.protocol) && url.origin !== window.location.origin;
};

document.addEventListener("click", (event) => {
  const link = (event.target as Element).closest?.<HTMLAnchorElement>("a[href]");
  if (!link || event.defaultPrevented || !isOutside(link.href)) return;
  event.preventDefault();
  void openOutside(link.href);
});

window.open = (address) => {
  if (address && isOutside(String(address))) void openOutside(String(address));
  return null;
};

watchIncoming();

const render = () =>
  createRoot(document.getElementById("root")!).render(
    <StrictMode>
      <I18nProvider>
        <App />
      </I18nProvider>
    </StrictMode>,
  );

void loadMessages(initialLocale()).then(render, render);
