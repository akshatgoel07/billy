// Billify — Gmail platform recon (v2, precise)
// ------------------------------------------------------------
// v1 was too broad: searching the brand name in From/Subject/Body matched
// newsletters, job applications and bank statements that merely MENTION the
// brand. v2 is precise:
//   1. Genuine merchant emails  -> search From: <brand>, then keep only senders
//      whose domain is the real merchant domain (swiggy.in, blinkit.com, ...).
//   2. Itemization              -> parse the actual ORDER email body (subject
//      hints like order/delivered/invoice), not just the newest match.
//   3. Amount-only fallback     -> detect bank/UPI alerts (hdfcbank etc.) whose
//      body mentions the brand — that's the "price but no items" source.
//
// Read-only. Reads creds from env. Run with:  pnpm recon

import { ImapFlow } from "imapflow";
import { simpleParser } from "mailparser";
import { writeFileSync } from "node:fs";

const { GMAIL_USER, GMAIL_APP_PASSWORD } = process.env;
if (!GMAIL_USER || !GMAIL_APP_PASSWORD) {
  console.error("\n❌ Missing creds. Copy .env.example -> .env and fill GMAIL_USER + GMAIL_APP_PASSWORD.\n");
  process.exit(1);
}

// from:    substrings searched in the From header (finds genuine senders)
// merchant: domain fragments that mark a sender as the REAL merchant
const BRANDS = [
  { key: "Blinkit",   from: ["blinkit", "grofers"],                        merchant: ["blinkit.com", "blinkit.in", "grofers.com"] },
  { key: "Swiggy",    from: ["swiggy"],                                    merchant: ["swiggy.in", "swiggy.com"] },
  { key: "Zepto",     from: ["zepto", "zeptonow"],                         merchant: ["zeptonow.com", "zepto.co", "zepto.in"] },
  { key: "Firstclub", from: ["firstclub"],                                 merchant: ["firstclub.in", "firstclub.com", "firstclub"] },
  { key: "UrbanClub", from: ["urbanclub", "urbancompany", "urbanclap"],    merchant: ["urbancompany.com", "urbanclap.com", "urbanclub"] },
  { key: "Pronto",    from: ["pronto"],                                    merchant: ["pronto"] },
  { key: "Swish",     from: ["swish"],                                     merchant: ["swish"] },
];

// Senders that send transaction alerts (price, no items). Add your banks here.
const BANK_SENDERS = ["hdfcbank", "icicibank", "axisbank", "sbicard", "kotak", "paytm", "cred.club", "onecard"];

const ORDER_HINT = /(order|delivered|invoice|receipt|\bbill\b|placed|out for delivery|arriving|your purchase|payment)/i;

const stripHtml = (html) =>
  !html ? "" : html.replace(/<style[\s\S]*?<\/style>/gi, " ")
                   .replace(/<[^>]+>/g, " ")
                   .replace(/&nbsp;/gi, " ")
                   .replace(/&amp;/gi, "&")
                   .replace(/\s+/g, " ")
                   .trim();

function analyzeItemization(text, subject) {
  const t = text || "";
  const rupee = (t.match(/₹\s?\d/g) || []).length;
  const rs    = (t.match(/\bRs\.?\s?\d/gi) || []).length;
  const inr   = (t.match(/\bINR\s?\d/gi) || []).length;
  const priceCount = rupee + rs + inr;
  const qtyMatches = (t.match(/\b(qty|quantity)\b|\b\d+\s?(?:x|×)\s|×\s?\d/gi) || []).length;
  const itemWords  = /(item total|grand total|order summary|bill details|order details|sub ?total|item\(s\))/i.test(t + " " + (subject || ""));
  return { likelyItemized: priceCount >= 3, priceCount, qtyMatches, hasItemWords: itemWords };
}

async function findAllMailPath(client) {
  try {
    const boxes = await client.list();
    const all = boxes.find((b) => b.specialUse === "\\All");
    if (all) return all.path;
  } catch {}
  return "INBOX";
}

