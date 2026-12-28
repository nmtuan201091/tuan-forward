import { readLang } from "./lang";
import { t } from "./i18n";

/** 4820 (triệu VNĐ) → "4,82 Tỷ"; 86.5 → "86,5 Tr". */
export function formatMoneyM(value: number, maxFractionDigits = 2): string {
  const locale = readLang() === "en" ? "en-US" : "vi-VN";
  if (!Number.isFinite(value)) return "—";
  if (Math.abs(value) >= 1000) {
    return `${new Intl.NumberFormat(locale, { maximumFractionDigits: maxFractionDigits }).format(value / 1000)} ${t("Tỷ", "B")}`;
  }
  return `${new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(value)} ${t("Tr", "M")}`;
}

/** "10/12/2026 12:00" → số phút trong ngày (720). Trả null nếu không parse được. */
export function cutoffMinutes(value: string): number | null {
  const m = value.match(/\s(\d{1,2}):(\d{2})$/);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (!Number.isFinite(h) || !Number.isFinite(min)) return null;
  return h * 60 + min;
}

/** 101500000 → "101.500.000 ₫". */
export function formatVnd(value: number): string {
  const locale = readLang() === "en" ? "en-US" : "vi-VN";
  if (!Number.isFinite(value)) return "—";
  return `${new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(value)} ₫`;
}
