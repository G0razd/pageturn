const ICONS = {
  close: "M6 6l12 12M18 6L6 18",
  back: "M15 5l-7 7 7 7",
  next: "M9 5l7 7-7 7",
  toc: "M4 6h16M4 12h10M4 18h13",
  search: "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4-4",
  book: "M3 5.5C5.5 4.5 8.5 4.5 12 6.5c3.5-2 6.5-2 9-1V19c-2.5-1-5.5-1-9 1-3.5-2-6.5-2-9-1zM12 6.5V20",
  scroll: "M7 3h10v18H7zM10 7h4M10 11h4M10 15h4",
  type: "M4 18L9 6l5 12M5.8 14h6.4M15 18l3-7.5 3 7.5M15.8 16h4.4",
  upload: "M12 16V4M7 9l5-5 5 5M5 20h14",
  fix: "M4 20l4-1L19 8l-3-3L5 16zM14 7l3 3M17 15l1.5 1.5L20 15l-1.5-1.5zM6 4l1 2 2 1-2 1-1 2-1-2-2-1 2-1z",
  edit: "M4 20l4-1L19 8l-3-3L5 16zM14 7l3 3",
  trash: "M5 7h14M10 11v6M14 11v6M7 7l1 13h8l1-13M9 7V4h6v3",
  install: "M12 4v11M7 10l5 5 5-5M5 20h14",
  download: "M12 3v12M7 10l5 5 5-5M4 15v5h16v-5",
  convert: "M4 8h13M13 4l4 4-4 4M20 16H7M11 12l-4 4 4 4",
  share: "M12 15V4M7 9l5-5 5 5M5 14v6h14v-6",
  more: "M5 11a1 1 0 1 0 0 2 1 1 0 0 0 0-2zM12 11a1 1 0 1 0 0 2 1 1 0 0 0 0-2zM19 11a1 1 0 1 0 0 2 1 1 0 0 0 0-2z",
  info: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 11v6M12 7.5v.5",
  globe:
    "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c2.5 2.5 3.5 5.5 3.5 9s-1 6.5-3.5 9c-2.5-2.5-3.5-5.5-3.5-9s1-6.5 3.5-9z",
} as const;

type IconName = keyof typeof ICONS;

export function Icon({ name }: { name: IconName }) {
  return (
    <svg className="pt-icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d={ICONS[name]} />
    </svg>
  );
}
