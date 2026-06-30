// Billify — labels spend mail in Gmail, and regenerates the import filters file.
// In Gmail/IMAP, COPYing a message into a folder ADDS that label; it never moves
// the mail or removes existing labels. So backfill is fully additive & reversible
// (delete the label in Gmail to undo).
//
//   pnpm label:dry     -> preview match counts, NO changes
//   pnpm label         -> create labels + apply them to existing mail
//   pnpm label:filters -> (re)write billify-gmail-filters.xml for future mail
//
// Taxonomy:
//   Spends                         (all bank debit alerts = every spend)
//    ├─ Credit Card / UPI          (payment method)
//    ├─ Ecommerce/<merchant>       (Blinkit, Swiggy, Zomato, Zepto, …)
//    ├─ People                     (person-to-person UPI transfers)
//    ├─ Investments                (Zerodha, Groww, …)
//    ├─ Travel                     (flights, trains, cabs, fuel, hotels)
//    ├─ Shopping                   (Amazon, DMart, Flipkart, …)
//    ├─ Bills & Utilities          (Airtel, ACT, electricity, …)
//    ├─ Dining                     (restaurants/cafes paid directly)
//    ├─ Software & AI              (OpenAI, GitHub, GoDaddy, …)
//    └─ QR & Local                 (unnamed q…@ QR merchants — catch-all)

import { ImapFlow } from "imapflow";
import { simpleParser } from "mailparser";
import { writeFileSync } from "node:fs";

const { GMAIL_USER, GMAIL_APP_PASSWORD } = process.env;
if (!GMAIL_USER || !GMAIL_APP_PASSWORD) {
  console.error("\n❌ Missing creds. Fill GMAIL_USER + GMAIL_APP_PASSWORD in .env\n");
  process.exit(1);
}

const DRY = process.argv.includes("--dry");
const FILTERS_ONLY = process.argv.includes("--filters");

// ---- Keyword-search rules (sender / body token, no body fetch) ----------------
const DEBIT_SEARCH = { from: "hdfcbank", body: "debited" };

// Bank-alert MERCHANT leaves: (from:hdfcbank + body keyword) ∩ debits.
const BANK_RULES = [
  { body: "blinkit",       labels: ["Spends/Ecommerce", "Spends/Ecommerce/Blinkit"] },
  { body: "grofers",       labels: ["Spends/Ecommerce", "Spends/Ecommerce/Blinkit"] },
  { body: "zepto",         labels: ["Spends/Ecommerce", "Spends/Ecommerce/Zepto"] },
  { body: "firstclub",     labels: ["Spends/Ecommerce", "Spends/Ecommerce/Firstclub"] },
  { body: "urbanclap",     labels: ["Spends/Ecommerce", "Spends/Ecommerce/Urban Company"] },
  { body: "urban company", labels: ["Spends/Ecommerce", "Spends/Ecommerce/Urban Company"] },
  { body: "pronto",        labels: ["Spends/Ecommerce", "Spends/Ecommerce/Pronto"] },
  { body: "swish",         labels: ["Spends/Ecommerce", "Spends/Ecommerce/Swish"] },
  { body: "instamart",     labels: ["Spends/Ecommerce", "Spends/Ecommerce/Swiggy Instamart"] },
  { body: "zomato",        labels: ["Spends/Ecommerce", "Spends/Ecommerce/Zomato"] },
];

// Merchant order emails (genuine senders) — already spends; no debit filter.
const MAIL_RULES = [
  { search: { from: "swiggy.in" }, labels: ["Spends", "Spends/Ecommerce", "Spends/Ecommerce/Swiggy"] },
  { search: { from: "zomato" },    labels: ["Spends", "Spends/Ecommerce", "Spends/Ecommerce/Zomato"] },
];

// ---- Parser-classified categories (need the VPA/merchant from the body) --------
// Order matters: first hit wins. ECOM_SKIP keeps platform orders out of these
// broad buckets (they're already covered by the merchant leaves above).
const ECOM_SKIP = ["blinkit", "grofers", "swiggy", "zomato", "eternal", "zepto", "firstclub",
  "urbanclap", "urban company", "urbancompany", "pronto", "swish", "munchmart", "instamart", "dunzo", "bigbasket"];

