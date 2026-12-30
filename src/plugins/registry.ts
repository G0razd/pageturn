import type { Locale } from "../i18n/locales.ts";
import { messagesOf } from "../i18n/messages/index.ts";
import { formatMessage, type MessageParams } from "../i18n/translate.ts";
import type { PluginMessages, PluginParts, PluginReader, PluginShortcut, ReaderPlugin } from "./types.ts";

const NAME = /^[a-z][a-z0-9-]*$/;

export interface ActivePlugin {
  id: string;
  reader: PluginReader;
  parts: PluginParts;
}

type Contribution<Part> = Part & { plugin: ActivePlugin; key: string };

function checkName(kind: string, name: string) {
  if (!NAME.test(name))
    throw new Error(
      `${kind} "${name}" must be lowercase letters, digits and dashes, and start with a letter`,
    );
}

export function activatePlugins(
  plugins: readonly ReaderPlugin[],
  readerFor: (plugin: ReaderPlugin) => PluginReader,
): ActivePlugin[] {
  const seen = new Set<string>();
  return plugins.map((plugin) => {
    checkName("Plugin id", plugin.id);
    if (seen.has(plugin.id)) throw new Error(`Two plugins have the id "${plugin.id}"`);
    seen.add(plugin.id);
    const reader = readerFor(plugin);
    const parts = plugin.setup(reader);
    for (const name of Object.keys(parts.decorations ?? {})) checkName("Decoration name", name);
    return { id: plugin.id, reader, parts };
  });
}

export const contributionKey = (pluginId: string, id: string) => `${pluginId}/${id}`;

export function contributions<Name extends "toolbar" | "panels" | "selectionActions">(
  active: readonly ActivePlugin[],
  name: Name,
): Contribution<NonNullable<PluginParts[Name]>[number]>[] {
  return active.flatMap((plugin) =>
    (plugin.parts[name] ?? []).map((part) => ({
      ...(part as NonNullable<PluginParts[Name]>[number]),
      plugin,
      key: contributionKey(plugin.id, part.id),
    })),
  );
}

export function pluginTranslate(
  messages: PluginMessages | undefined,
  locale: Locale,
  key: string,
  params?: MessageParams,
): string {
  const shared: Record<string, PluginMessages["en"][string]> = messagesOf(locale);
  const own = messages?.[locale]?.[key];
  if (own !== undefined) return formatMessage(locale, own, params);
  const english = messages?.en[key];
  if (english !== undefined) return formatMessage("en", english, params);
  const builtIn = shared[key];
  return builtIn === undefined ? key : formatMessage(locale, builtIn, params);
}

export function matchShortcut(
  shortcuts: readonly PluginShortcut[],
  event: Pick<KeyboardEvent, "key" | "ctrlKey" | "metaKey" | "altKey">,
): PluginShortcut | undefined {
  if (event.altKey) return undefined;
  const ctrl = event.ctrlKey || event.metaKey;
  return shortcuts.find(
    (shortcut) => shortcut.key.toLowerCase() === event.key.toLowerCase() && (shortcut.ctrl ?? false) === ctrl,
  );
}

export const decorationName = (prefix: string, pluginId: string, name: string) =>
  `${prefix}_${pluginId}_${name}`;

export function decorationStyles(active: readonly ActivePlugin[], prefix: string): Record<string, string> {
  return Object.fromEntries(
    active.flatMap(({ id, parts }) =>
      Object.entries(parts.decorations ?? {}).map(([name, style]) => [
        decorationName(prefix, id, name),
        style,
      ]),
    ),
  );
}

export const decorationCss = (styles: Record<string, string>) =>
  Object.entries(styles)
    .map(([name, style]) => `::highlight(${name}) { ${style} }`)
    .join("\n");
