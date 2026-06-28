"use client";

import { useMemo, useState } from "react";
import { parse, format } from "date-fns";
import type { DateRange } from "react-day-picker";
import type { LedgerData } from "@/lib/types";
import {
  SidebarProvider,
  SidebarInset,
  SidebarTrigger,
} from "@/components/ui/sidebar";
import { Separator } from "@/components/ui/separator";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { SpendOverTime } from "@/components/charts/spend-over-time";
import { BreakdownDonut } from "@/components/charts/breakdown-donut";
import { PlatformBar } from "@/components/charts/platform-bar";
import { AppSidebar } from "@/components/dashboard/app-sidebar";
import { KpiRow } from "@/components/dashboard/kpi-row";
import { TransactionsList } from "@/components/dashboard/transactions-list";
import { DateRangeFilter } from "@/components/dashboard/date-range-filter";
import { RefreshButton } from "@/components/dashboard/refresh-button";
import {
  byPlatform,
  dateBounds,
  filterByRange,
  pivotDaily,
  previousRange,
  summary,
} from "@/lib/aggregations";
import { formatUpdated } from "@/lib/format";

const iso = (d?: Date) => (d ? format(d, "yyyy-MM-dd") : undefined);

export function DashboardClient({ initial }: { initial: LedgerData }) {
  const [ledger, setLedger] = useState<LedgerData>(initial);
  const bounds = useMemo(() => dateBounds(ledger.transactions), [ledger]);
  const [range, setRange] = useState<DateRange | undefined>(() => ({
    from: bounds.min ? parse(bounds.min, "yyyy-MM-dd", new Date()) : undefined,
    to: bounds.max ? parse(bounds.max, "yyyy-MM-dd", new Date()) : undefined,
  }));

  const fromISO = iso(range?.from);
  const toISO = iso(range?.to);

  const filtered = useMemo(
    () => filterByRange(ledger.transactions, fromISO, toISO),
    [ledger, fromISO, toISO],
  );
  const prev = useMemo(() => {
    if (!fromISO || !toISO) return [];
    const pr = previousRange(fromISO, toISO);
    return filterByRange(ledger.transactions, pr.from, pr.to);
  }, [ledger, fromISO, toISO]);
  const daily = useMemo(
    () => (fromISO && toISO ? pivotDaily(filtered, fromISO, toISO) : []),
    [filtered, fromISO, toISO],
  );
  const platforms = useMemo(() => byPlatform(filtered), [filtered]);
  const total = useMemo(() => summary(filtered).total, [filtered]);

  return (
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset>
        <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center gap-2 border-b border-border bg-background/80 px-4 backdrop-blur">
          <SidebarTrigger className="-ml-1" />
          <Separator orientation="vertical" className="mr-1 h-5" />
          <span className="text-sm font-semibold tracking-tight">Spend Overview</span>
          <div className="ml-auto flex items-center gap-2">
            <span className="hidden text-xs text-muted-foreground md:inline">
              {formatUpdated(ledger.generatedAt)}
            </span>
            <DateRangeFilter value={range} onChange={setRange} bounds={bounds} />
            <RefreshButton onRefreshed={setLedger} />
          </div>
        </header>

        <div className="flex flex-1 flex-col gap-6 p-4 md:p-6">
          <KpiRow txns={filtered} prevTxns={prev} />

          <Card className="rounded-xl">
            <CardHeader>
              <CardTitle className="text-base font-semibold tracking-tight">Spend over time</CardTitle>
              <CardDescription className="text-sm text-muted-foreground">
                Daily spend by platform
              </CardDescription>
            </CardHeader>
            <CardContent className="h-[340px]">
              <SpendOverTime data={daily} />
            </CardContent>
          </Card>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Card className="rounded-xl">
              <CardHeader>
                <CardTitle className="text-base font-semibold tracking-tight">Breakdown</CardTitle>
                <CardDescription className="text-sm text-muted-foreground">
                  Share of spend by platform
                </CardDescription>
              </CardHeader>
              <CardContent>
                <BreakdownDonut data={platforms} total={total} />
              </CardContent>
            </Card>

            <Card className="rounded-xl">
              <CardHeader>
                <CardTitle className="text-base font-semibold tracking-tight">Spend by platform</CardTitle>
                <CardDescription className="text-sm text-muted-foreground">
                  Total per platform, ranked
                </CardDescription>
              </CardHeader>
              <CardContent>
                <PlatformBar data={platforms} />
              </CardContent>
            </Card>
          </div>

          <TransactionsList txns={filtered} />
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}
