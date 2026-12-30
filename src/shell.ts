import type { ComponentType } from "react";

export interface Shell {
  webApp: string;
  privacyPage: string;
  Bring: ComponentType<{ onBrought(): void }>;
  bookFiles: string[];
  openPicked(file: File): void;
  onBook(open: (file: File | null) => void): () => void;
  download(url: string): string;
  saveFile?(blob: Blob, name: string): Promise<boolean>;
  printHtml?(html: string, title: string): Promise<void>;
}

export const BRING_HASH = "#/bring";

let shell: Shell | null = null;

export const configureShell = (given: Shell | null) => {
  shell = given;
};

export const appShell = () => shell;
