const PATHS = {
  focus: "M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5",
  fullscreen: "M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5",
  exitFullscreen: "M4 9h5V4M20 9h-5V4M4 15h5v5M20 15h-5v5",
} as const;

export function ChromeIcon({ name }: { name: keyof typeof PATHS }) {
  return (
    <svg className="pt-icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}
