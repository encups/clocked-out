/** Original line icons on a 24-unit grid, square-cut to match the wordmark. */
const PATHS = {
  desk: "M2 9h20M4 9v11M20 9v11M12 9v6h8M15 12h2M7 9V4h6v5",
  arcade: "M5 21V8l3-5h8l3 5v13zM5 13h14M8 8h8M9 17h.01M14 17h2",
  companies: "M3 21V7h8v14M11 21V3h10v18M1 21h22M6 11h2M6 15h2M15 7h2M15 11h2M15 15h2",
  party: "M8 3h8v5l-2 2h-4L8 8zM7 10h10v11H7zM10 14h4M3 21h18",
  file: "M4 3h16v18H4zM9 3v3h6V3M9 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0M7 18h10",
  store: "M3 9l2-6h14l2 6M3 9h18M5 9v12h14V9M9 21v-6h6v6",
  memo: "M4 4h16v13H9l-5 4zM8 9h8M8 13h5",
  pto: "M3 6h18v12H3zM9 6v2M9 11v2M9 16v2M13 10h5M13 14h3",
  star: "M12 3l2.7 6 6.3.6-4.8 4.2 1.5 6.4L12 16.8 6.3 20.200 7.800 13.800 3 9.600 9.300 9z",
  arrow: "M4 12h15M13 6l6 6-6 6",
  close: "M5 5l14 14M19 5L5 19",
  pause: "M8 5v14M16 5v14",
  play: "M7 4l12 8-12 8z",
  lock: "M5 11h14v10H5zM8 11V7l2-3h4l2 3v4",
  check: "M4 12l6 6L20 6",
} as const;
export type IconName = keyof typeof PATHS;

export function Icon({ name, className = "size-6", filled = false }: { name: IconName; className?: string; filled?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill={filled ? "currentColor" : "none"} stroke="currentColor"
      strokeWidth="2.2" strokeLinejoin="miter" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}
