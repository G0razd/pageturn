import { expect, it, vi } from "vitest";
import { rememberPageTexts } from "../src/book/pageTexts.ts";

it("reads a page once while its text is known", async () => {
  const read = vi.fn((index: number) => Promise.resolve(`page ${index}`));
  const texts = rememberPageTexts(read);
  expect(await texts.get(4)).toBe("page 4");
  expect(await texts.get(4)).toBe("page 4");
  expect(read).toHaveBeenCalledTimes(1);
});

it("reads a page again after it failed", async () => {
  const read = vi.fn<(index: number) => Promise<string>>();
  read.mockRejectedValueOnce(new Error("damaged page")).mockResolvedValueOnce("the text");
  const texts = rememberPageTexts(read);
  await expect(texts.get(0)).rejects.toThrow("damaged page");
  expect(await texts.get(0)).toBe("the text");
});

it("keeps the newer text when a read from before a clear fails late", async () => {
  let failOld = () => {};
  const read = vi.fn<(index: number) => Promise<string>>();
  read
    .mockReturnValueOnce(new Promise((_, reject) => (failOld = () => reject(new Error("late")))))
    .mockResolvedValue("the new text");
  const texts = rememberPageTexts(read);
  const old = texts.get(0);
  texts.clear();
  expect(await texts.get(0)).toBe("the new text");
  failOld();
  await expect(old).rejects.toThrow("late");
  await texts.get(0);
  expect(read).toHaveBeenCalledTimes(2);
});
