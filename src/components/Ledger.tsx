"use client";

import { useMemo, useState } from "react";
import type { LedgerData, Tag, Txn } from "@/lib/types";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Search } from "lucide-react";

const TAGS: Tag[] = ["personal", "shared", "mixed"];

type PStyle = { badge: string; bar: string; chip: string };
const PLATFORM: Record<string, PStyle> = {
  Blinkit: { badge: "bg-yellow-100 text-yellow-800 border-yellow-200", bar: "bg-yellow-400", chip: "bg-yellow-400/15 text-yellow-700" },
  Swiggy: { badge: "bg-orange-100 text-orange-800 border-orange-200", bar: "bg-orange-500", chip: "bg-orange-500/15 text-orange-700" },
  Zepto: { badge: "bg-purple-100 text-purple-800 border-purple-200", bar: "bg-purple-500", chip: "bg-purple-500/15 text-purple-700" },
  Pronto: { badge: "bg-sky-100 text-sky-800 border-sky-200", bar: "bg-sky-500", chip: "bg-sky-500/15 text-sky-700" },
  Swish: { badge: "bg-pink-100 text-pink-800 border-pink-200", bar: "bg-pink-500", chip: "bg-pink-500/15 text-pink-700" },
  Firstclub: { badge: "bg-emerald-100 text-emerald-800 border-emerald-200", bar: "bg-emerald-500", chip: "bg-emerald-500/15 text-emerald-700" },
  UrbanClub: { badge: "bg-indigo-100 text-indigo-800 border-indigo-200", bar: "bg-indigo-500", chip: "bg-indigo-500/15 text-indigo-700" },
};
const ps = (p: string): PStyle => PLATFORM[p] ?? { badge: "bg-slate-100 text-slate-700 border-slate-200", bar: "bg-slate-400", chip: "bg-slate-400/15 text-slate-700" };

const TAG_ACTIVE: Record<Tag, string> = {
  personal: "bg-blue-600 text-white",
  shared: "bg-green-600 text-white",
  mixed: "bg-amber-500 text-white",
  untagged: "",
};

const inr = (n: number) => "₹" + new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(Math.round(n));
const inr2 = (n: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 }).format(n);
const monthLabel = (m: string) => new Date(m + "-01").toLocaleDateString("en-IN", { month: "short", year: "numeric" });

