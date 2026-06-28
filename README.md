# Billify

Roommate bill automation. Ingests merchant receipts (Gmail + web), classifies each
line item as **personal** / **shared** / **unsure**, and keeps a running split between
you and your roommate. Built on Next.js; the inbox recon is a standalone script.

## Platforms

Blinkit · Swiggy · Zepto · Firstclub · UrbanClub · Pronto · Swish

Each platform is ingested one of two ways, decided by the recon:
- **Gmail-parseable** — the merchant emails an itemized receipt we can parse.
- **Web automation** — no email, or email is amount-only, so we pull the order from the site.

## Inbox recon

Figures out which platforms email itemized receipts vs. amount-only.

1. Get read access to the inbox that receives your receipts (Gmail MCP/OAuth, or IMAP app password).
2. For IMAP: `cp .env.example .env` and fill in `GMAIL_USER` + `GMAIL_APP_PASSWORD`.
3. Run:

```bash
pnpm recon
```

Writes a per-platform verdict to stdout and `recon-results.json`.

## App (ledger UI)

```bash
pnpm dev   # http://localhost:3000
```