const CATEGORIES = [
  { label: "Spends/Investments",     kw: ["zerodha", "zerodh", "groww", "upstox", "smallcase", "indmoney", "kuvera", "nippon india", "mutual fund", "angel one", "icicidirect", "billionbrains", "tijori"] },
  { label: "Spends/Software & AI",   kw: ["openai", "anthropic", "claude.ai", "openrouter", "godaddy", "github", "vercel", "netlify", "cloudflare", "digitalocean", "notion", "figma", "canva", "cursor", "google ireland", "google cloud", "adobe", "jetbrains", "replit", "supabase"] },
  { label: "Spends/Travel",          kw: ["indigo", "cleartrip", "makemytrip", "goibibo", "irctc", "redbus", "ixigo", "easemytrip", "yatra", "akbartravels", "air india", "airindia", "vistara", "spicejet", "akasa", "oyo", "airbnb", "booking.com", "agoda", "treebo", "uber", "olacabs", "ola.money", "rapido", "blusmart", "namma yatri", "fastag", "petrol", "fuel", "indianoil", "iocl", "bpcl", "hpcl", "packers", "movers"] },
  { label: "Spends/Shopping",        kw: ["amazon", "flipkart", "myntra", "ajio", "meesho", "nykaa", "tatacliq", "croma", "dmart", "reliance retail", "reliance digital", "decathlon", "ikea", "lenskart", "uniqlo", "pepperfry", "vijay sales"] },
  { label: "Spends/Bills & Utilities", kw: ["airtel", "jio", "vodafone", "bsnl", "atria", "convergence", "bescom", "electricity", "water board", "broadband", "recharge", "postpaid", "tata power", "tatapower", "adani electricity", "billdesk", "mahanagar gas"] },
  { label: "Spends/Dining",          kw: ["restaurant", "cafe", "coffee", "bakers", "bakery", "biryani", "foods", "kitchen", "hotel", "beverage", "barbeque", "darshini", "andal", "eatclub", "eatfit", "faasos", "box8", "behrouz", "dominos", "mcdonald", "pizza", "burger", "sweets", "dhaba", "tiffin", "ice cream"] },
];

// Personal UPI handles (= P2P) vs dynamic-QR prefixes (= unnamed local merchant).
const PERSON_DOMS = ["okhdfcbank", "oksbi", "okaxis", "okicici", "pthdfc", "ptaxis", "ptsbi", "ptyes", "ybl", "paytm", "apl", "axl", "ibl", "fbl", "yapl", "rapl"];
const isQR = (pre) => /^(q\d|paytmqr|bharatpe|qr\d)/i.test(pre);
const isMerchantVpa = (vpa) => /\.(rzp|payu|pa|ibz|pay)/i.test(vpa);

function classify(name, vpa) {
  const hay = `${name} ${vpa}`.toLowerCase();
  if (ECOM_SKIP.some((k) => hay.includes(k))) return null; // owned by merchant leaves
  for (const c of CATEGORIES) if (c.kw.some((k) => hay.includes(k))) return c.label;
  const [pre, dom] = (vpa || "").toLowerCase().split("@");
  if (isQR(pre || "")) return "Spends/QR & Local";
  if (PERSON_DOMS.includes(dom) && !isMerchantVpa(vpa)) return "Spends/People";
  return null;
}

const CATEGORY_LABELS = [...new Set(CATEGORIES.map((c) => c.label)), "Spends/People", "Spends/QR & Local"];
const LABELS = [
  "Spends", "Spends/Credit Card", "Spends/UPI", "Spends/Ecommerce",
  ...BANK_RULES.flatMap((r) => r.labels), ...MAIL_RULES.flatMap((r) => r.labels),
  ...CATEGORY_LABELS,
];
const UNIQUE_LABELS = [...new Set(LABELS)];

