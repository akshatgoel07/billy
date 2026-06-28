import type { Txn } from "./types";

const titleCase = (s: string): string =>
  s.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());

// First match wins — order matters.
const MERCHANT_RULES: { test: RegExp; name: string }[] = [
  { test: /swiggy\s*instamart|instamart/, name: "Swiggy Instamart" },
  { test: /swiggy/, name: "Swiggy" }, // CAS*Swiggy, PYU*Swiggy Food, SWIGGY LIMITED
  { test: /blinkit|grofers/, name: "Blinkit" }, // BLINKIT, blinkit.rzp@hdfcbank
  { test: /zepto/, name: "Zepto" }, // ZEPTO MARKETPLACE…, PHP*Zepto, zepto.payu@…
  { test: /urbanclap|urban\s*c(o|lub|ompany)/, name: "Urban Company" }, // URBANCLAP TECHNOLOGIES
  { test: /firstclub|first\s*club/, name: "Firstclub" }, // cf.firstclub@…
  { test: /pronto/, name: "Pronto" }, // CAS*Pronto, paytm-…@ptybl
  { test: /swish|munchmart/, name: "Swish" }, // SWISH, munchmarttechnologies.payu@…
];

// Clean display name — never render raw merchant/vpa strings.
export function displayName(t: Txn): string {
  // swiggy_email rows carry the real restaurant — use it directly
  if (t.restaurant) return t.restaurant;
  const hay = `${t.merchant ?? ""} ${t.vpa ?? ""}`.toLowerCase();
  for (const r of MERCHANT_RULES) if (r.test.test(hay)) return r.name;
  return titleCase(t.merchant ?? t.platform); // safe fallback, never raw caps/VPA
}
