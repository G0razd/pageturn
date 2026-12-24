import { useState, type KeyboardEvent } from "react";
import { useT } from "../i18n/I18nProvider.tsx";
import { LanguageSelect } from "../i18n/LanguageSwitcher.tsx";
import type { MessageKey } from "../i18n/messages/en.ts";
import { formatPercent } from "../i18n/translate.ts";
import type { PageTurn } from "../perf/policy.ts";
import { COLUMN_WIDTH_FULL, PAGE_WIDTH_FILL } from "./layout.ts";
import { Segmented, Slider, Toggle } from "./SettingControls.tsx";
import { DEFAULT_SETTINGS, stepScale, type FontFamily, type ReaderSettings, type Theme } from "./settings.ts";
import { SettingsTabIcon } from "./SettingsTabIcons.tsx";
import {
  pinnedSettings,
  resolveTab,
  stepTab,
  tabResetPatch,
  tabSettings,
  TAB_LABELS,
  visibleTabs,
  type SettingKey,
  type SettingsTab,
} from "./settingsTabs.ts";
import "./settings.css";

const TAB_KEY = "pageturn-settings-tab";

const THEMES: { value: Theme; label: MessageKey }[] = [
  { value: "light", label: "theme.light" },
  { value: "sepia", label: "theme.sepia" },
  { value: "dark", label: "theme.dark" },
  { value: "black", label: "theme.black" },
  { value: "contrast", label: "theme.contrast" },
];

const FONTS: { value: FontFamily; label: MessageKey; style: { fontFamily: string } }[] = [
  { value: "serif", label: "font.serif", style: { fontFamily: "Literata, serif" } },
  { value: "sans", label: "font.sans", style: { fontFamily: "Inter, sans-serif" } },
  { value: "book", label: "font.book", style: { fontFamily: "Literata, serif" } },
  {
    value: "dyslexia",
    label: "font.dyslexia",
    style: { fontFamily: '"OpenDyslexic", "Comic Sans MS", sans-serif' },
  },
  { value: "mono", label: "font.mono", style: { fontFamily: "ui-monospace, Consolas, monospace" } },
  { value: "publisher", label: "font.publisher", style: { fontFamily: "inherit" } },
];

const TURNS: { value: PageTurn; label: MessageKey }[] = [
  { value: "auto", label: "option.auto" },
  { value: "curl", label: "settings.turnCurl" },
  { value: "book3d", label: "settings.turnBook3d" },
  { value: "slide", label: "turn.slide" },
  { value: "none", label: "turn.none" },
];

function storedTab(): string | null {
  try {
    return localStorage.getItem(TAB_KEY);
  } catch {
    return null;
  }
}

function rememberTab(tab: SettingsTab) {
  try {
    localStorage.setItem(TAB_KEY, tab);
  } catch {
    return;
  }
}

