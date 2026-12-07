import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { registerSW } from "virtual:pwa-register";
import { App } from "./App.tsx";
import { I18nProvider } from "./i18n/I18nProvider.tsx";
import { applyUpdateWhenSafe } from "./pwaUpdate.ts";
import "./styles.css";

const updateServiceWorker = registerSW({
  immediate: true,
  onNeedRefresh() {
    applyUpdateWhenSafe(
      () => void updateServiceWorker(true),
      () => ({ hash: window.location.hash, readerOpen: document.querySelector(".pt-reader") !== null }),
    );
  },
});

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <I18nProvider>
      <App />
    </I18nProvider>
  </StrictMode>,
);
