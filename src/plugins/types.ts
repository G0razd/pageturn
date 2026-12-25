import type { ComponentType, ReactNode } from "react";
import type { Book, NavRequest, TextSpan } from "../book/types.ts";
import type { Locale } from "../i18n/locales.ts";
import type { PluralForms } from "../i18n/messages/en.ts";
import type { MessageParams } from "../i18n/translate.ts";
import type { ViewPosition } from "../reader/view.ts";

type PluginCatalog = Record<string, string | PluralForms>;

export type PluginMessages = { en: PluginCatalog } & Partial<Record<Locale, PluginCatalog>>;

export interface PluginReader {
  readonly book: Book;
  readonly bookId: string | undefined;
  t(key: string, params?: MessageParams): string;
  position(): ViewPosition;
  textOf(unit: number): string | Promise<string>;
  unitLabel(unit: number): string;
  navigate(request: NavRequest): void;
  openPanel(panel: string | null): void;
  decorate(name: string, spans: readonly TextSpan[]): void;
  changeText(change: () => void): void;
}

export interface ToolbarButton {
  id: string;
  label: string;
  title?: string;
  icon: ReactNode;
  placement?: "start" | "end";
  pinned?: boolean;
  panel?: string;
  onClick?(): void;
}

export interface PluginPanel {
  id: string;
  title: string;
  closeLabel?: string;
  side?: "left" | "right";
  Content: ComponentType;
}

export interface TextSelection {
  text: string;
  span?: TextSpan;
}

export interface SelectionCardProps {
  selection: TextSelection;
  close(): void;
}

export interface SelectionAction {
  id: string;
  label: string;
  description?: string;
  shortcut?: string;
  isAvailable?(selection: TextSelection): boolean;
  run?(selection: TextSelection): void;
  Card?: ComponentType<SelectionCardProps>;
}

export interface PluginShortcut {
  key: string;
  ctrl?: boolean;
  run(): void;
}

export interface PluginSettingsTab {
  label: string;
  icon: ReactNode;
  Content: ComponentType;
}

export interface PluginParts {
  toolbar?: ToolbarButton[];
  panels?: PluginPanel[];
  selectionActions?: SelectionAction[];
  decorations?: Record<string, string>;
  shortcuts?: PluginShortcut[];
  settingsTab?: PluginSettingsTab;
  Notice?: ComponentType;
  onOpen?(): void | (() => void);
}

export interface ReaderPlugin {
  id: string;
  messages?: PluginMessages;
  setup(reader: PluginReader): PluginParts;
}
