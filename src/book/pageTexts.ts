export function rememberPageTexts<T>(read: (index: number) => Promise<T>) {
  const texts = new Map<number, Promise<T>>();
  return {
    get(index: number): Promise<T> {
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
