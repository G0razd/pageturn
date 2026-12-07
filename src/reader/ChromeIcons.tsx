const PATHS = {
  focus:
    "M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12ZM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z",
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
