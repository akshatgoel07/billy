// Server-side store. Reads/writes data/transactions.json (written by scripts/ingest.mjs).
// Only import this from server components / route handlers.
import { promises as fs } from "fs";
import path from "path";
import type { LedgerData, Tag } from "./types";

const DATA_FILE = path.join(process.cwd(), "data", "transactions.json");

export async function loadLedger(): Promise<LedgerData> {
  try {
    const raw = await fs.readFile(DATA_FILE, "utf8");
    return JSON.parse(raw) as LedgerData;
  } catch {
    return { generatedAt: "", platforms: [], transactions: [] };
  }
}

export async function setTag(id: string, tag: Tag): Promise<boolean> {
  const data = await loadLedger();
  const t = data.transactions.find((x) => x.id === id);
  if (!t) return false;
  t.tag = tag;
  await fs.writeFile(DATA_FILE, JSON.stringify(data, null, 2));
  return true;
}