function SettingControl({
  name,
  settings,
  onChange,
}: {
  name: SettingKey;
  settings: ReaderSettings;
  onChange(patch: Partial<ReaderSettings>): void;
}) {
  const t = useT();
  const pageWidthLabel = (value: number) => (value >= PAGE_WIDTH_FILL ? t("option.fill") : `${value}px`);
  const columnWidthLabel = (value: number) => (value >= COLUMN_WIDTH_FULL ? t("option.full") : `${value}em`);
  switch (name) {
    case "layout":
      return (
        <Segmented
          label={t("setting.layout")}
          value={settings.layout}
          options={[
            { value: "original", label: t("layout.original") },
            { value: "fit", label: t("layout.fit") },
            { value: "custom", label: t("layout.custom") },
          ]}
          onChange={(layout) => onChange({ layout })}
        />
      );
    case "theme":
      return (
        <div className="pt-setting">
          <span className="pt-setting-label">{t("setting.theme")}</span>
          <div className="pt-swatches">
            {THEMES.map((theme) => (
              <button
                key={theme.value}
                className={`pt-swatch pt-swatch-${theme.value}${settings.theme === theme.value ? " active" : ""}`}
                onClick={() => onChange({ theme: theme.value })}
                aria-pressed={settings.theme === theme.value}
              >
                {t(theme.label)}
              </button>
            ))}
          </div>
        </div>
      );
    case "scale":
      return (
        <div className="pt-setting">
          <span className="pt-setting-label">{t("setting.textSize")}</span>
          <div className="pt-stepper">
            <button
              onClick={() => onChange({ scale: stepScale(settings.scale, -1) })}
              aria-label={t("setting.smaller")}
            >
              A−
            </button>
            <span>{formatPercent(settings.scale)}</span>
            <button
              onClick={() => onChange({ scale: stepScale(settings.scale, 1) })}
              aria-label={t("setting.larger")}
            >
              A+
            </button>
          </div>
        </div>
      );
    case "font":
      return (
        <Segmented
          label={t("setting.font")}
          value={settings.font}
          options={FONTS.map((font) => ({ ...font, label: t(font.label) }))}
          onChange={(font) => onChange({ font })}
        />
      );
    case "lineHeight":
      return (
        <Segmented
          label={t("setting.lineHeight")}
          value={settings.lineHeight}
          options={[
            { value: 1.4, label: t("lineHeight.tight") },
            { value: 1.6, label: t("lineHeight.normal") },
            { value: 1.85, label: t("lineHeight.airy") },
          ]}
          onChange={(lineHeight) => onChange({ lineHeight })}
        />
      );
    case "justify":
      return (
        <Toggle
          label={t("setting.justify")}
          checked={settings.justify}
          onChange={(justify) => onChange({ justify })}
        />
      );
    case "parallax":
      return (
        <Toggle
          label={t("setting.parallax")}
          checked={settings.parallax}
          onChange={(parallax) => onChange({ parallax })}
        />
      );
    case "bookCase":
      return (
        <Toggle
          label={t("setting.bookCase")}
          checked={settings.bookCase}
          onChange={(bookCase) => onChange({ bookCase })}
        />
      );
    case "bookColors":
      return (
        <Segmented
          label={t("setting.bookColors")}
          value={settings.bookColors}
          options={[
            { value: "auto", label: t("option.auto") },
            { value: "publisher", label: t("bookColors.publisher") },
            { value: "theme", label: t("bookColors.theme") },
          ]}
          onChange={(bookColors) => onChange({ bookColors })}
        />
      );
    case "cleanTitles":
      return (
        <Toggle
          label={t("setting.cleanTitles")}
          checked={settings.cleanTitles}
          onChange={(cleanTitles) => onChange({ cleanTitles })}
        />
      );
    case "hyphenate":
      return (
        <Toggle
          label={t("setting.hyphenate")}
          checked={settings.hyphenate}
          onChange={(hyphenate) => onChange({ hyphenate })}
        />
      );
    case "paragraphSpacing":
      return (
        <Slider
          label={t("setting.paragraphSpacing")}
          value={settings.paragraphSpacing}
          min={0}
          max={2}
          step={0.1}
          display={`${settings.paragraphSpacing.toFixed(1)}em`}
          onChange={(paragraphSpacing) => onChange({ paragraphSpacing })}
        />
      );
    case "wordSpacing":
      return (
        <Slider
          label={t("setting.wordSpacing")}
          value={settings.wordSpacing}
          min={0}
          max={0.5}
          step={0.05}
          display={`${settings.wordSpacing.toFixed(2)}em`}
          onChange={(wordSpacing) => onChange({ wordSpacing })}
        />
      );
    case "marginX":
      return (
        <Slider
          label={t("setting.marginX")}
          value={settings.marginX}
          min={8}
          max={80}
          step={2}
          display={`${settings.marginX}px`}
          onChange={(marginX) => onChange({ marginX })}
        />
      );
    case "marginY":
      return (
        <Slider
          label={t("setting.marginY")}
          value={settings.marginY}
          min={8}
          max={96}
          step={2}
          display={`${settings.marginY}px`}
          onChange={(marginY) => onChange({ marginY })}
        />
      );
    case "pageWidth":
      return (
        <Slider
          label={t("setting.pageWidth")}
          value={settings.pageWidth}
          min={360}
          max={PAGE_WIDTH_FILL}
          step={40}
          display={pageWidthLabel(settings.pageWidth)}
          onChange={(pageWidth) => onChange({ pageWidth })}
        />
      );
    case "spreadMode":
      return (
        <Segmented
          label={t("setting.pagesShown")}
          value={settings.spreadMode}
          options={[
            { value: "auto", label: t("option.auto") },
            { value: "single", label: t("spread.single") },
            { value: "double", label: t("spread.double") },
          ]}
          onChange={(spreadMode) => onChange({ spreadMode })}
        />
      );
    case "columnWidth":
      return (
        <Slider
          label={t("setting.columnWidth")}
          value={settings.columnWidth}
          min={30}
          max={COLUMN_WIDTH_FULL}
          step={2}
          display={columnWidthLabel(settings.columnWidth)}
          onChange={(columnWidth) => onChange({ columnWidth })}
        />
      );
    case "pageTurn":
      return (
        <Segmented
          label={t("setting.pageTurn")}
          value={settings.pageTurn}
          options={TURNS.map((turn) => ({ ...turn, label: t(turn.label) }))}
          onChange={(pageTurn) => onChange({ pageTurn })}
        />
      );
    case "performance":
      return (
        <Segmented
          label={t("setting.performance")}
          value={settings.performance}
          options={[
            { value: "auto", label: t("option.auto") },
            { value: "smooth", label: t("performance.smooth") },
            { value: "light", label: t("performance.light") },
          ]}
          onChange={(performance) => onChange({ performance })}
        />
      );
  }
}

