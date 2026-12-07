import type { PageTurn } from "../perf/policy.ts";
import { COLUMN_WIDTH_FULL, PAGE_WIDTH_FILL } from "./layout.ts";
import { Section, Segmented, Slider, Toggle } from "./SettingControls.tsx";
import type { FontFamily, ReaderSettings, Theme } from "./settings.ts";

const THEMES: { value: Theme; label: string }[] = [
  { value: "light", label: "Paper" },
  { value: "sepia", label: "Sepia" },
  { value: "dark", label: "Night" },
  { value: "black", label: "Black" },
  { value: "contrast", label: "Contrast" },
];

const FONTS: { value: FontFamily; label: string; style: { fontFamily: string } }[] = [
  { value: "serif", label: "Serif", style: { fontFamily: "Literata, serif" } },
  { value: "sans", label: "Sans", style: { fontFamily: "Inter, sans-serif" } },
  { value: "book", label: "Book", style: { fontFamily: "Literata, serif" } },
  {
    value: "dyslexia",
    label: "Dyslexia",
    style: { fontFamily: '"OpenDyslexic", "Comic Sans MS", sans-serif' },
  },
  { value: "mono", label: "Mono", style: { fontFamily: "ui-monospace, Consolas, monospace" } },
  { value: "publisher", label: "Publisher", style: { fontFamily: "inherit" } },
];

const TURNS: { value: PageTurn; label: string }[] = [
  { value: "flip", label: "Flip" },
  { value: "slide", label: "Slide" },
  { value: "none", label: "None" },
];

const SCALE_STEP = 0.1;

const pageWidthLabel = (value: number) => (value >= PAGE_WIDTH_FILL ? "Fill" : `${value}px`);
const columnWidthLabel = (value: number) => (value >= COLUMN_WIDTH_FULL ? "Full" : `${value}em`);

export function SettingsPanel({
  settings,
  reflow,
  onChange,
}: {
  settings: ReaderSettings;
  reflow: boolean;
  onChange(patch: Partial<ReaderSettings>): void;
}) {
  const book = settings.view === "book";
  return (
    <div className="pt-settings" role="dialog" aria-label="Reading settings">
      <div className="pt-setting">
        <span className="pt-setting-label">Theme</span>
        <div className="pt-segmented pt-segmented-wrap">
          {THEMES.map((theme) => (
            <button
              key={theme.value}
              className={`pt-swatch pt-swatch-${theme.value}${settings.theme === theme.value ? " active" : ""}`}
              onClick={() => onChange({ theme: theme.value })}
              aria-pressed={settings.theme === theme.value}
            >
              {theme.label}
            </button>
          ))}
        </div>
      </div>
      {reflow && (
        <Section title="Text">
          <div className="pt-setting">
            <span className="pt-setting-label">Text size</span>
            <div className="pt-stepper">
              <button
                onClick={() => onChange({ scale: Math.max(0.7, +(settings.scale - SCALE_STEP).toFixed(2)) })}
                aria-label="Smaller text"
              >
                A−
              </button>
              <span>{Math.round(settings.scale * 100)}%</span>
              <button
                onClick={() => onChange({ scale: Math.min(2, +(settings.scale + SCALE_STEP).toFixed(2)) })}
                aria-label="Larger text"
              >
                A+
              </button>
            </div>
          </div>
          <Segmented
            label="Font"
            value={settings.font}
            options={FONTS}
            onChange={(font) => onChange({ font })}
          />
          <Segmented
            label="Line spacing"
            value={settings.lineHeight}
            options={[
              { value: 1.4, label: "Tight" },
              { value: 1.6, label: "Normal" },
              { value: 1.85, label: "Airy" },
            ]}
            onChange={(lineHeight) => onChange({ lineHeight })}
          />
          <Slider
            label="Paragraph spacing"
            value={settings.paragraphSpacing}
            min={0}
            max={2}
            step={0.1}
            display={`${settings.paragraphSpacing.toFixed(1)}em`}
            onChange={(paragraphSpacing) => onChange({ paragraphSpacing })}
          />
          <Slider
            label="Word spacing"
            value={settings.wordSpacing}
            min={0}
            max={0.5}
            step={0.05}
            display={`${settings.wordSpacing.toFixed(2)}em`}
            onChange={(wordSpacing) => onChange({ wordSpacing })}
          />
          <Toggle
            label="Justify text"
            checked={settings.justify}
            onChange={(justify) => onChange({ justify })}
          />
          <Toggle
            label="Hyphenation"
            checked={settings.hyphenate}
            onChange={(hyphenate) => onChange({ hyphenate })}
          />
        </Section>
      )}
      <Section title="Page">
        {reflow && (
          <>
            <Slider
              label="Side margins"
              value={settings.marginX}
              min={8}
              max={80}
              step={2}
              display={`${settings.marginX}px`}
              onChange={(marginX) => onChange({ marginX })}
            />
            <Slider
              label="Top and bottom margins"
              value={settings.marginY}
              min={8}
              max={96}
              step={2}
              display={`${settings.marginY}px`}
              onChange={(marginY) => onChange({ marginY })}
            />
          </>
        )}
        {book ? (
          <>
            <Slider
              label="Page width"
              value={settings.pageWidth}
              min={360}
              max={PAGE_WIDTH_FILL}
              step={40}
              display={pageWidthLabel(settings.pageWidth)}
              onChange={(pageWidth) => onChange({ pageWidth })}
            />
            <Segmented
              label="Pages shown"
              value={settings.spreadMode}
              options={[
                { value: "auto", label: "Auto" },
                { value: "single", label: "One page" },
                { value: "double", label: "Two pages" },
              ]}
              onChange={(spreadMode) => onChange({ spreadMode })}
            />
          </>
        ) : (
          <Slider
            label="Column width"
            value={settings.columnWidth}
            min={30}
            max={COLUMN_WIDTH_FULL}
            step={2}
            display={columnWidthLabel(settings.columnWidth)}
            onChange={(columnWidth) => onChange({ columnWidth })}
          />
        )}
      </Section>
      <Section title="Motion">
        {book && (
          <Segmented
            label="Page turn"
            value={settings.pageTurn}
            options={TURNS}
            onChange={(pageTurn) => onChange({ pageTurn })}
          />
        )}
        <Segmented
          label="Performance"
          value={settings.performance}
          options={[
            { value: "auto", label: "Auto" },
            { value: "smooth", label: "Smooth" },
            { value: "light", label: "Light" },
          ]}
          onChange={(performance) => onChange({ performance })}
        />
      </Section>
    </div>
  );
}
