// @vitest-environment jsdom
import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReflowBook } from "../src/book/types.ts";
import { I18nProvider } from "../src/i18n/I18nProvider.tsx";
import { Drawer } from "../src/reader/Drawer.tsx";
import type { TextRuleSet } from "../src/textRules/rules.ts";
import { TextRulesPanel } from "../src/textRules/TextRulesPanel.tsx";
import { useRuleDraft } from "../src/textRules/useRuleDraft.ts";
import { useTextRules } from "../src/textRules/useTextRules.ts";

const stored = vi.hoisted(() => ({ sets: new Map<string, unknown>() }));

vi.mock("../src/textRules/store.ts", () => ({
  listRuleSets: () => Promise.resolve([...stored.sets.values()]),
  saveRuleSet: (set: TextRuleSet) => Promise.resolve(void stored.sets.set(set.id, set)),
  deleteRuleSet: (id: string) => Promise.resolve(void stored.sets.delete(id)),
}));

const ruleSet = (part: Partial<TextRuleSet>): TextRuleSet => ({
  id: "s",
  name: "",
  language: "",
  scope: "all",
  enabled: true,
  rules: [{ find: "a", replace: "o", regex: false, caseSensitive: true }],
  ...part,
});

const czechBook = () =>
  ({
    kind: "reflow",
    title: "",
    author: "",
    language: "cs",
    toc: [],
    chapters: [{ title: "", html: "<p>bar ſ</p>", text: "bar ſ" }],
  }) as unknown as ReflowBook;

function OpenBook({ book, bookId }: { book: ReflowBook; bookId: string }) {
  const [open, setOpen] = useState(true);
  const rules = useTextRules(book, bookId);
  const draft = useRuleDraft(rules.sets, bookId, book.language);
  return (
    <>
      <button onClick={() => setOpen(true)}>Open drawer</button>
      <Drawer
        open={open}
        side="right"
        title=""
        closeLabel="Close drawer"
        hearsKey={() => true}
        onClose={() => setOpen(false)}
      >
        <TextRulesPanel
          base={rules.base!}
          draft={draft}
          unit={0}
          sets={rules.sets}
          unusedSets={rules.unusedSets}
          bookId={bookId}
          language={book.language}
          format="EPUB"
          encoding=""
          onSave={rules.save}
          onRemove={rules.remove}
        />
      </Drawer>
    </>
  );
}

let host: HTMLDivElement;
let root: Root;
let book: ReflowBook;

const settle = () => act(() => new Promise((resolve) => setTimeout(resolve)));

async function openBook(bookId = "b1") {
  book = czechBook();
  await act(async () =>
    root.render(
      <I18nProvider locale="en">
        <OpenBook key={bookId} book={book} bookId={bookId} />
      </I18nProvider>,
    ),
  );
  await settle();
}

const section = (title: string) =>
  [...host.querySelectorAll(".pt-rules-section")].find(
    (item) => item.querySelector("h3")?.textContent === title,
  );
const button = (label: string, within: ParentNode = host) =>
  [...within.querySelectorAll("button")].find(
    (item) => item.textContent === label || item.getAttribute("aria-label") === label,
  )!;
const press = async (label: string, within?: ParentNode) => {
  await act(async () => button(label, within).click());
  await settle();
};
const field = (label: string) =>
  [...host.querySelectorAll("label")]
    .find((item) => item.querySelector("span")?.textContent === label)!
    .querySelector("input")!;