// Universal body extractors (HDFC alerts come in ~4 formats).
const stripHtml = (h) => (!h ? "" : h.replace(/<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ").replace(/&nbsp;/gi, " ").replace(/&amp;/gi, "&").replace(/\s+/g, " ").trim());
const NAME_RE = /VPA\s+\S+\s*\(([^)]+)\)/i;
const VPA_RE = /VPA\s+([a-z0-9][a-z0-9.\-_]*@[a-z0-9.\-]+)/i;
const CARD_MERCH_RE = /Credit Card ending \d+\s+towards\s+(.+?)\s+on\s/i;

// ---- Filters XML (single source of truth, shared keyword lists) ----------------
function buildFiltersXml() {
  const esc = (s) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const tok = (k) => (/[^a-z0-9]/i.test(k) ? `"${k}"` : k);
  const orq = (kws) => "(" + kws.map(tok).join(" OR ") + ")";
  const D = 'from:hdfcbank "debited"';
  const F = [
    ["Spends — all",                 `(${D}) OR (from:swiggy.in) OR (from:zomato.com)`, "Spends"],
    ["Spends — UPI",                 `${D} "VPA"`,                                      "Spends/UPI"],
    ["Spends — Credit Card",         `${D} "credit card"`,                              "Spends/Credit Card", "VPA"],
    ["Spends — Ecommerce (all)",     `(${D} (blinkit OR grofers OR zepto OR firstclub OR urbanclap OR "urban company" OR pronto OR swish OR instamart OR zomato)) OR (from:swiggy.in) OR (from:zomato.com)`, "Spends/Ecommerce"],
    ["Spends — Blinkit",             `${D} (blinkit OR grofers)`,                       "Spends/Ecommerce/Blinkit"],
    ["Spends — Zepto",               `${D} zepto`,                                      "Spends/Ecommerce/Zepto"],
    ["Spends — Swiggy Instamart",    `${D} instamart`,                                  "Spends/Ecommerce/Swiggy Instamart"],
    ["Spends — Swiggy",              `from:swiggy.in`,                                  "Spends/Ecommerce/Swiggy", "recruitment"],
    ["Spends — Zomato",              `(${D} zomato) OR (from:zomato.com)`,              "Spends/Ecommerce/Zomato"],
    ["Spends — Urban Company",       `${D} (urbanclap OR "urban company" OR urbancompany)`, "Spends/Ecommerce/Urban Company"],
    ["Spends — Pronto",              `${D} pronto`,                                     "Spends/Ecommerce/Pronto"],
    ["Spends — Firstclub",           `${D} firstclub`,                                  "Spends/Ecommerce/Firstclub"],
    ["Spends — Swish",               `${D} swish`,                                      "Spends/Ecommerce/Swish"],
    // Parser-classified categories, expressed as best-effort keyword filters.
    ...CATEGORIES.map((c) => [`Spends — ${c.label.split("/").pop()}`, `${D} ${orq(c.kw)}`, c.label]),
    // People: tight personal-only UPI handles to limit false positives.
    ["Spends — People (P2P)",        `${D} (okhdfcbank OR oksbi OR okaxis OR okicici OR pthdfc)`, "Spends/People"],
    // NOTE: QR & Local (q…@ prefixes) can't be expressed as a Gmail filter — backfill only.
  ];
  const entries = F.map(([title, q, label, notWord], i) => `  <entry>
    <category term="filter"></category>
    <title>${esc(title)}</title>
    <id>tag:mail.google.com,2008:filter:billify-${i + 1}</id>
    <content></content>
    <apps:property name="hasTheWord" value="${esc(q)}"/>${notWord ? `\n    <apps:property name="doesNotHaveTheWord" value="${esc(notWord)}"/>` : ""}
    <apps:property name="label" value="${esc(label)}"/>
    <apps:property name="shouldArchive" value="false"/>
  </entry>`).join("\n\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns="http://www.w3.org/2005/Atom" xmlns:apps="http://schemas.google.com/apps/2006">
  <title>Billify Spend Filters</title>
  <id>tag:mail.google.com,2008:filters:billify</id>
  <author><name>Billify</name><email>${esc(GMAIL_USER)}</email></author>

${entries}

</feed>
`;
}

function writeFilters() {
  const path = new URL("../billify-gmail-filters.xml", import.meta.url);
  writeFileSync(path, buildFiltersXml());
  console.log(`\n  → wrote billify-gmail-filters.xml (${buildFiltersXml().split("<entry>").length - 1} filters)\n`);
}

// ---- Main ----------------------------------------------------------------------
async function main() {
  if (FILTERS_ONLY) { writeFilters(); return; }

  const client = new ImapFlow({
    host: "imap.gmail.com", port: 993, secure: true,
    auth: { user: GMAIL_USER, pass: GMAIL_APP_PASSWORD }, logger: false,
  });
  console.log(`Connecting as ${GMAIL_USER} ...${DRY ? "  (DRY RUN — no changes)" : ""}`);
  await client.connect();

  if (!DRY) {
    for (const path of UNIQUE_LABELS) {
      try { await client.mailboxCreate(path.split("/")); }
      catch (e) { if (!/alreadyexists/i.test(e.message)) throw e; }
    }
    console.log(`Ensured ${UNIQUE_LABELS.length} labels exist.`);
  }

  const boxes = await client.list();
  const allMail = boxes.find((b) => b.specialUse === "\\All")?.path || "INBOX";
  const lock = await client.getMailboxLock(allMail);

  const totals = {};
  const apply = async (uids, labels) => {
    if (!uids.length || DRY) return;
    for (const dest of labels) {
      await client.messageCopy(uids, dest.split("/"), { uid: true });
      totals[dest] = (totals[dest] || 0) + uids.length;
    }
  };

  try {
    // --- Pass A: keyword search rules ---
    const debit = (await client.search(DEBIT_SEARCH, { uid: true })) || [];
    const debitSet = new Set(debit);
    const interDebit = (hits) => (hits || []).filter((u) => debitSet.has(u));
    console.log(`  ${"all-spends".padEnd(16)} ${String(debit.length).padStart(4)}  ->  Spends`);
    await apply(debit, ["Spends"]);

    const upi = interDebit(await client.search({ from: "hdfcbank", body: "VPA" }, { uid: true }));
    const upiSet = new Set(upi);
    const ccRaw = interDebit(await client.search({ from: "hdfcbank", body: "Credit Card" }, { uid: true }));
    const card = ccRaw.filter((u) => !upiSet.has(u));
    console.log(`  ${"upi".padEnd(16)} ${String(upi.length).padStart(4)}  ->  Spends/UPI`);
    console.log(`  ${"credit-card".padEnd(16)} ${String(card.length).padStart(4)}  ->  Spends/Credit Card`);
    await apply(upi, ["Spends/UPI"]);
    await apply(card, ["Spends/Credit Card"]);

    for (const rule of BANK_RULES) {
      const uids = interDebit(await client.search({ from: "hdfcbank", body: rule.body }, { uid: true }));
      await apply(uids, rule.labels);
    }
    for (const rule of MAIL_RULES) {
      const uids = (await client.search(rule.search, { uid: true })) || [];
      await apply(uids, rule.labels);
    }

    // --- Pass B: parser classification (People / Investments / Travel / …) ---
    const byCat = {}; // label -> uids[]
    for await (const m of client.fetch(debit, { source: true }, { uid: true })) {
      const p = await simpleParser(m.source);
      const t = (p.text && p.text.trim()) || stripHtml(p.html);
      const nm = t.match(NAME_RE);
      const vp = t.match(VPA_RE);
      const cm = /HDFC Bank Credit Card/i.test(t) ? t.match(CARD_MERCH_RE) : null;
      const name = (nm && nm[1].trim()) || (cm && cm[1].trim()) || "";
      const vpa = vp ? vp[1] : "";
      const label = classify(name, vpa);
      if (label) (byCat[label] ||= []).push(m.uid);
    }
    for (const [label, uids] of Object.entries(byCat).sort((a, b) => b[1].length - a[1].length)) {
      console.log(`  ${label.replace("Spends/", "").padEnd(16)} ${String(uids.length).padStart(4)}  ->  ${label}`);
      await apply(uids, [label]);
    }
  } finally {
    lock.release();
    await client.logout();
  }

  console.log("\n" + "=".repeat(52));
  if (DRY) {
    console.log("  DRY RUN complete — nothing was changed.");
  } else {
    console.log("  LABELS APPLIED (copy counts, before Gmail de-dupe):");
    for (const [l, n] of Object.entries(totals).sort((a, b) => b[1] - a[1]))
      console.log(`    ${l.padEnd(36)} ${String(n).padStart(4)}`);
    writeFilters();
  }
  console.log("=".repeat(52) + "\n");
}

main().catch((e) => { console.error("\n❌ Label run failed:", e.message); process.exit(1); });