async function reconBrand(client, brand) {
  // 1) Genuine sender candidates via From search.
  const uids = new Set();
  for (const term of brand.from) {
    try {
      const r = await client.search({ from: term }, { uid: true });
      if (Array.isArray(r)) r.forEach((u) => uids.add(u));
    } catch {}
  }
  const sorted = [...uids].sort((a, b) => b - a);

  // Envelopes for the most recent matches -> split merchant vs noise.
  const senderCounts = new Map();
  const merchantSenders = new Map();
  const env = new Map();
  const merchantUids = [];
  for await (const m of client.fetch(sorted.slice(0, 60), { envelope: true }, { uid: true })) {
    const e = m.envelope || {};
    const addr = (e.from?.[0]?.address || "").toLowerCase();
    senderCounts.set(addr, (senderCounts.get(addr) || 0) + 1);
    env.set(m.uid, { addr, subject: e.subject || "", date: e.date || null });
    if (brand.merchant.some((d) => addr.includes(d))) {
      merchantSenders.set(addr, (merchantSenders.get(addr) || 0) + 1);
      merchantUids.push(m.uid);
    }
  }

  // 2) Parse the best ORDER email from a genuine merchant sender.
  let evidence = null;
  const ordered = merchantUids.sort((a, b) => b - a);
  const prioritized = [
    ...ordered.filter((u) => ORDER_HINT.test(env.get(u)?.subject || "")),
    ...ordered,
  ];
  const seen = new Set();
  for (const u of prioritized) {
    if (seen.has(u)) continue;
    seen.add(u);
    if (seen.size > 6) break;
    try {
      const msg = await client.fetchOne(u, { source: true }, { uid: true });
      if (!msg?.source) continue;
      const parsed = await simpleParser(msg.source);
      const text = (parsed.text && parsed.text.trim()) || stripHtml(parsed.html);
      const it = analyzeItemization(text, parsed.subject);
      if (!evidence || it.priceCount > evidence.it.priceCount) {
        evidence = {
          subject: parsed.subject || "",
          date: parsed.date || env.get(u)?.date || null,
          from: env.get(u)?.addr,
          it,
          excerpt: text.replace(/\s+/g, " ").slice(0, 600),
        };
      }
      if (it.likelyItemized) break;
    } catch {}
  }

  // 3) Bank/UPI alert fallback (price, no items).
  let bankRefs = 0;
  const bankHits = new Set();
  for (const bs of BANK_SENDERS) {
    for (const term of brand.from) {
      try {
        const r = await client.search({ from: bs, body: term }, { uid: true });
        if (Array.isArray(r) && r.length) { bankRefs += r.length; bankHits.add(bs); }
      } catch {}
    }
  }

  // Verdict.
  let verdict, route;
  if (evidence?.it.likelyItemized) {
    verdict = "✅ ITEMIZED merchant email"; route = "GMAIL PARSER";
  } else if (merchantSenders.size > 0) {
    verdict = "⚠️ merchant emails exist but NOT itemized"; route = "WEB (+ email for trigger)";
  } else if (bankRefs > 0) {
    verdict = "💳 only bank/UPI alerts (amount-only)"; route = "WEB (items) + bank alert (amount)";
  } else {
    verdict = "—  no genuine trace"; route = "WEB / manual";
  }

  return {
    brand: brand.key,
    verdict,
    route,
    merchantSenders: [...merchantSenders.entries()].map(([a, n]) => `${a} (${n})`),
    bankRefs,
    bankSenders: [...bankHits],
    evidence,
    allSendersSample: [...senderCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([a, n]) => `${a} (${n})`),
  };
}

function printReport(results) {
  const line = "=".repeat(74);
  console.log("\n" + line + "\n  BILLIFY — GMAIL PLATFORM RECON (v2)\n" + line);
  for (const r of results) {
    console.log(`\n● ${r.brand}   ${r.verdict}`);
    console.log(`   route          : ${r.route}`);
    console.log(`   merchant sender: ${r.merchantSenders.join(", ") || "(none found)"}`);
    if (r.bankRefs) console.log(`   bank alerts    : ${r.bankRefs} ref(s) via ${r.bankSenders.join(", ")}`);
    if (r.evidence) {
      console.log(`   sample order   : "${r.evidence.subject}"  [${r.evidence.from}]`);
      console.log(`   itemization    : priced-lines=${r.evidence.it.priceCount} qty=${r.evidence.it.qtyMatches} itemWords=${r.evidence.it.hasItemWords}`);
      console.log(`   body excerpt   : ${r.evidence.excerpt.slice(0, 360)}`);
    }
    if (!r.merchantSenders.length) console.log(`   (sample senders that matched the name: ${r.allSendersSample.join(", ") || "none"})`);
  }
  console.log("\n" + line);
  const g = results.filter((r) => r.route === "GMAIL PARSER").map((r) => r.brand);
  const w = results.filter((r) => r.route.startsWith("WEB")).map((r) => r.brand);
  console.log(`  → Gmail parser : ${g.join(", ") || "(none)"}`);
  console.log(`  → Web needed   : ${w.join(", ") || "(none)"}`);
  console.log(line + "\n");
}

async function main() {
  const client = new ImapFlow({
    host: "imap.gmail.com", port: 993, secure: true,
    auth: { user: GMAIL_USER, pass: GMAIL_APP_PASSWORD }, logger: false,
  });
  console.log(`Connecting to imap.gmail.com as ${GMAIL_USER} ...`);
  await client.connect();
  console.log("Connected. ✅");
  const mailbox = await findAllMailPath(client);
  console.log(`Searching mailbox: ${mailbox}\n`);
  const lock = await client.getMailboxLock(mailbox, { readOnly: true });
  const results = [];
  try {
    for (const brand of BRANDS) {
      process.stdout.write(`  scanning ${brand.key} ... `);
      const r = await reconBrand(client, brand);
      console.log(`${r.merchantSenders.length} merchant sender(s), ${r.bankRefs} bank ref(s)`);
      results.push(r);
    }
  } finally {
    lock.release();
    await client.logout();
  }
  printReport(results);
  writeFileSync(new URL("../recon-results.json", import.meta.url), JSON.stringify(results, null, 2));
  console.log("Full results written to recon-results.json\n");
}

main().catch((err) => {
  console.error("\n❌ Recon failed:", err.message);
  if (/auth|invalid credentials|AUTHENTICATIONFAILED/i.test(err.message))
    console.error("   → Use a Gmail *App Password* with 2-Step Verification ON.");
  process.exit(1);
});
