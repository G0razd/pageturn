import { describe, expect, it } from "vitest";
import {
  cleanRuleSet,
  initialDraft,
  newRuleSet,
  primaryLanguage,
  ruleSetFromData,
  upsertRuleSet,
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

  it("replaces a set by id or appends it", () => {
    const one = newRuleSet("one", "b");
    const changed = { ...one, name: "Changed" };
    expect(upsertRuleSet([one], changed)).toEqual([changed]);
    expect(upsertRuleSet([one], newRuleSet("two", "b")).map((set) => set.id)).toEqual(["one", "two"]);
  });
});