export function SettingsPanel({
  settings,
  reflow,
  onChange,
}: {
  settings: ReaderSettings;
  reflow: boolean;
  onChange(patch: Partial<ReaderSettings>): void;
}) {
  const t = useT();
  const context = { reflow, view: settings.view };
  const tabs = visibleTabs(context);
  const [stored, setStored] = useState(storedTab);
  const active = resolveTab(stored, tabs);

  const select = (tab: SettingsTab) => {
    setStored(tab);
    rememberTab(tab);
  };

  const change = (patch: Partial<ReaderSettings>) => {
    onChange(patch);
    if (patch.layout === "custom") select("text");
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const target =
      event.key === "ArrowRight"
        ? stepTab(tabs, active, 1)
        : event.key === "ArrowLeft"
          ? stepTab(tabs, active, -1)
          : event.key === "Home"
            ? tabs[0]
            : event.key === "End"
              ? tabs[tabs.length - 1]
              : null;
    if (!target) return;
    event.preventDefault();
    select(target);
    document.getElementById(`pt-settings-tab-${target}`)?.focus();
  };

  return (
    <div className="pt-sheet" role="dialog" aria-label={t("reader.settings")}>
      {pinnedSettings(context).map((name) => (
        <SettingControl key={name} name={name} settings={settings} onChange={onChange} />
      ))}
      <div className="pt-tabs" role="tablist" aria-label={t("settings.groups")} onKeyDown={onKeyDown}>
        {tabs.map((tab) => (
          <button
            key={tab}
            id={`pt-settings-tab-${tab}`}
            className={`pt-tab${tab === active ? " active" : ""}`}
            role="tab"
            aria-selected={tab === active}
            aria-controls="pt-settings-panel"
            tabIndex={tab === active ? 0 : -1}
            onClick={() => select(tab)}
          >
            <SettingsTabIcon tab={tab} />
            <span>{t(TAB_LABELS[tab])}</span>
          </button>
        ))}
      </div>
      <div
        key={active}
        id="pt-settings-panel"
        className="pt-tabpanel"
        role="tabpanel"
        aria-labelledby={`pt-settings-tab-${active}`}
      >
        {tabSettings(active, context).map((name) => (
          <SettingControl key={name} name={name} settings={settings} onChange={change} />
        ))}
        {active === "theme" && (
          <label className="pt-setting pt-language-setting">
            <span className="pt-setting-label">{t("nav.language")}</span>
            <LanguageSelect />
          </label>
        )}
      </div>
      <button
        className="pt-reset"
        onClick={() => onChange(tabResetPatch(active, context, DEFAULT_SETTINGS, settings.layout))}
      >
        {t("settings.reset")}
      </button>
    </div>
  );
}
