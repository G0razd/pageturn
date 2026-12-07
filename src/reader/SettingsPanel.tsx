import type { ReaderSettings, Theme } from "./settings.ts";

const THEMES: { value: Theme; label: string }[] = [
  { value: "light", label: "Paper" },
  { value: "sepia", label: "Sepia" },
  { value: "dark", label: "Night" },
];

const SCALE_STEP = 0.1;

export function SettingsPanel({
  settings,
  reflow,
  onChange,
}: {
  settings: ReaderSettings;
  reflow: boolean;
  onChange(patch: Partial<ReaderSettings>): void;
}) {
  return (
    <div className="pt-settings" role="dialog" aria-label="Reading settings">
      <div className="pt-setting">
        <span className="pt-setting-label">Theme</span>
        <div className="pt-segmented">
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
        <>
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
          <div className="pt-setting">
            <span className="pt-setting-label">Font</span>
            <div className="pt-segmented">
              <button
                className={settings.font === "serif" ? "active" : ""}
                onClick={() => onChange({ font: "serif" })}
                style={{ fontFamily: "Literata, serif" }}
              >
                Serif
              </button>
              <button
                className={settings.font === "sans" ? "active" : ""}
                onClick={() => onChange({ font: "sans" })}
                style={{ fontFamily: "Inter, sans-serif" }}
              >
                Sans
              </button>
            </div>
          </div>
          <div className="pt-setting">
            <span className="pt-setting-label">Line spacing</span>
            <div className="pt-segmented">
              {[1.4, 1.6, 1.85].map((value, index) => (
                <button
                  key={value}
                  className={settings.lineHeight === value ? "active" : ""}
                  onClick={() => onChange({ lineHeight: value })}
                >
                  {["Tight", "Normal", "Airy"][index]}
                </button>
              ))}
            </div>
          </div>
          <label className="pt-setting pt-toggle">
            <span className="pt-setting-label">Justify text</span>
            <input
              type="checkbox"
              checked={settings.justify}
              onChange={(event) => onChange({ justify: event.target.checked })}
            />
          </label>
        </>
      )}
    </div>
  );
}
