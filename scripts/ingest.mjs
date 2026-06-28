// Billify — Gmail ingest
// ------------------------------------------------------------
// Builds the transaction ledger from Gmail:
//   • HDFC UPI alerts   -> Rs.X ... towards VPA xyz (Merchant) ... UPI ref   (amount, merchant, date)
//   • HDFC card alerts  -> Rs.X ... Credit Card ... towards MERCHANT on DATE  (amount, merchant, date)
//   • Swiggy emails     -> itemized bill (items + total) — ENRICHES the matching bank row
//
// Bank alerts are the canonical amount source (complete, no double-count via UPI ref /
// synthetic key). Swiggy emails attach item detail onto the matching Swiggy row.
//
// Idempotent: re-running re-reads the inbox and preserves any tags you set in the UI.
// Read-only on Gmail. Writes data/transactions.json.  Run:  pnpm ingest

import { ImapFlow } from "imapflow";
import { simpleParser } from "mailparser";
import { readFileSync, writeFileSync, existsSync } from "node:fs";

const { GMAIL_USER, GMAIL_APP_PASSWORD } = process.env;
if (!GMAIL_USER || !GMAIL_APP_PASSWORD) {
  console.error("\n❌ Missing creds. Fill GMAIL_USER + GMAIL_APP_PASSWORD in .env\n");
  process.exit(1);
}

const DATA_PATH = new URL("../data/transactions.json", import.meta.url);

// merchant/VPA string -> platform
const PLATFORM_RULES = [
  { platform: "Blinkit",   match: ["blinkit", "grofers"] },
  { platform: "Swiggy",    match: ["swiggy"] },
  { platform: "Zepto",     match: ["zepto"] },
  { platform: "Firstclub", match: ["firstclub", "first club"] },
  { platform: "UrbanClub", match: ["urbanclap", "urbanclub", "urban company", "urbancompany"] },
  { platform: "Pronto",    match: ["pronto"] },
  { platform: "Swish",     match: ["swish"] },
];
const TARGET = new Set(PLATFORM_RULES.map((r) => r.platform));
const detectPlatform = (s) => {
  const t = (s || "").toLowerCase();
  for (const r of PLATFORM_RULES) if (r.match.some((m) => t.includes(m))) return r.platform;
  return null;
};

