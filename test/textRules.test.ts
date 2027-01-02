// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import {
  activeRules,
  applyRulesToBook,
  countInBook,
  previewInChapter,
  runsInLanguage,
  setsForBook,
  type BookText,
} from "../src/textRules/applyToBook.ts";
import { BUILTIN_FIXES, suggestedFixes } from "../src/textRules/builtins.ts";
import {
  applyRules,
  applyRulesToHtml,
  compileRules,
  countMatches,
  previewMatches,
  ruleError,
  type TextRule,
  type TextRuleSet,
} from "../src/textRules/rules.ts";
import { parseRuleSetJson, RuleSetJsonError, ruleSetToJson } from "../src/textRules/ruleSetJson.ts";
import { ISSUE_URL_LIMIT, issueLink } from "../src/textRules/submit.ts";

const plain = (find: string, replace: string, caseSensitive = true): TextRule => ({
  find,
  replace,
  regex: false,
  caseSensitive,
});
const regex = (find: string, replace: string): TextRule => ({
  find,
  replace,
  regex: true,
  caseSensitive: true,
});

function ruleSet(overrides: Partial<TextRuleSet>): TextRuleSet {
  return { id: "s", name: "Set", language: "", scope: "all", enabled: true, rules: [], ...overrides };
}

describe("applyRules", () => {
  it("replaces plain text literally, including regex characters and $ in the replacement", () => {
    expect(applyRules("a.b a.b axb", [plain("a.b", "[$&]")])).toBe("[$&] [$&] axb");
  });

  it("matches case-insensitively only when asked", () => {
    expect(applyRules("Kocka kocka", [plain("kocka", "kočka")])).toBe("Kocka kočka");
    expect(applyRules("Kocka kocka", [plain("kocka", "kočka", false)])).toBe("kočka kočka");
  });

  it("uses regex groups in regex mode", () => {
    expect(applyRules("tel 123-456", [regex("(\\d+)-(\\d+)", "$2-$1")])).toBe("tel 456-123");
  });

  it("applies rules in order and skips empty or invalid ones", () => {
    expect(applyRules("ab", [plain("a", "b"), plain("", "x"), regex("(", "x"), plain("bb", "c")])).toBe("c");
  });

  it("reports an invalid regex", () => {
    expect(ruleError(regex("(", ""))).not.toBeNull();
    expect(ruleError(plain("(", ""))).toBeNull();
  });
});

describe("applyRulesToHtml", () => {
  it("changes text nodes only, never tags or attributes", () => {
    const result = applyRulesToHtml('<p class="a">a <a href="#a">a</a></p>', compileRules([plain("a", "b")]));
    expect(result.html).toBe('<p class="a">b <a href="#a">b</a></p>');
    expect(result.text).toBe("b b");
  });

  it("decodes entities before matching", () => {
    expect(applyRulesToHtml("<p>A &amp; B</p>", compileRules([plain("&", "and")])).html).toBe(
      "<p>A and B</p>",
    );
  });

  it("returns the same html when nothing matches", () => {
    const html = "<p>x<br>y</p>";
    expect(applyRulesToHtml(html, compileRules([plain("z", "q")])).html).toBe(html);
  });
});

describe("counts and preview", () => {
  it("counts non-empty matches", () => {
    expect(countMatches("aaa", plain("a", "b"))).toBe(3);
    expect(countMatches("aaa", regex("x*", ""))).toBe(0);
  });

  it("shows each match with context before and after", () => {
    expect(previewMatches("one è two", [plain("è", "č")], 5)).toEqual([
      { before: "one è two", after: "one č two" },
    ]);
  });

  it("stops at the limit", () => {
    expect(previewMatches("x x x", [plain("x", "y")], 2)).toHaveLength(2);
  });
});

