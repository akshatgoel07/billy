"use client";

import { platformColor, platformLabel } from "@/lib/platforms";
import { inr } from "@/lib/format";
import type { PlatformTotal } from "@/lib/aggregations";

export function PlatformBar({ data }: { data: PlatformTotal[] }) {
  const max = Math.max(1, ...data.map((d) => d.amount));

  return (
    <div className="flex flex-col gap-3.5">
      {data.map((d) => (
        <div key={d.platform} className="flex items-center gap-3 text-sm">
          <span className="w-16 shrink-0 truncate text-muted-foreground">{platformLabel(d.platform)}</span>
          <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full"
              style={{ width: `${(d.amount / max) * 100}%`, backgroundColor: platformColor(d.platform) }}
            />
          </div>
          <span className="w-16 shrink-0 text-right font-mono text-xs font-medium tabular-nums">{inr(d.amount)}</span>
        </div>
      ))}
    </div>
  );
}