const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
const pad = (n) => String(n).padStart(2, "0");
const ddmmyyToISO = (s) => { const [d, m, y] = s.split("-").map(Number); return `${y < 100 ? 2000 + y : y}-${pad(m)}-${pad(d)}`; };
const cardDateToISO = (s) => {
  const m = s.match(/(\d{1,2})\s+(\w{3})\w*,?\s+(\d{4})/);
  if (!m || !MONTHS[m[2].toLowerCase()]) return null;
  return `${m[3]}-${pad(MONTHS[m[2].toLowerCase()])}-${pad(Number(m[1]))}`;
};
const money = (s) => parseFloat(String(s).replace(/,/g, ""));
const decode = (s) => (s || "").replace(/&#39;/g, "'").replace(/&amp;/g, "&").replace(/&quot;|&#34;/g, '"').replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
const dateDiffDays = (a, b) => (!a || !b ? 999 : Math.abs((new Date(a) - new Date(b)) / 86400000));
const stripHtml = (h) => (!h ? "" : h.replace(/<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ").replace(/&nbsp;/gi, " ").replace(/&amp;/gi, "&").replace(/\s+/g, " ").trim());

const UPI_RE  = /Rs\.?\s*([\d,]+\.\d{2})\s+is debited from your account ending (\d+)\s+towards VPA\s+(\S+?)\s*\(([^)]+)\)\s+on\s+(\d{2}-\d{2}-\d{2})\.\s*UPI transaction reference no\.?:?\s*(\d+)/i;
const CARD_RE = /Rs\.?\s*([\d,]+\.\d{2})\s+has been debited from your HDFC Bank Credit Card ending (\d+)\s+towards\s+(.+?)\s+on\s+(\d{1,2}\s+\w{3,9},?\s+\d{4})\s+at\s+([\d:]+)/i;

function parseSwiggy(text, date) {
  const orderId = (text.match(/Order ID:\s*(\d+)/i) || [])[1] || null;
  const paid = text.match(/Paid Via\s+(.+?)\s+₹\s?([\d,]+\.?\d*)/i);
  const total = paid ? money(paid[2]) : null;
  const method = paid ? paid[1].trim() : null;
  // Restaurant: text after "ORDER JOURNEY", stopped before the address (a digit or address word).
  const restM = text.match(/ORDER JOURNEY\s+(.{2,60}?)(?=\s+(?:Shop|No[.: ]|Flat|Ground|Floor|Survey|Plot|Near|Opp|\d))/i)
             || text.match(/ORDER JOURNEY\s+([A-Za-z][A-Za-z0-9 '&.\-]{1,38})/i);
  const restaurant = restM ? decode(restM[1]) : null;
  const items = [];
  let region = text;
  const bd = text.indexOf("BILL DETAILS"), pv = text.indexOf("Paid Via");
  if (bd >= 0 && pv > bd) region = text.slice(bd + "BILL DETAILS".length, pv);
  const itemRe = /([A-Za-z][A-Za-z0-9 &()'/.+\-]*?)\s*[x×]\s?(\d+)\s*₹\s?([\d,]+(?:\.\d+)?)/g;
  let m;
  while ((m = itemRe.exec(region))) items.push({ name: decode(m[1]), qty: Number(m[2]), price: money(m[3]) });
  return { orderId, total, method, restaurant, items };
}

async function main() {
  // Preserve user-set tags from a previous run.
  const existing = new Map();
  if (existsSync(DATA_PATH)) {
    try { for (const t of JSON.parse(readFileSync(DATA_PATH)).transactions || []) existing.set(t.id, t); } catch {}
  }
  const txns = new Map();
  const upsert = (t) => {
    const prev = existing.get(t.id) || txns.get(t.id);
    t.tag = prev?.tag && prev.tag !== "untagged" ? prev.tag : (txns.get(t.id)?.tag || "untagged");
    txns.set(t.id, { ...(txns.get(t.id) || {}), ...t });
  };

  const client = new ImapFlow({ host: "imap.gmail.com", port: 993, secure: true, auth: { user: GMAIL_USER, pass: GMAIL_APP_PASSWORD }, logger: false });
  console.log(`Connecting as ${GMAIL_USER} ...`);
  await client.connect();
  const boxes = await client.list();
  const allMail = boxes.find((b) => b.specialUse === "\\All")?.path || "INBOX";
  const lock = await client.getMailboxLock(allMail, { readOnly: true });

  let upi = 0, card = 0, swiggyMatched = 0, swiggyNew = 0;
  try {
    // ---- 1. Bank alerts (UPI + card) ----
    const terms = [...new Set(PLATFORM_RULES.flatMap((r) => r.match))];
    const bankUids = new Set();
    for (const term of terms) {
      const r = await client.search({ from: "hdfcbank", body: term }, { uid: true });
      if (Array.isArray(r)) r.forEach((u) => bankUids.add(u));
    }
    console.log(`Bank alert candidates: ${bankUids.size} — parsing...`);
    if (bankUids.size) {
      for await (const msg of client.fetch([...bankUids], { source: true }, { uid: true })) {
        const p = await simpleParser(msg.source);
        const text = (p.text && p.text.trim()) || stripHtml(p.html);
        let m = text.match(UPI_RE);
        if (m) {
          const platform = detectPlatform(m[4]) || detectPlatform(m[3]);
          if (platform && TARGET.has(platform)) {
            upsert({ id: "upi_" + m[6], source: "hdfc_upi", platform, merchant: m[4].trim(), vpa: m[3], amount: money(m[1]), date: ddmmyyToISO(m[5]), upiRef: m[6], paymentMethod: "UPI", subject: p.subject || "", items: [] });
            upi++;
          }
          continue;
        }
        m = text.match(CARD_RE);
        if (m) {
          const platform = detectPlatform(m[3]);
          if (platform && TARGET.has(platform)) {
            const iso = cardDateToISO(m[4]);
            const id = `card_${platform}_${m[1].replace(/[,.]/g, "")}_${iso || ""}_${(m[5] || "").replace(/:/g, "")}`;
            upsert({ id, source: "hdfc_card", platform, merchant: m[3].trim(), amount: money(m[1]), date: iso, cardEnding: m[2], time: m[5], paymentMethod: "Credit Card", subject: p.subject || "", items: [] });
            card++;
          }
        }
      }
    }

    // ---- 2. Swiggy emails (item detail) ----
    const swiggyUids = (await client.search({ from: "swiggy.in" }, { uid: true })) || [];
    console.log(`Swiggy email candidates: ${swiggyUids.length} — parsing...`);
    const orders = new Map();
    if (swiggyUids.length) {
      for await (const msg of client.fetch(swiggyUids, { source: true }, { uid: true })) {
        const p = await simpleParser(msg.source);
        const text = (p.text && p.text.trim()) || stripHtml(p.html);
        if (!/BILL DETAILS|Paid Via/i.test(text)) continue;
        const s = parseSwiggy(text, p.date);
        if (s.total == null) continue;
        const o = { ...s, date: p.date ? p.date.toISOString().slice(0, 10) : null, subject: p.subject || "", uid: msg.uid };
        const key = o.orderId || "noid_" + o.uid;
        if (!orders.has(key)) orders.set(key, o); // first (newest) wins
      }
    }

    // ---- 3. Attach Swiggy items onto matching bank rows, else add as own row ----
    for (const o of orders.values()) {
      let matched = null;
      for (const t of txns.values()) {
        if (t.platform !== "Swiggy" || (t.items && t.items.length)) continue;
        if (Math.abs(t.amount - o.total) > 1) continue;
        if (dateDiffDays(t.date, o.date) <= 2) { matched = t; break; }
      }
      if (matched) {
        matched.items = o.items; matched.restaurant = o.restaurant; matched.orderId = o.orderId;
        matched.source = matched.source.includes("swiggy") ? matched.source : matched.source + "+swiggy_email";
        swiggyMatched++;
      } else {
        upsert({ id: "swiggy_" + (o.orderId || o.uid), source: "swiggy_email", platform: "Swiggy", merchant: o.restaurant || "Swiggy", amount: o.total, date: o.date, orderId: o.orderId, restaurant: o.restaurant, items: o.items, paymentMethod: o.method || "", subject: o.subject });
        swiggyNew++;
      }
    }
  } finally {
    lock.release();
    await client.logout();
  }

  const transactions = [...txns.values()].sort((a, b) => (b.date || "").localeCompare(a.date || ""));
  const out = { generatedAt: new Date().toISOString(), platforms: [...TARGET], transactions };
  writeFileSync(DATA_PATH, JSON.stringify(out, null, 2));

  // Summary
  const byPlat = {};
  for (const t of transactions) { (byPlat[t.platform] ||= { n: 0, sum: 0 }); byPlat[t.platform].n++; byPlat[t.platform].sum += t.amount; }
  console.log("\n" + "=".repeat(56) + "\n  BILLIFY INGEST — " + transactions.length + " transactions\n" + "=".repeat(56));
  for (const [pl, v] of Object.entries(byPlat).sort((a, b) => b[1].sum - a[1].sum))
    console.log(`  ${pl.padEnd(11)} ${String(v.n).padStart(4)} txns   ₹${v.sum.toFixed(2)}`);
  const total = transactions.reduce((s, t) => s + t.amount, 0);
  console.log("=".repeat(56) + `\n  TOTAL        ${String(transactions.length).padStart(4)} txns   ₹${total.toFixed(2)}`);
  console.log(`  (UPI rows ${upi}, card rows ${card}, Swiggy enriched ${swiggyMatched}, Swiggy-only ${swiggyNew})`);
  console.log("\n  → wrote data/transactions.json\n");
}

main().catch((e) => { console.error("\n❌ Ingest failed:", e.message); process.exit(1); });
