export const INCOTERMS = ["EXW", "FCA", "CPT", "CIP", "DAP", "DPU", "DDP", "FAS", "FOB", "CFR", "CIF"];
export const CURRENCIES = ["VND", "USD", "CNY", "THB"];
export const SEGMENTS = [
  { id: "origin", label: "① Origin" },
  { id: "freight", label: "② Freight" },
  { id: "destination", label: "③ Destination" },
] as const;

export function addDays(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
}
