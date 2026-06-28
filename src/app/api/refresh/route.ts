import { NextResponse } from "next/server";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { loadLedger } from "@/lib/store";

const run = promisify(execFile);

export const dynamic = "force-dynamic"; // never cache
export const maxDuration = 120; // ingest hits IMAP — allow time

// Re-runs `pnpm ingest` (node --env-file=.env scripts/ingest.mjs), which rewrites
// data/transactions.json and preserves existing tags, then returns the fresh ledger.
export async function POST() {
  try {
    await run("pnpm", ["ingest"], { cwd: process.cwd() });
    return NextResponse.json(await loadLedger());
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "ingest failed" },
      { status: 500 },
    );
  }
}
