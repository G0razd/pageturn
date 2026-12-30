// @vitest-environment jsdom
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it } from "vitest";
import { configureShell, type Shell } from "../src/shell.ts";
import { SiteFooter } from "../src/ui/SiteFooter.tsx";

afterEach(() => configureShell(null));

it("links the site's pages on the web and none of them in the app", () => {
  const web = renderToStaticMarkup(<SiteFooter />);
  expect(web).toContain('href="/convert/"');
  expect(web).toContain('href="/blog/"');
  configureShell({ privacyPage: "https://books.example/privacy" } as Shell);
  const app = renderToStaticMarkup(<SiteFooter />);
  expect(app).not.toContain('href="/');
  expect(app).toContain('href="https://books.example/privacy"');
});
