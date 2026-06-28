"use client";

import { platformColor, platformLabel } from "@/lib/platforms";
import { inr } from "@/lib/format";
import type { PlatformTotal } from "@/lib/aggregations";

export function BreakdownDonut({ data, total }: { data: PlatformTotal[]; total: number }) {
  let acc = 0;
  const denom = total || 1;
  const stops = data
    .map((d) => {
      const start = (acc / denom) * 360;
      acc += d.amount;
      const end = (acc / denom) * 360;
      return `${platformColor(d.platform)} ${start.toFixed(2)}deg ${end.toFixed(2)}deg`;
    })
    .join(", ");

  return (
    <div className="grid grid-cols-1 items-center gap-5 sm:grid-cols-[176px_1fr]">
      <div
        className="relative mx-auto size-[176px] rounded-full"
        style={{ background: data.length ? `conic-gradient(${stops})` : "var(--color-muted)" }}
      >
        <div className="absolute inset-[28px] flex flex-col items-center justify-center rounded-full bg-card">
          <span className="text-xs text-muted-foreground">Total</span>
          <span className="font-mono text-lg font-semibold tracking-tight tabular-nums">{inr(total)}</span>
        </div>
      </div>

      <ul className="flex flex-col gap-2">
        {data.map((d) => (
          <li key={d.platform} className="flex items-center gap-2 text-sm">
            <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: platformColor(d.platform) }} />
            <span className="font-medium">{platformLabel(d.platform)}</span>
            <span className="ml-auto font-mono tabular-nums">{inr(d.amount)}</span>
            <span className="w-9 text-right font-mono text-xs tabular-nums text-muted-foreground">
              {total ? Math.round((d.amount / total) * 100) : 0}%
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
