import { describe, expect, it } from "vitest";
import {
  cleanRuleSet,
  initialDraft,
  newRuleSet,
  primaryLanguage,
  putBack,
  ruleSetFromData,
  upsertRuleSet,
  withScope,
} from "../src/textRules/draft.ts";
import type { TextRuleSet } from "../src/textRules/rules.ts";

const rule = (find: string) => ({ find, replace: "x", regex: false, caseSensitive: true });

describe("rule set drafts", () => {
  it("starts a book set with one empty rule, or a global set without a book", () => {
    expect(newRuleSet("n1", "book-1", "cs-CZ")).toEqual({
      id: "n1",
      name: "",
      language: "cs",
      scope: "book",
      bookId: "book-1",
      enabled: false,
      rules: [{ find: "", replace: "", regex: false, caseSensitive: true }],
    });
    expect(newRuleSet("n2", undefined).scope).toBe("all");
  });

  it("reads the primary language", () => {
    expect(primaryLanguage("pt_BR")).toBe("pt");
    expect(primaryLanguage(undefined)).toBe("");
  });

  it("opens the book's saved set first", () => {
    const saved: TextRuleSet = { ...newRuleSet("saved", "book-1"), rules: [rule("a")] };
    expect(initialDraft([saved], "new", "book-1").id).toBe("saved");
    expect(initialDraft([saved], "new", "book-2").id).toBe("new");
  });

  it("keeps an imported language, else the book's", () => {
    expect(ruleSetFromData({ name: "N", language: "", rules: [rule("a")] }, "i", "b", "sk").language).toBe(
      "sk",
    );
    expect(ruleSetFromData({ name: "N", language: "pl", rules: [rule("a")] }, "i", "b", "sk").language).toBe(
      "pl",
    );
  });

  it("drops rules without find text when saving", () => {
    expect(cleanRuleSet({ ...newRuleSet("c", "b"), rules: [rule(""), rule("a")] }).rules).toEqual([
      rule("a"),
    ]);
  });

  it("ties a set for this book to the open book and a set for all books to none", () => {
    const madeInFirst: TextRuleSet = { ...newRuleSet("s", "book-1"), scope: "all" };
    expect(withScope(madeInFirst, "book", "book-2")).toMatchObject({ scope: "book", bookId: "book-2" });
    expect(withScope(newRuleSet("s", "book-1"), "all", "book-1")).toMatchObject({
      scope: "all",
      bookId: undefined,
    });
    expect(withScope(madeInFirst, "book", undefined)).toMatchObject({ scope: "all", bookId: undefined });
  });

  it("puts sets back in their old order, whichever comes back first", () => {
    const [a, b, c] = ["a", "b", "c"].map((id) => newRuleSet(id, "book-1")) as [
      TextRuleSet,
      TextRuleSet,
      TextRuleSet,
    ];
    const order = ["b", "c", "a"];
    expect(putBack(putBack([a], c, order), b, order).map(({ id }) => id)).toEqual(["b", "c", "a"]);
    expect(putBack(putBack([a], b, order), c, order).map(({ id }) => id)).toEqual(["b", "c", "a"]);
  });

  it("replaces a set by id or appends it", () => {
    const one = newRuleSet("one", "b");
    const changed = { ...one, name: "Changed" };
    expect(upsertRuleSet([one], changed)).toEqual([changed]);
    expect(upsertRuleSet([one], newRuleSet("two", "b")).map((set) => set.id)).toEqual(["one", "two"]);
  });
});
