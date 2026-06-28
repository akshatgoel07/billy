// Billify — peek at raw email bodies for a sender/keyword.
// Usage: node --env-file=.env scripts/peek.mjs <fromTerm> [bodyTerm] [count]
// Read-only. e.g.  node --env-file=.env scripts/peek.mjs hdfcbank blinkit 3

import { ImapFlow } from "imapflow";
import { simpleParser } from "mailparser";

const { GMAIL_USER, GMAIL_APP_PASSWORD } = process.env;
const [fromTerm, bodyTerm, countArg, lenArg] = process.argv.slice(2);
const count = Number(countArg) || 3;
const maxLen = Number(lenArg) || 800;
if (!fromTerm) { console.error("usage: peek.mjs <fromTerm> [bodyTerm] [count]"); process.exit(1); }

const stripHtml = (h) => !h ? "" : h.replace(/<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ").replace(/&nbsp;/gi, " ").replace(/&amp;/gi, "&").replace(/\s+/g, " ").trim();

const client = new ImapFlow({ host: "imap.gmail.com", port: 993, secure: true, auth: { user: GMAIL_USER, pass: GMAIL_APP_PASSWORD }, logger: false });
await client.connect();
const boxes = await client.list();
const allMail = boxes.find((b) => b.specialUse === "\\All")?.path || "INBOX";
const lock = await client.getMailboxLock(allMail, { readOnly: true });
try {
  const query = bodyTerm ? { from: fromTerm, body: bodyTerm } : { from: fromTerm };
  const uids = (await client.search(query, { uid: true })) || [];
  const latest = [...uids].sort((a, b) => b - a).slice(0, count);
  console.log(`\nfrom~"${fromTerm}"${bodyTerm ? ` body~"${bodyTerm}"` : ""}: ${uids.length} match(es), showing ${latest.length}\n`);
  for (const u of latest) {
    const msg = await client.fetchOne(u, { source: true }, { uid: true });
    const p = await simpleParser(msg.source);
    const text = (p.text && p.text.trim()) || stripHtml(p.html);
    console.log("─".repeat(70));
    console.log("from   :", p.from?.text);
    console.log("date   :", p.date?.toISOString?.().slice(0, 10));
    console.log("subject:", p.subject);
    console.log("len    :", text.length);
    console.log("body   :", text.replace(/\s+/g, " ").slice(0, maxLen));
    console.log();
  }
} finally {
  lock.release();
  await client.logout();
}
