# Billify

A dark, premium personal-spend dashboard. Billify ingests delivery-app receipts
straight from Gmail and shows where your money goes — built to make splitting
shared costs with a roommate easy.

![Billify dashboard](./public/screenshot.png)

## What it does

- **Gmail ingestion** — parses Swiggy order emails (itemized) and HDFC UPI /
  credit-card alerts into one ledger across Blinkit, Swiggy, Zepto, Pronto,
  Swish, Firstclub and Urban Company.
- **Dashboard** — KPI cards (total spend, orders, avg / order, top platform),
  spend over time, a platform breakdown donut, a ranked platform bar, and a
  day-grouped transaction list with expandable order detail.
- **Date-range filter** and a **refresh** button that re-runs ingestion.
- Clean merchant names and timestamps — no raw `SWIGGY INSTAMART PRIVA` or VPA
  strings ever reach the UI.

## Stack

Next.js 16 (App Router) · React 19 · Tailwind v4 · shadcn/ui · TypeScript.
Transactions live in a local JSON file (`data/transactions.json`) — no database.

## Getting started

```bash
pnpm install
cp .env.example .env   # fill in your Gmail address + app password
pnpm ingest            # pull transactions from Gmail → data/transactions.json
pnpm dev               # http://localhost:3007
```

### Gmail access

Ingestion reads your inbox over IMAP. Set in `.env`:

- `GMAIL_USER` — the inbox that receives your receipts
- `GMAIL_APP_PASSWORD` — a Gmail App Password (requires 2-Step Verification)

`.env` is gitignored — never commit real credentials.

## Scripts

| Command | What it does |
| --- | --- |
| `pnpm dev` | Run the app (port 3007) |
| `pnpm ingest` | Rebuild the ledger from Gmail (keeps your tags) |
| `pnpm recon` | Report which platforms email itemized receipts |
| `pnpm build` | Production build |
