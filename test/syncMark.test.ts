import { expect, it } from "vitest";
import { markOf } from "../src/sync/mark.ts";

const KEY = "AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8";
const MB = 1 << 20;

const bigBook = () => Uint8Array.from({ length: 4 * MB + 10 }, (_, index) => index % 251);

it("marks a small book by its size and every byte", async () => {
  expect(await markOf(new Blob(["alice"]), KEY)).toBe("jfV37NRCq4cW74efu17N5MPtqMDgdvhquQZPVMQie1Q");
});

it("marks a big book by its size and its first, middle and last megabyte", async () => {
  expect(await markOf(new Blob([bigBook()]), KEY)).toBe("9qtzCTlND2VU3i3Zv11xmA-4y_5G8QfwbXSrYe5FlHY");
});

it("gives two accounts different marks for the same book", async () => {
  const other = "HwECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8";
  expect(await markOf(new Blob(["alice"]), other)).not.toBe("jfV37NRCq4cW74efu17N5MPtqMDgdvhquQZPVMQie1Q");
});
