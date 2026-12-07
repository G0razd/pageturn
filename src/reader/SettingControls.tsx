import type { CSSProperties, ReactNode } from "react";

export function Segmented<T extends string | number>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { value: T; label: string; className?: string; style?: CSSProperties }[];
  value: T;
  onChange(value: T): void;
}) {
  return (
    <div className="pt-setting">
      <span className="pt-setting-label">{label}</span>
      <div className="pt-segmented pt-segmented-wrap">
        {options.map((option) => (
          <button
            key={option.value}
            className={`${option.className ?? ""}${value === option.value ? " active" : ""}`.trim()}
            style={option.style}
            onClick={() => onChange(option.value)}
            aria-pressed={value === option.value}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function Slider({
  label,
  value,
  min,
  max,
  step,
  display,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  display: string;
  onChange(value: number): void;
}) {
  return (
    <label className="pt-setting pt-slider">
      <span className="pt-setting-label">
        {label}
        <output>{display}</output>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </label>
  );
}

export function Toggle({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange(checked: boolean): void;
}) {
  return (
    <label className="pt-setting pt-toggle">
      <span className="pt-setting-label">{label}</span>
      <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} />
    </label>
  );
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="pt-settings-section">
      <h3>{title}</h3>
      {children}
    </section>
  );
}
