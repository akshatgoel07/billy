import { loadLedger } from "@/lib/store";
import Ledger from "@/components/Ledger";

// Always read the latest data file on each request.
export const dynamic = "force-dynamic";

export default async function Home() {
  const data = await loadLedger();

  if (!data.transactions.length) {
    return (
      <main className="mx-auto max-w-2xl px-4 py-20 text-center text-slate-600">
        <h1 className="text-2xl font-bold text-slate-900">Billify</h1>
        <p className="mt-3">
          No data yet. Run <code className="rounded bg-slate-100 px-1.5 py-0.5">pnpm ingest</code> to pull your
          transactions from Gmail, then refresh.
        </p>
      </main>
    );
  }

  return <Ledger data={data} />;
}
