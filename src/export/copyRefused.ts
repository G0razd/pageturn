export class CopyRefused extends Error {
  readonly text: string;

  constructor(text: string) {
    super("Copy failed");
    this.text = text;
  }
}
