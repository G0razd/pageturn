export function rememberPageTexts(read: (index: number) => Promise<string>) {
  const texts = new Map<number, Promise<string>>();
  return {
    get(index: number): Promise<string> {
      const known = texts.get(index);
      if (known) return known;
      const text = read(index);
      texts.set(index, text);
      text.catch(() => {
        if (texts.get(index) === text) texts.delete(index);
      });
      return text;
    },
    clear: () => texts.clear(),
  };
}
