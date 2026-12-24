import { useEffect, useMemo, useRef, useState } from "react";
import type { Book, NavRequest, TextSpan } from "../book/types.ts";
import type { Locale } from "../i18n/locales.ts";
import { clearDecorations, type Decorations } from "../reader/decorations.ts";
import type { ViewPosition } from "../reader/view.ts";
import {
  activatePlugins,
  contributionKey,
  decorationCss,
  decorationName,
  decorationStyles,
  pluginTranslate,
  type ActivePlugin,
} from "./registry.ts";
import type { PluginReader, ReaderPlugin } from "./types.ts";

export interface PluginHost {
  book: Book;
  bookId?: string;
  locale: Locale;
  position: ViewPosition;
  textOf(unit: number): string | Promise<string>;
  unitLabel(unit: number): string;
  navigate(request: NavRequest): void;
  openPanel(panel: string | null): void;
  changeText(change: () => void): void;
}

let instances = 0;

export function usePlugins(
  plugins: readonly ReaderPlugin[],
  host: PluginHost,
): { active: ActivePlugin[]; decorations: Decorations; decorationRules: string } {
  const latest = useRef(host);
  latest.current = host;
  const [prefix] = useState(() => `pt-${++instances}`);
  const [decorations, setDecorations] = useState<Decorations>({});
  const { book, bookId } = host;
  const ids = plugins.map((plugin) => plugin.id).join();

  const active = useMemo(() => {
    const readerFor = (plugin: ReaderPlugin): PluginReader => ({
      book,
      bookId,
      t: (key, params) => pluginTranslate(plugin.messages, latest.current.locale, key, params),
      position: () => latest.current.position,
      textOf: (unit) => latest.current.textOf(unit),
      unitLabel: (unit) => latest.current.unitLabel(unit),
      navigate: (request) => latest.current.navigate(request),
      openPanel: (panel) => latest.current.openPanel(panel && contributionKey(plugin.id, panel)),
      decorate: (name: string, spans: readonly TextSpan[]) =>
        setDecorations((previous) => ({ ...previous, [decorationName(prefix, plugin.id, name)]: spans })),
      changeText: (change) => latest.current.changeText(change),
    });
    return activatePlugins(plugins, readerFor);
  }, [book, bookId, ids, prefix]);

  const styles = useMemo(() => decorationStyles(active, prefix), [active, prefix]);

  useEffect(() => {
    const closers = active.map(({ parts }) => parts.onOpen?.());
    return () => {
      for (const close of closers) close?.();
      clearDecorations(Object.keys(styles));
      setDecorations({});
    };
  }, [active, styles]);

  return { active, decorations, decorationRules: decorationCss(styles) };
}
