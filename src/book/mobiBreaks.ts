const CLOSED_BREAK = /(<br\b[^>]*>)\s*<\/br\s*>/gi;

export const singleBreaks = (html: string): string => html.replace(CLOSED_BREAK, "$1");
