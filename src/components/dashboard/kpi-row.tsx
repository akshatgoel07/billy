"use client";

import type { Txn } from "@/lib/types";
import { summary, topPlatform, deltaPct } from "@/lib/aggregations";
import { inr } from "@/lib/format";
import { platformColor } from "@/lib/platforms";
import { cn } from "@/lib/utils";
import {
  Card,
  CardHeader,
  CardDescription,
  CardContent,
  CardFooter,
} from "@/components/ui/card";

// Lower-is-better for all spend metrics: down (curr<prev) → positive (green), up → negative (red)
function DeltaBadge({ delta }: { delta: number | null }) {
  if (delta === null) {
    return <span className="text-muted-foreground">— vs prev period</span>;
  }
  const pct = Math.round(Math.abs(delta) * 100);
  const isDown = delta < 0; // curr < prev
  return (
    <>
      <span className={cn(isDown ? "text-positive" : "text-negative")}>
        {isDown ? "↓" : "↑"} {pct}%
      </span>{" "}
      <span className="text-muted-foreground">vs prev period</span>
    </>
  );
}

export function KpiRow({ txns, prevTxns }: { txns: Txn[]; prevTxns: Txn[] }) {
  const curr = summary(txns);
  const prev = summary(prevTxns);
  const top = topPlatform(txns);

  const spendDelta = deltaPct(curr.total, prev.total);
  const countDelta = deltaPct(curr.count, prev.count);
  const avgDelta = deltaPct(curr.avg, prev.avg);

  // Compare top platform's amount to the same platform in the previous period
  const prevTopAmount = top
    ? prevTxns
        .filter((t) => t.platform === top.platform)
        .reduce((s, t) => s + t.amount, 0)
    : 0;
  const topDelta = top ? deltaPct(top.amount, prevTopAmount) : null;

  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
      {/* 1 — Total Spend */}
      <Card className="rounded-xl">
        <CardHeader>
          <CardDescription className="text-sm text-muted-foreground">
            Total Spend
          </CardDescription>
        </CardHeader>
        <CardContent>
          <p className="font-mono text-3xl font-semibold tracking-tight tabular-nums">
            {inr(curr.total)}
          </p>
        </CardContent>
        <CardFooter className="text-xs font-medium">
          <DeltaBadge delta={spendDelta} />
        </CardFooter>
      </Card>

      {/* 2 — Total Orders */}
      <Card className="rounded-xl">
        <CardHeader>
          <CardDescription className="text-sm text-muted-foreground">
            Total Orders
          </CardDescription>
        </CardHeader>
        <CardContent>
          <p className="font-mono text-3xl font-semibold tracking-tight tabular-nums">
            {curr.count}
          </p>
        </CardContent>
        <CardFooter className="text-xs font-medium">
          <DeltaBadge delta={countDelta} />
        </CardFooter>
      </Card>

      {/* 3 — Avg / Order */}
      <Card className="rounded-xl">
        <CardHeader>
          <CardDescription className="text-sm text-muted-foreground">
            Avg / Order
          </CardDescription>
        </CardHeader>
        <CardContent>
          <p className="font-mono text-3xl font-semibold tracking-tight tabular-nums">
            {inr(curr.avg)}
          </p>
        </CardContent>
        <CardFooter className="text-xs font-medium">
          <DeltaBadge delta={avgDelta} />
        </CardFooter>
      </Card>

      {/* 4 — Top Platform */}
      <Card className="rounded-xl">
        <CardHeader>
          <CardDescription className="text-sm text-muted-foreground">
            Top Platform
          </CardDescription>
        </CardHeader>
        <CardContent>
          {top ? (
            <div className="flex flex-col gap-1">
              <div className="flex items-center gap-2">
                <span
                  className="size-2 rounded-full shrink-0"
                  style={{ backgroundColor: platformColor(top.platform) }}
                />
                <span className="text-xl font-semibold tracking-tight">
                  {top.platform}
                </span>
              </div>
              <p className="font-mono text-xl font-semibold tracking-tight tabular-nums">
                {inr(top.amount)}
              </p>
            </div>
          ) : (
            <p className="font-mono text-3xl font-semibold tracking-tight tabular-nums text-muted-foreground">
              —
            </p>
          )}
        </CardContent>
        <CardFooter className="text-xs font-medium">
          <DeltaBadge delta={topDelta} />
        </CardFooter>
      </Card>
    </div>
  );
}
