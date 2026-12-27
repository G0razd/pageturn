import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { registerSW } from "virtual:pwa-register";
import { App } from "./App.tsx";
import { configureAssets } from "./book/assets.ts";
import { I18nProvider } from "./i18n/I18nProvider.tsx";
import { applyUpdateOnReturn } from "./pwaUpdate.ts";
import "./reader/reader.css";
import "./styles.css";

configureAssets({
  djvuScript: "/vendor/djvu/djvu.js",
  pdfCharacterMaps: import.meta.env.CHARACTER_MAPS,
});

const updateServiceWorker = registerSW({
  immediate: true,
  onNeedRefresh() {
    applyUpdateOnReturn(() => void updateServiceWorker(true));
  },
});

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <I18nProvider>
      <App />
    </I18nProvider>
  </StrictMode>,
);