export default function Ledger({ data }: { data: LedgerData }) {
  const [txns, setTxns] = useState<Txn[]>(data.transactions);
  const [platform, setPlatform] = useState<string | null>(null);
  const [tagFilter, setTagFilter] = useState<Tag | "all">("all");
  const [month, setMonth] = useState<string>("all");
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  const months = useMemo(
    () => [...new Set(txns.map((t) => (t.date || "").slice(0, 7)).filter(Boolean))].sort().reverse(),
    [txns]
  );

  const platformTotals = useMemo(() => {
    const m: Record<string, { n: number; sum: number }> = {};
    for (const t of txns) {
      m[t.platform] ||= { n: 0, sum: 0 };
      m[t.platform].n++;
      m[t.platform].sum += t.amount;
    }
    return Object.entries(m).sort((a, b) => b[1].sum - a[1].sum);
  }, [txns]);

  const filtered = useMemo(
    () =>
      txns.filter((t) => {
        if (platform && t.platform !== platform) return false;
        if (tagFilter !== "all" && t.tag !== tagFilter) return false;
        if (month !== "all" && (t.date || "").slice(0, 7) !== month) return false;
        if (query) {
          const q = query.toLowerCase();
          const hay = `${t.platform} ${t.merchant} ${t.restaurant || ""} ${(t.items || []).map((i) => i.name).join(" ")}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      }),
    [txns, platform, tagFilter, month, query]
  );

  const sums = useMemo(() => {
    const s = { total: 0, personal: 0, shared: 0, mixed: 0, untagged: 0 };
    for (const t of filtered) {
      s.total += t.amount;
      s[t.tag] += t.amount;
    }
    return s;
  }, [filtered]);

  async function tag(t: Txn, value: Tag) {
    const next: Tag = t.tag === value ? "untagged" : value;
    setTxns((prev) => prev.map((x) => (x.id === t.id ? { ...x, tag: next } : x)));
    setBusy(t.id);
    try {
      await fetch("/api/tag", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: t.id, tag: next }),
      });
    } finally {
      setBusy(null);
    }
  }

  const grandTotal = txns.reduce((a, t) => a + t.amount, 0) || 1;
  const filtersActive = platform || tagFilter !== "all" || month !== "all" || query;

  return (
    <div className="min-h-screen bg-muted/30">
      {/* Sticky top bar */}
      <div className="sticky top-0 z-20 border-b bg-background/80 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-3">
          <div className="flex items-center gap-2.5">
            <span className="flex size-8 items-center justify-center rounded-xl bg-foreground text-sm font-black text-background">B</span>
            <div className="leading-tight">
              <div className="font-semibold">Billify</div>
              <div className="text-[11px] text-muted-foreground">roommate spend</div>
            </div>
          </div>
          <div className="text-right">
            <div className="text-[10px] font-medium uppercase tracking-widest text-muted-foreground">Total spend</div>
            <div className="text-2xl font-bold leading-none tabular-nums">{inr(grandTotal)}</div>
          </div>
        </div>
      </div>

      <main className="mx-auto max-w-6xl px-5 py-7">
        {/* Spend breakdown bar */}
        <section className="mb-7">
          <div className="mb-2 flex items-end justify-between">
            <p className="text-sm text-muted-foreground">
              {txns.length} transactions across {platformTotals.length} platforms
              {data.generatedAt && <> · synced {new Date(data.generatedAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</>}
            </p>
          </div>
          <div className="flex h-3 w-full overflow-hidden rounded-full bg-muted ring-1 ring-border">
            {platformTotals.map(([p, v]) => (
              <button
                key={p}
                onClick={() => setPlatform(platform === p ? null : p)}
                className={`${ps(p).bar} transition-opacity hover:opacity-80 ${platform && platform !== p ? "opacity-30" : ""}`}
                style={{ width: `${(v.sum / grandTotal) * 100}%` }}
                title={`${p} · ${inr2(v.sum)}`}
              />
            ))}
          </div>
          <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1">
            {platformTotals.map(([p, v]) => (
              <div key={p} className="flex items-center gap-1.5 text-xs">
                <span className={`size-2.5 rounded-full ${ps(p).bar}`} />
                <span className="font-medium">{p}</span>
                <span className="text-muted-foreground tabular-nums">{((v.sum / grandTotal) * 100).toFixed(0)}%</span>
              </div>
            ))}
          </div>
        </section>

        {/* Platform cards */}
        <section className="mb-7 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7">
          {platformTotals.map(([p, v]) => {
            const active = platform === p;
            const pct = (v.sum / grandTotal) * 100;
            return (
              <Card
                key={p}
                onClick={() => setPlatform(active ? null : p)}
                className={`cursor-pointer gap-0 rounded-2xl py-0 transition hover:shadow-md ${
                  active ? "border-foreground/40 shadow-md ring-2 ring-foreground/10" : "hover:-translate-y-0.5"
                }`}
              >
                <CardContent className="p-3.5">
                  <div className="mb-2.5 flex items-center gap-2">
                    <span className={`flex size-7 items-center justify-center rounded-full text-xs font-bold ${ps(p).chip}`}>{p[0]}</span>
                    <span className="text-sm font-medium">{p}</span>
                  </div>
                  <div className="text-xl font-bold tabular-nums">{inr(v.sum)}</div>
                  <div className="mt-0.5 flex items-center justify-between text-xs text-muted-foreground">
                    <span>{v.n} txns</span>
                    <span className="tabular-nums">{pct.toFixed(0)}%</span>
                  </div>
                  <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-muted">
                    <div className={`h-full rounded-full ${ps(p).bar}`} style={{ width: `${pct}%` }} />
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </section>

        {/* Filters */}
        <section className="mb-4 flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search merchant or item…"
              className="w-60 bg-card pl-8"
            />
          </div>
          <Select value={month} onValueChange={(v) => setMonth(v as string)}>
            <SelectTrigger className="w-40 bg-card">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All months</SelectItem>
              {months.map((m) => (
                <SelectItem key={m} value={m}>
                  {monthLabel(m)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <div className="flex flex-wrap gap-1">
            {(["all", "untagged", "personal", "shared", "mixed"] as const).map((t) => (
              <Button
                key={t}
                size="sm"
                variant={tagFilter === t ? "default" : "outline"}
                className="h-8 rounded-full capitalize"
                onClick={() => setTagFilter(t)}
              >
                {t}
              </Button>
            ))}
          </div>
          {filtersActive && (
            <Button
              variant="ghost"
              size="sm"
              className="h-8 text-muted-foreground"
              onClick={() => {
                setPlatform(null);
                setTagFilter("all");
                setMonth("all");
                setQuery("");
              }}
            >
              Clear
            </Button>
          )}
        </section>

        {/* Live totals */}
        <section className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          <Stat label="Showing" sub={`${filtered.length} txns`} amount={sums.total} accent="bg-foreground/40" />
          <Stat label="Shared" sub="→ Splitwise" amount={sums.shared} accent="bg-green-500" highlight />
          <Stat label="Personal" sub="yours" amount={sums.personal} accent="bg-blue-500" />
          <Stat label="Mixed" sub="review" amount={sums.mixed} accent="bg-amber-500" />
          <Stat label="Untagged" sub="todo" amount={sums.untagged} accent="bg-zinc-300" />
        </section>

        {/* Table */}
        <Card className="gap-0 overflow-hidden rounded-2xl py-0">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="w-24 pl-4">Date</TableHead>
                <TableHead className="w-28">Platform</TableHead>
                <TableHead>Details</TableHead>
                <TableHead className="text-right">Amount</TableHead>
                <TableHead className="w-32 pr-4 text-center">Tag</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((t) => (
                <TableRow key={t.id} className="group align-top">
                  <TableCell className="whitespace-nowrap py-3 pl-4 text-muted-foreground">
                    {t.date}
                    {t.time && <div className="text-[11px] text-muted-foreground/60">{t.time}</div>}
                  </TableCell>
                  <TableCell className="py-3">
                    <Badge variant="outline" className={ps(t.platform).badge}>
                      {t.platform}
                    </Badge>
                  </TableCell>
                  <TableCell className="py-3">
                    <div className="font-medium">{t.restaurant || t.merchant}</div>
                    {t.items && t.items.length > 0 && (
                      <div className="mt-0.5 text-xs text-muted-foreground">
                        {t.items.map((i) => `${i.name}${i.qty > 1 ? ` ×${i.qty}` : ""}`).join(", ")}
                      </div>
                    )}
                    <div className="mt-1 flex items-center gap-1.5">
                      <span className="text-[11px] text-muted-foreground/70">{t.paymentMethod}</span>
                      {!t.items?.length && t.source.includes("hdfc") && (
                        <span className="rounded bg-muted px-1.5 py-px text-[10px] text-muted-foreground">amount only</span>
                      )}
                    </div>
                  </TableCell>
                  <TableCell className="whitespace-nowrap py-3 text-right text-base font-semibold tabular-nums">{inr(t.amount)}</TableCell>
                  <TableCell className="py-3 pr-4">
                    <div className="inline-flex overflow-hidden rounded-lg border">
                      {TAGS.map((tg, i) => (
                        <button
                          key={tg}
                          type="button"
                          disabled={busy === t.id}
                          onClick={() => tag(t, tg)}
                          title={tg}
                          className={`size-7 text-xs font-bold transition ${i > 0 ? "border-l" : ""} ${
                            t.tag === tg ? TAG_ACTIVE[tg] : "bg-card text-muted-foreground hover:bg-muted"
                          }`}
                        >
                          {tg[0].toUpperCase()}
                        </button>
                      ))}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
              {filtered.length === 0 && (
                <TableRow>
                  <TableCell colSpan={5} className="py-12 text-center text-muted-foreground">
                    No transactions match these filters.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </Card>

        <p className="mt-4 text-xs text-muted-foreground">
          <span className="font-semibold">P</span> personal · <span className="font-semibold">S</span> shared ·{" "}
          <span className="font-semibold">M</span> mixed. Tags persist and feed the totals above. Re-run{" "}
          <code className="rounded bg-muted px-1">pnpm ingest</code> to pull new emails — your tags are kept.
        </p>
      </main>
    </div>
  );
}

function Stat({ label, sub, amount, accent, highlight }: { label: string; sub: string; amount: number; accent: string; highlight?: boolean }) {
  return (
    <Card className={`gap-0 overflow-hidden rounded-2xl py-0 ${highlight ? "ring-1 ring-green-500/30" : ""}`}>
      <CardContent className="flex items-center gap-3 px-4 py-3">
        <span className={`h-9 w-1 rounded-full ${accent}`} />
        <div>
          <div className="text-xs text-muted-foreground">
            {label} <span className="text-muted-foreground/60">· {sub}</span>
          </div>
          <div className="text-lg font-bold tabular-nums">{inr(amount)}</div>
        </div>
      </CardContent>
    </Card>
  );
}
