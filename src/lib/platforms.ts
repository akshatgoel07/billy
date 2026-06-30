// Single source of truth for platform identity + accent color.
// Colors point at the --chart-1..7 tokens defined in globals.css (.dark).

export const PLATFORMS = [
  "Blinkit",
  "Swiggy",
  "Zepto",
  "Firstclub",
  "UrbanClub",
  "Pronto",
  "Swish",
  "Entertainment",
] as const;

export type Platform = (typeof PLATFORMS)[number];

export const PLATFORM_COLOR: Record<string, string> = {
  Blinkit: "var(--color-chart-1)", // amber
  Swiggy: "var(--color-chart-2)", // orange
  Zepto: "var(--color-chart-3)", // violet
  Firstclub: "var(--color-chart-4)", // cyan
  UrbanClub: "var(--color-chart-5)", // red
  Pronto: "var(--color-chart-6)", // blue
  Swish: "var(--color-chart-7)", // emerald
  Entertainment: "var(--color-chart-8)", // pink — concerts, events, etc.
};

export const platformColor = (p: string): string =>
  PLATFORM_COLOR[p] ?? "var(--color-muted-foreground)";

// Short display labels for tight spots (legend/axis).
export const PLATFORM_LABEL: Record<string, string> = {
  UrbanClub: "Urban Co.",
};
export const platformLabel = (p: string): string => PLATFORM_LABEL[p] ?? p;
