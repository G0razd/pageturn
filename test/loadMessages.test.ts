import { expect, it } from "vitest";
import { loadMessages, messagesOf } from "../src/i18n/messages/index.ts";
import { translateFor } from "../src/i18n/translate.ts";

it("speaks English until a language is loaded, then that language", async () => {
  expect(translateFor("cs", "nav.library")).toBe("Library");
  await loadMessages("cs");
  expect(translateFor("cs", "nav.library")).toBe("Knihovna");
  expect(messagesOf("de")).toBe(messagesOf("en"));
});
