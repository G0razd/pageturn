declare module "page-flip/dist/js/page-flip.module.js" {
  export interface FlipEvent {
    data: unknown;
  }

  export class PageFlip {
    constructor(element: HTMLElement, settings: Record<string, unknown>);
    loadFromHTML(items: HTMLElement[]): void;
    on(
      event: "flip" | "init" | "changeState" | "changeOrientation",
      callback: (event: FlipEvent) => void,
    ): PageFlip;
    flipNext(): void;
    flipPrev(): void;
    flip(page: number): void;
    turnToPage(page: number): void;
    getCurrentPageIndex(): number;
    getPageCount(): number;
    getOrientation(): "portrait" | "landscape";
    destroy(): void;
  }
}
