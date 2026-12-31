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

const stored = vi.hoisted(() => ({
  sets: new Map<string, unknown>(),
  full: false,
  locked: false,
  loading: Promise.resolve(),
  deleting: Promise.resolve(),
}));

vi.mock("../src/textRules/store.ts", () => ({
  listRuleSets: async () => {
    const sets = [...stored.sets.values()];
    await stored.loading;
    return sets;
  },
  saveRuleSet: async (set: TextRuleSet) => {
    if (stored.full) throw new Error("QuotaExceededError");
    stored.sets.set(set.id, set);
  },
  deleteRuleSet: async (id: string) => {
    await stored.deleting;
    if (stored.locked) throw new Error("InvalidStateError");
    stored.sets.delete(id);
  },
}));

const RULE = { find: "a", replace: "o", regex: false, caseSensitive: true };
const NOT_KEPT =
  "Your browser could not save your rules. They stay as they are now only until you close the book. Free up space on this device, then try again.";
const NOT_DELETED =
  "Your browser could not delete these rules, so they are still saved. Reload the page, then delete them again.";

const ruleSet = (part: Partial<TextRuleSet>): TextRuleSet => ({
  id: "s",
  name: "",
  language: "",
  scope: "all",
  enabled: true,
  rules: [RULE],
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
          deleted={rules.deleted}
          onRestore={rules.restore}
          onHoldDeleted={rules.holdDeleted}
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
const chooseScope = (value: "book" | "all") =>
  act(() => {
    const select = host.querySelector("select")!;
    select.value = value;
    select.dispatchEvent(new Event("change", { bubbles: true }));
  });
const toggle = async (name: string) => {
  const row = [...host.querySelectorAll(".pt-rule-sets li")].find((item) =>
    item.textContent?.includes(name),
  )!;
  await act(async () => row.querySelector<HTMLInputElement>('input[type="checkbox"]')!.click());
  await settle();
};
const text = () => book.chapters[0]!.text;
const message = () => host.querySelector('.pt-rules > [role="status"]')?.textContent;
const notice = () => host.querySelector(".pt-undo-item");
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
  stored.full = false;
  stored.locked = false;
  stored.loading = Promise.resolve();
  stored.deleting = Promise.resolve();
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

describe("changing what a set is used for", () => {
  const madeInFirstBook = { id: "s", name: "Letters", bookId: "b1" };

  it("gives a set of all books to the open book, not to the one it was made in", async () => {
    stored.sets.set("s", ruleSet({ ...madeInFirstBook, scope: "all" }));
    await openBook("b2");
    await press("Edit", section("Saved rules"));
    chooseScope("book");
    await press("Apply");
    await openBook("b3");
    expect(text()).toBe("bar ſ");
    await openBook("b2");
    expect(text()).toBe("bor ſ");
    expect(section("Saved rules")?.textContent).toContain("Letters");
    await openBook("b1");
    expect(text()).toBe("bar ſ");
    expect(section("Saved rules")).toBeUndefined();
  });

  it("runs a book's set in every book once it is for all books", async () => {
    stored.sets.set("s", ruleSet({ ...madeInFirstBook, scope: "book" }));
    await openBook("b1");
    chooseScope("all");
    await press("Apply");
    await openBook("b2");
    expect(text()).toBe("bor ſ");
    expect(section("Saved rules")?.textContent).toContain("Letters");
  });
});

describe("deleting a saved set", () => {
  beforeEach(() => {
    stored.sets.set("o", ruleSet({ id: "o", name: "First" }));
    stored.sets.set("u", ruleSet({ id: "u", name: "Second", rules: [{ ...RULE, find: "o", replace: "u" }] }));
  });

  it("can be undone, and the set comes back in its place", async () => {
    await openBook();
    expect(text()).toBe("bur ſ");
    await press("Delete", section("Saved rules"));
    expect(text()).toBe("bar ſ");
    expect([...stored.sets.keys()]).toEqual(["u"]);
    expect(notice()?.textContent).toContain("Deleted “First”");
    await press("Undo", notice()!);
    expect(notice()).toBeNull();
    expect(text()).toBe("bur ſ");
    expect([...stored.sets.keys()].sort()).toEqual(["o", "u"]);
  });

  it("can still be undone after the drawer was closed and opened again", async () => {
    await openBook();
    await press("Delete", section("Saved rules"));
    await press("Close drawer");
    await press("Open drawer");
    await press("Undo", notice()!);
    expect(stored.sets.has("o")).toBe(true);
  });

  it("stops offering after eight seconds, also when the drawer closed on a focused Undo", async () => {
    await openBook();
    vi.useFakeTimers();
    try {
      await act(async () => button("Delete", section("Saved rules")).click());
      act(() => button("Undo", notice()!).focus());
      await act(() => vi.advanceTimersByTimeAsync(20000));
      expect(notice()).not.toBeNull();
      act(() => button("Close drawer").click());
      await act(() => vi.advanceTimersByTimeAsync(7900));
      act(() => button("Open drawer").click());
      expect(notice()).not.toBeNull();
      await act(() => vi.advanceTimersByTimeAsync(8100));
      expect(notice()).toBeNull();
      expect(stored.sets.has("o")).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it("says that a set saved a moment ago is still saved when it cannot be deleted", async () => {
    stored.sets.clear();
    await openBook();
    type("Find", "bar");
    await press("Apply");
    stored.locked = true;
    await press("Delete", section("Saved rules"));
    expect(message()).toBe(NOT_DELETED);
  });

  it("leaves changes that are not applied in the editor", async () => {
    await openBook();
    await press("Edit", section("Saved rules"));
    type("Find", "xyz");
    await press("Delete", section("Saved rules"));
    expect(field("Find").value).toBe("xyz");
  });

  it("does not offer to bring back a set that was applied again", async () => {
    await openBook();
    await press("Edit", section("Saved rules"));
    type("Find", "b");
    await press("Delete", section("Saved rules"));
    await press("Apply");
    expect(notice()).toBeNull();
    expect(stored.sets.get("o")).toMatchObject({ rules: [{ find: "b" }] });
  });

  it("says that the set is still saved when the browser cannot delete it", async () => {
    stored.locked = true;
    await openBook();
    await press("Delete", section("Saved rules"));
    expect(message()).toBe(NOT_DELETED);
    expect(notice()).toBeNull();
    expect(section("Saved rules")?.textContent).toContain("First");
    expect(text()).toBe("bur ſ");
  });
});

it("keeps a newer version of a set when the refusal of its deletion comes late", async () => {
  stored.sets.set("o", ruleSet({ id: "o", name: "First" }));
  stored.locked = true;
  let refuse!: () => void;
  stored.deleting = new Promise((resolve) => (refuse = resolve));
  await openBook();
  await press("Edit", section("Saved rules"));
  type("Find", "b");
  await press("Delete", section("Saved rules"));
  await press("Apply");
  expect(text()).toBe("oar ſ");
  await act(async () => refuse());
  await settle();
  expect(text()).toBe("oar ſ");
});

describe("rules applied before the saved sets have loaded", () => {
  it("stay on the book beside the saved ones", async () => {
    stored.sets.set("o", ruleSet({ id: "o", name: "First", rules: [{ ...RULE, find: "b", replace: "c" }] }));
    let finishLoading!: () => void;
    stored.loading = new Promise((resolve) => (finishLoading = resolve));
    await openBook();
    type("Name", "Quick");
    type("Find", "r");
    type("Replace with", "t");
    await press("Apply");
    expect(text()).toBe("bat ſ");
    await act(async () => finishLoading());
    await settle();
    expect(text()).toBe("cat ſ");
    const names = () =>
      [...host.querySelectorAll(".pt-rule-set-name span:first-of-type")].map((item) => item.textContent);
    expect(names()).toEqual(["First", "Quick"]);
    await press("Delete", section("Saved rules"));
    expect(names()).toEqual(["Quick"]);
    await press("Undo", notice()!);
    expect(names()).toEqual(["First", "Quick"]);
  });
});

describe("when the browser cannot store a set", () => {
  it("applies the rules to the open book and says how long they hold", async () => {
    stored.full = true;
    await openBook();
    type("Find", "bar");
    type("Replace with", "car");
    await press("Apply");
    expect(text()).toBe("car ſ");
    expect(message()).toBe(NOT_KEPT);
    expect(stored.sets.size).toBe(0);
  });

  it("switches a saved set and says how long that holds", async () => {
    stored.sets.set("o", ruleSet({ id: "o", name: "First" }));
    await openBook();
    stored.full = true;
    await toggle("First");
    expect(text()).toBe("bar ſ");
    expect(message()).toBe(NOT_KEPT);
    stored.full = false;
    await toggle("First");
    expect(text()).toBe("bor ſ");
    expect(message()).toBeUndefined();
  });

  it("deletes a set that was never stored without a word about storage", async () => {
    stored.full = true;
    stored.locked = true;
    await openBook();
    type("Find", "bar");
    await press("Apply");
    await press("Delete", section("Saved rules"));
    expect(section("Saved rules")).toBeUndefined();
    expect(message()).toBeUndefined();
    expect(notice()?.textContent).toContain("Deleted “Untitled rules”");
  });

  it("says so when an undo cannot be stored", async () => {
    stored.sets.set("o", ruleSet({ id: "o", name: "First" }));
    await openBook();
    await press("Delete", section("Saved rules"));
    stored.full = true;
    await press("Undo", notice()!);
    expect(text()).toBe("bor ſ");
    expect(message()).toBe(NOT_KEPT);
  });
});
