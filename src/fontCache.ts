import { FONT_ADDRESS } from "./fontAddress.ts";

const APP_FACES = ["400 17px Inter", "400 17px Literata", "italic 400 17px Literata"];

type Container = Pick<ServiceWorkerContainer, "controller" | "addEventListener">;

interface FontSource {
  text: () => string;
  load: (face: string, text: string) => Promise<unknown>;
  loadedAddresses: () => string[];
  request: (address: string) => Promise<unknown>;
}

const pageFonts: FontSource = {
  text: () => Array.from(document.querySelectorAll("p"), ({ textContent }) => textContent).join(""),
  load: (face, text) => document.fonts.load(face, text),
  loadedAddresses: () => performance.getEntriesByType("resource").map(({ name }) => name),
  request: (address) => fetch(address),
};

export function storeFontsOnFirstVisit(
  serviceWorker: Container | undefined,
  { text, load, loadedAddresses, request }: FontSource = pageFonts,
): void {
  if (!serviceWorker || serviceWorker.controller) return;
  const store = async () => {
    const characters = text();
    await Promise.allSettled(APP_FACES.map((face) => load(face, characters)));
    const addresses = new Set(loadedAddresses().filter((address) => FONT_ADDRESS.test(address)));
    await Promise.allSettled(Array.from(addresses, request));
  };
  serviceWorker.addEventListener("controllerchange", () => void store(), { once: true });
}
