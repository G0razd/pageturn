export const HEADING_SELECTOR =
  'h1, h2, h3, h4, [class*="chapter" i], [class*="heading" i], [class*="title" i]';

const MAX_HEADING = 90;

export function headingText(element: Element): string | null {
  const text = element.textContent?.replace(/\s+/g, " ").trim() ?? "";
  return text.length > 0 && text.length <= MAX_HEADING ? text : null;
}

const WRAPPER = /\bproject\s+gutenberg\b/i;

export const isWrapperHeading = (label: string) => WRAPPER.test(label);

const UNTITLED = /^Section \d+$/;

export const untitledSection = (number: number) => `Section ${number}`;

export const isUntitled = (label: string) => UNTITLED.test(label);