const type = (label: string, value: string) =>
  act(() => {
    const input = field(label);
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
const question = () => host.querySelector('[role="alertdialog"]');
const importRules = async () => {
  const input = host.querySelector<HTMLInputElement>('input[type="file"]')!;
  const json = JSON.stringify({
    format: "pageturn-text-rules",
    version: 1,
    name: "Imported",
    rules: [{ find: "q", replace: "w" }],
  });
  Object.defineProperty(input, "files", { configurable: true, value: [{ text: async () => json }] });
  await act(async () => input.dispatchEvent(new Event("change", { bubbles: true })));
  await settle();
};

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  stored.sets.clear();
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

describe("a draft that is not applied", () => {
  it.each([
    ["the close button", () => button("Close drawer").click()],
    ["a tap beside the drawer", () => host.querySelector<HTMLElement>(".pt-scrim")!.click()],
    [
      "Escape",
      () => field("Find").dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })),
    ],
  ])("is still there after %s", async (_, close) => {
    await openBook();
    type("Find", "xyz");
    act(close);
    expect(host.querySelector(".pt-rules")).toBeNull();
    await press("Open drawer");
    expect(field("Find").value).toBe("xyz");
  });

  it("stays out of another book", async () => {
    await openBook("b1");
    type("Find", "xyz");
    await openBook("b2");
    expect(field("Find").value).toBe("");
  });

  it("survives the saved sets that load after the typing", async () => {
    stored.sets.set("mine", ruleSet({ id: "mine", name: "Mine", scope: "book", bookId: "b1" }));
    book = czechBook();
    act(() =>
      root.render(
        <I18nProvider locale="en">
          <OpenBook book={book} bookId="b1" />
        </I18nProvider>,
      ),
    );
    type("Find", "xyz");
    await settle();
    expect(section("Saved rules")?.textContent).toContain("Mine");
    expect(field("Find").value).toBe("xyz");
  });

  it("starts from the book's saved set once the sets have loaded", async () => {
    stored.sets.set("mine", ruleSet({ id: "mine", name: "Mine", scope: "book", bookId: "b1" }));
    await openBook();
    expect(field("Name").value).toBe("Mine");
  });
});

describe("replacing the draft", () => {
  const replacements: [string, string, () => Promise<void>][] = [
    ["Edit", "All", () => press("Edit", section("Saved rules"))],
    ["Use", "Old typography: long s and ligatures", () => press("Use")],
    ["an import", "Imported", importRules],
  ];
  beforeEach(() => stored.sets.set("all", ruleSet({ id: "all", name: "All" })));

  it.each(replacements)("%s asks first when the draft was changed", async (_, name, replace) => {
    await openBook();
    type("Find", "xyz");
    await replace();
    expect(question()).not.toBeNull();
    expect(field("Find").value).toBe("xyz");
    await press("Keep my changes");
    expect(question()).toBeNull();
    expect(field("Find").value).toBe("xyz");
    await replace();
    await press("Replace");
    expect(question()).toBeNull();
    expect(field("Name").value).toBe(name);
  });

  it.each(replacements)("%s does not ask when nothing was changed", async (_, name, replace) => {
    await openBook();
    type("Find", "xyz");
    type("Find", "");
    await replace();
    expect(question()).toBeNull();
    expect(field("Name").value).toBe(name);
  });

  it("does not ask after the changes were applied", async () => {
    await openBook();
    type("Find", "xyz");
    await press("Apply");
    await importRules();
    expect(question()).toBeNull();
    expect(field("Name").value).toBe("Imported");
  });
});

describe("an all-books set in a Czech book", () => {
  it.each(["cze", "ces", "cs-CZ", "Czech"])("runs when its language is written %s", async (language) => {
    stored.sets.set("all", ruleSet({ id: "all", name: "All", language }));
    await openBook();
    expect(book.chapters[0]!.text).toBe("bor ſ");
    expect(section("Saved rules")?.textContent).toContain("All");
    expect(section("Not used in this book")).toBeUndefined();
  });

  it("is listed as not used when it is for another language, and can be edited and deleted there", async () => {
    stored.sets.set("de", ruleSet({ id: "de", name: "German rules", language: "de" }));
    await openBook();
    expect(book.chapters[0]!.text).toBe("bar ſ");
    expect(section("Saved rules")).toBeUndefined();
    await press("Edit", section("Not used in this book"));
    expect(field("Name").value).toBe("German rules");
    type("Language", "Czech");
    await press("Apply");
    expect(book.chapters[0]!.text).toBe("bor ſ");
    expect(section("Not used in this book")).toBeUndefined();

    type("Language", "de");
    await press("Apply");
    expect(book.chapters[0]!.text).toBe("bar ſ");
    expect(host.querySelector('.pt-rules > [role="status"]')?.textContent).toBe(
      "Rules saved. They are for another language, so they do not run in this book.",
    );
    await press("Delete", section("Not used in this book"));
    expect(section("Not used in this book")).toBeUndefined();
    expect(stored.sets.size).toBe(0);
  });
});
