const FONT_WAIT_MS = 3000;
const FACES = ["400 17px", "italic 400 17px"];

export interface FontLoad {
  inTime: boolean;
  late: Promise<boolean>;
}

type LoadFace = (font: string, text: string) => Promise<readonly unknown[]>;

export function charactersOf(texts: Iterable<string>): string {
  const seen = new Set<string>();
  for (const text of texts) for (const character of text) seen.add(character);
  return Array.from(seen).sort().join("");
}

export async function loadBookFonts(
  family: string,
  characters: string,
  load: LoadFace = (font, text) => document.fonts.load(font, text),
  waitMs = FONT_WAIT_MS,
): Promise<FontLoad> {
  const faces = Promise.all(
    FACES.map((face) =>
      load(`${face} ${family}`, characters).then(
        (found) => found.length > 0,
        () => false,
      ),
    ),
  ).then((found) => found.includes(true));
  let timer: ReturnType<typeof setTimeout> | undefined;
  const inTime = await Promise.race([
    faces.then(() => true),
    new Promise<boolean>((resolve) => {
      timer = setTimeout(() => resolve(false), waitMs);
    }),
  ]);
  clearTimeout(timer);
  return { inTime, late: inTime ? Promise.resolve(false) : faces };
}
