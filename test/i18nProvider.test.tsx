// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { I18nProvider, useDocumentLocale, useLocale, useT } from "../src/i18n/I18nProvider.tsx";

const files = vi.hoisted(() => ({ broken: new Set<string>(), arrived: new Set<string>(["en"]) }));

vi.mock("../src/i18n/messages/index.ts", async () => {
  const { MESSAGES } = await import("../src/i18n/messages/all.ts");
  return {
    hasMessages: (locale: string) => files.arrived.has(locale),
    loadMessages: async (locale: string) => {
      if (files.broken.has(locale)) throw new Error("gone");
      files.arrived.add(locale);
    },
    messagesOf: (locale: keyof typeof MESSAGES) => MESSAGES[files.arrived.has(locale) ? locale : "en"],
  };
});

let root: Root;

function Page() {
  const t = useT();
  const { setLocale } = useLocale();
  useDocumentLocale();
  return <button onClick={() => setLocale("ar")}>{t("nav.library")}</button>;
}

const button = () => document.querySelector("button")!;
const show = () =>
  act(async () =>
    root.render(
      <I18nProvider>
        <Page />
      </I18nProvider>,
    ),
  );

beforeEach(() => {
  files.broken.clear();
  files.arrived = new Set(["en"]);
  localStorage.clear();
  document.body.innerHTML = '<div id="ui"></div>';
  root = createRoot(document.querySelector("#ui")!);
});

afterEach(() => act(async () => root.unmount()));

it("changes to the visitor's language when its file arrives after the first paint", async () => {
  localStorage.setItem("pageturn-locale", "cs");
  await show();
  expect(button().textContent).toBe("Knihovna");
  expect(document.documentElement.lang).toBe("cs");
});

it("marks the page as English while the visitor's language cannot be loaded", async () => {
  localStorage.setItem("pageturn-locale", "ar");
  files.broken.add("ar");
  await show();
  expect(button().textContent).toBe("Library");
  expect(document.documentElement.lang).toBe("en");
  expect(document.documentElement.dir).toBe("ltr");
});

it("remembers a chosen language only once it is loaded", async () => {
  localStorage.setItem("pageturn-locale", "en");
  files.broken.add("ar");
  await show();
  await act(async () => button().click());
  expect(localStorage.getItem("pageturn-locale")).toBe("en");
  files.broken.clear();
  await act(async () => button().click());
  expect(localStorage.getItem("pageturn-locale")).toBe("ar");
  expect(document.documentElement.dir).toBe("rtl");
});
