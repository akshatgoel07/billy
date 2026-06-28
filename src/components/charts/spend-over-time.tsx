"use client";

import { PLATFORMS } from "@/lib/platforms";
import { formatAxisDate, inrCompact } from "@/lib/format";
import type { DailyRow } from "@/lib/aggregations";

const W = 1000;
const H = 280;
const PAD = { t: 14, b: 8, l: 0, r: 0 };

export function SpendOverTime({ data }: { data: DailyRow[] }) {
  const points = data.map((d) => ({
    date: String(d.date),
    total: PLATFORMS.reduce((s, p) => s + (Number(d[p]) || 0), 0),
  }));
  const n = points.length;
  const max = Math.max(1, ...points.map((p) => p.total));
  const x = (i: number) => (n <= 1 ? 0 : (i / (n - 1)) * W);
  const y = (v: number) => PAD.t + (1 - v / max) * (H - PAD.t - PAD.b);

  const line = points.map((p, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(p.total).toFixed(1)}`).join(" ");
  const area = n ? `${line} L${x(n - 1).toFixed(1)},${H} L0,${H} Z` : "";

  const labelIdx = n > 1 ? [0, Math.floor(n / 4), Math.floor(n / 2), Math.floor((3 * n) / 4), n - 1] : [0];

  return (
    <div className="flex h-full w-full gap-3">
      <div className="flex w-10 shrink-0 flex-col justify-between py-1 text-right font-mono text-[10px] tabular-nums text-muted-foreground">
        <span>{inrCompact(max)}</span>
        <span>{inrCompact(max / 2)}</span>
        <span>₹0</span>
      </div>
      <div className="flex min-w-0 flex-1 flex-col">
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="h-[280px] w-full">
          <defs>
            <linearGradient id="spend-area" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--color-chart-2)" stopOpacity="0.28" />
              <stop offset="100%" stopColor="var(--color-chart-2)" stopOpacity="0" />
            </linearGradient>
          </defs>
          {[0.25, 0.5, 0.75].map((f) => (
            <line
              key={f}
              x1="0"
              x2={W}
              y1={PAD.t + f * (H - PAD.t - PAD.b)}
              y2={PAD.t + f * (H - PAD.t - PAD.b)}
              stroke="var(--color-border)"
              strokeWidth="1"
              vectorEffect="non-scaling-stroke"
            />
          ))}
          {area && <path d={area} fill="url(#spend-area)" />}
          {line && (
            <path d={line} fill="none" stroke="var(--color-chart-2)" strokeWidth="2" vectorEffect="non-scaling-stroke" />
          )}
        </svg>
        <div className="mt-1 flex justify-between font-mono text-[10px] tabular-nums text-muted-foreground">
          {labelIdx.map((i) => (
            <span key={i}>{points[i] ? formatAxisDate(points[i].date) : ""}</span>
          ))}
        </div>
      </div>
    </div>
  );
}
