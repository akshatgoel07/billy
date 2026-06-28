import { loadLedger } from "@/lib/store";
import { DashboardClient } from "@/components/dashboard/dashboard-client";

// Always read the latest data file on each request.
export const dynamic = "force-dynamic";

export default async function Home() {
  const data = await loadLedger();

  if (!data.transactions.length) {
    return (
      <main className="mx-auto flex min-h-screen max-w-2xl flex-col items-center justify-center px-4 text-center">
        <h1 className="text-2xl font-semibold tracking-tight">Billify</h1>
        <p className="mt-3 text-sm text-muted-foreground">
          No data yet. Run <code className="rounded bg-muted px-1.5 py-0.5 font-mono">pnpm ingest</code> to pull
          your transactions from Gmail, then refresh.
        </p>
      </main>
    );
  }

  return <DashboardClient initial={data} />;
}