describe("book layer", () => {
  const base: BookText = {
    title: "Kniha è",
    author: "Autor",
    chapters: [{ html: "<p>è a è</p>", text: "è a è", title: "è" }],
    toc: [{ label: "è", target: null, children: [{ label: "è2", target: null, children: [] }] }],
  };

  it("fixes title, chapters, chapter text and the toc", () => {
    const fixed = applyRulesToBook(base, [plain("è", "č")]);
    expect(fixed.title).toBe("Kniha č");
    expect(fixed.chapters[0]).toEqual({ html: "<p>č a č</p>", text: "č a č", title: "č" });
    expect(fixed.toc[0]!.label).toBe("č");
    expect(fixed.toc[0]!.children[0]!.label).toBe("č2");
  });

  it("counts matches over all chapters", () => {
    expect(countInBook(base.chapters, plain("è", "č"))).toBe(2);
  });

  describe("words that cross formatting", () => {
    const chapter = {
      html: '<p><span class="dropcap">T</span>he end. The <i>start</i></p>',
      text: "The end. The start",
      title: "",
    };
    const book: BookText = { title: "", author: "", chapters: [chapter], toc: [] };

    it("counts and previews only the word that Apply changes", () => {
      const rule = plain("The", "A");
      expect(applyRulesToBook(book, [rule]).chapters[0]!.text).toBe("The end. A start");
      expect(countInBook([chapter], rule)).toBe(1);
      expect(previewInChapter(chapter, [rule], 5)).toEqual([
        { before: "The end. The start", after: "The end. A start" },
      ]);
    });

    it("counts a pattern for the start of a text once for every piece of text", () => {
      const rule = regex("^[a-z]+", "x");
      expect(applyRulesToBook(book, [rule]).chapters[0]!.text).toBe("Tx end. The x");
      expect(countInBook([chapter], rule)).toBe(2);
      expect(previewInChapter(chapter, [rule], 5).map(({ after }) => after)).toEqual([
        "Tx end. The x",
        "Tx end. The x",
      ]);
    });

    it("shows a match with the text around it from the neighbouring pieces", () => {
      const long = {
        html: "<p>0123456789012345678901234567<b>x</b>0123456789012345678901234567</p>",
        text: "",
        title: "",
      };
      expect(previewInChapter(long, [plain("x", "y")], 5)).toEqual([
        {
          before: "456789012345678901234567x012345678901234567890123",
          after: "456789012345678901234567y012345678901234567890123",
        },
      ]);
    });

    it("adds nothing for the text outside the shown part", () => {
      const far = { html: `<p>x<b>${"0".repeat(40)}</b>1<i>2</i></p>`, text: "", title: "" };
      expect(previewInChapter(far, [plain("x", "y"), regex("$", "!")], 1)).toEqual([
        { before: `x${"0".repeat(24)}`, after: `y!${"0".repeat(24)}!` },
      ]);
    });

    it("counts again when a chapter got another text", () => {
      const changing = { ...chapter };
      expect(countInBook([changing], plain("end", "x"))).toBe(1);
      changing.html = "<p>end end</p>";
      expect(countInBook([changing], plain("end", "x"))).toBe(2);
    });
  });

  it("picks this book's sets and every global set, and runs only those of the book's language", () => {
    const sets = [
      ruleSet({ id: "mine", scope: "book", bookId: "b1" }),
      ruleSet({ id: "other", scope: "book", bookId: "b2" }),
      ruleSet({ id: "cs", language: "cs" }),
      ruleSet({ id: "de", language: "de" }),
      ruleSet({ id: "any", language: "" }),
    ];
    const picked = setsForBook(sets, "b1");
    expect(picked.map((set) => set.id)).toEqual(["mine", "cs", "de", "any"]);
    const running = picked.filter((set) => runsInLanguage(set, "cs-CZ"));
    expect(running.map((set) => set.id)).toEqual(["mine", "cs", "any"]);
  });

  it("runs global sets before book sets and skips disabled ones", () => {
    const sets = [
      ruleSet({ scope: "book", rules: [plain("b", "c")] }),
      ruleSet({ scope: "all", rules: [plain("a", "b")] }),
      ruleSet({ scope: "all", enabled: false, rules: [plain("c", "d")] }),
    ];
    expect(applyRules("a", activeRules(sets))).toBe("c");
  });
});

describe("rule set JSON", () => {
  it("round-trips name, language and rules", () => {
    const set = ruleSet({ name: "Czech", language: "cs", rules: [plain("è", "č"), regex("a+", "a")] });
    expect(parseRuleSetJson(ruleSetToJson(set))).toEqual({
      name: "Czech",
      language: "cs",
      rules: [plain("è", "č"), regex("a+", "a")],
    });
  });

  it("rejects files that are not rule sets", () => {
    expect(() => parseRuleSetJson("nope")).toThrow(RuleSetJsonError);
    expect(() => parseRuleSetJson('{"format":"other","rules":[{"find":"a","replace":"b"}]}')).toThrow(
      RuleSetJsonError,
    );
    expect(() => parseRuleSetJson('{"format":"pageturn-text-rules","rules":[{"find":""}]}')).toThrow(
      RuleSetJsonError,
    );
  });
});

describe("issue link", () => {
  const submission = {
    set: { name: "Czech", language: "cs", rules: [plain("è", "č")] },
    language: "cs",
    format: "mobi",
    encoding: "windows-1250",
  };

  it("prefills the text-fix form with the rule set and book facts", () => {
    const link = issueLink(submission);
    const url = new URL(link.url);
    expect(link.complete).toBe(true);
    expect(url.pathname).toBe("/G0razd/pageturn/issues/new");
    expect(url.searchParams.get("template")).toBe("text-fix-rule.yml");
    expect(url.searchParams.get("labels")).toBe("text-fix");
    expect(url.searchParams.get("title")).toBe("Text fix: Czech");
    expect(url.searchParams.get("encoding")).toBe("windows-1250");
    expect(url.searchParams.get("rules")).toContain('"find": "è"');
    expect(url.searchParams.has("snippet")).toBe(false);
  });

  it("adds the snippet only when given", () => {
    const url = new URL(issueLink({ ...submission, snippet: "jeden è" }).url);
    expect(url.searchParams.get("snippet")).toBe("jeden è");
  });

  it("falls back to an empty form when the link would be too long", () => {
    const rules = Array.from({ length: 400 }, (_, index) => plain(`find${index}`, `replace${index}`));
    const link = issueLink({ ...submission, set: { ...submission.set, rules } });
    expect(link.complete).toBe(false);
    expect(link.url.length).toBeLessThanOrEqual(ISSUE_URL_LIMIT);
    expect(new URL(link.url).searchParams.has("rules")).toBe(false);
  });
});

describe("built-in fixes", () => {
  it("loads the data files", () => {
    expect(BUILTIN_FIXES.map((fix) => fix.id)).toContain("all");
  });

  it("suggests a fix only when it matches the book", () => {
    const chapters = (text: string) => [{ html: "", text, title: "" }];
    expect(suggestedFixes(BUILTIN_FIXES, chapters("ſtory"), "en").map((fix) => fix.id)).toEqual(["all"]);
    expect(suggestedFixes(BUILTIN_FIXES, chapters("story"), "en")).toEqual([]);
    const czech = { id: "cs", name: "", language: "cs", rules: [plain("è", "č")] };
    expect(suggestedFixes([czech], chapters("è"), "cze")).toEqual([czech]);
    expect(suggestedFixes([czech], chapters("è"), "ger")).toEqual([]);
  });
});
