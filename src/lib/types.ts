export type Tag = "untagged" | "personal" | "shared" | "mixed";

export interface Item {
  name: string;
  qty: number;
  price: number;
}

export interface Txn {
  id: string;
  source: string; // hdfc_upi | hdfc_card | swiggy_email | combos
  platform: string;
  merchant: string;
  vpa?: string;
  amount: number;
  date: string | null; // ISO yyyy-mm-dd
  upiRef?: string;
  orderId?: string;
  paymentMethod?: string;
  cardEnding?: string;
  time?: string;
  restaurant?: string;
  items?: Item[];
  subject?: string;
  tag: Tag;
}

export interface LedgerData {
  generatedAt: string;
  platforms: string[];
  transactions: Txn[];
}
