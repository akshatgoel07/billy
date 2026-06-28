import { parse, format, formatDistanceToNow } from "date-fns";

const parseDay = (date: string) => parse(date, "yyyy-MM-dd", new Date());

// "2026-06-24" + "18:09:11" → "24 Jun · 6:09 pm"   (row timestamp)
export function formatTxnDateTime(date: string, time?: string): string {
  const day = format(parseDay(date), "d MMM");
  if (!time) return day; // UPI rows: date only
  return `${day} · ${format(parse(time, "HH:mm:ss", new Date()), "h:mm aaa")}`;
}

// "18:09:11" → "6:09 pm"   (row time cell; "" when absent)
export const formatTime = (time?: string): string =>
  time ? format(parse(time, "HH:mm:ss", new Date()), "h:mm aaa") : "";

// "2026-06-27" → "Friday, 27 Jun"   (day-group header)
export const formatDayHeader = (date: string): string =>
  format(parseDay(date), "EEEE, d MMM");

// "2026-06-24" → "24 Jun"   (chart x-axis / brush)
export const formatAxisDate = (date: string): string =>
  format(parseDay(date), "d MMM");

// range label → "1 Mar – 27 Jun"
export const formatRangeLabel = (from?: string, to?: string): string =>
  from && to ? `${formatAxisDate(from)} – ${formatAxisDate(to)}` : "All time";

// generatedAt → "Updated 5 hours ago"
export const formatUpdated = (iso: string): string =>
  iso ? `Updated ${formatDistanceToNow(new Date(iso), { addSuffix: true })}` : "";

// 26956 → "₹26,956"
const INR = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});
export const inr = (n: number): string => INR.format(Math.round(n));

// 26956 → "₹27k"   (compact, for axis ticks)
export const inrCompact = (n: number): string =>
  n >= 1000 ? `₹${Math.round(n / 1000)}k` : `₹${Math.round(n)}`;
