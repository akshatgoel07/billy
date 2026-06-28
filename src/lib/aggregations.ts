import { eachDayOfInterval, parse, format, compareDesc, differenceInCalendarDays, addDays } from "date-fns";
import type { Txn } from "./types";
import { PLATFORMS } from "./platforms";

const day = (d: string) => parse(d, "yyyy-MM-dd", new Date());
const iso = (d: Date) => format(d, "yyyy-MM-dd");

export interface PlatformTotal {
  platform: string;
  amount: number;
  count: number;
}

export function byPlatform(txns: Txn[]): PlatformTotal[] {
  const m = new Map<string, PlatformTotal>();
  for (const t of txns) {
    const e = m.get(t.platform) ?? { platform: t.platform, amount: 0, count: 0 };
    e.amount += t.amount;
    e.count++;
    m.set(t.platform, e);
  }
  return [...m.values()].sort((a, b) => b.amount - a.amount);
}

export function summary(txns: Txn[]): { total: number; count: number; avg: number } {
  const total = txns.reduce((s, t) => s + t.amount, 0);
  const count = txns.length;
  return { total, count, avg: count ? total / count : 0 };
}

export const topPlatform = (txns: Txn[]): PlatformTotal | null => byPlatform(txns)[0] ?? null;

export type DailyRow = { date: string } & Record<string, number | string>;

// One row per day across [from, to]; missing days filled with 0 so the axis is continuous.
export function pivotDaily(txns: Txn[], from: string, to: string): DailyRow[] {
  if (!from || !to) return [];
  const rows: Record<string, DailyRow> = {};
  for (const d of eachDayOfInterval({ start: day(from), end: day(to) })) {
    const key = iso(d);
    const row: DailyRow = { date: key };
    for (const p of PLATFORMS) row[p] = 0;
    rows[key] = row;
  }
  for (const t of txns) {
    if (!t.date) continue;
    const row = rows[t.date];
    if (row) row[t.platform] = ((row[t.platform] as number) ?? 0) + t.amount;
  }
  return Object.values(rows);
}

export interface DayGroup {
  date: string;
  txns: Txn[];
  subtotal: number;
}

// Buckets newest-day first; within a day newest-time first (UPI rows w/o time sort last).
export function groupByDay(txns: Txn[]): DayGroup[] {
  const m = new Map<string, Txn[]>();
  for (const t of txns) {
    if (!t.date) continue;
    const arr = m.get(t.date) ?? [];
    arr.push(t);
    m.set(t.date, arr);
  }
  const groups: DayGroup[] = [];
  for (const [date, arr] of m) {
    arr.sort((a, b) => (b.time ?? "").localeCompare(a.time ?? ""));
    groups.push({ date, txns: arr, subtotal: arr.reduce((s, t) => s + t.amount, 0) });
  }
  return groups.sort((a, b) => compareDesc(day(a.date), day(b.date)));
}

export function dateBounds(txns: Txn[]): { min: string; max: string } {
  let min = "";
  let max = "";
  for (const t of txns) {
    if (!t.date) continue;
    if (!min || t.date < min) min = t.date;
    if (!max || t.date > max) max = t.date;
  }
  return { min, max };
}

export function filterByRange(txns: Txn[], from?: string, to?: string): Txn[] {
  if (!from || !to) return txns;
  return txns.filter((t) => t.date != null && t.date >= from && t.date <= to);
}

// The equal-length period immediately before [from, to] — for KPI deltas.
export function previousRange(from: string, to: string): { from: string; to: string } {
  const span = differenceInCalendarDays(day(to), day(from)) + 1;
  return { from: iso(addDays(day(from), -span)), to: iso(addDays(day(from), -1)) };
}

// (curr - prev) / prev. null when no baseline.
export function deltaPct(curr: number, prev: number): number | null {
  if (!prev) return null;
  return (curr - prev) / prev;
}
