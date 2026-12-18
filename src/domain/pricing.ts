import type { BusinessRules } from './businessRules';

export interface PriceQuote {
  total: number;
  deposit: number;
}

/** ราคารวมคิดตามชั่วโมง มัดจำปัดขึ้นเป็นบาทเต็ม */
export function quotePrice(pricePerHour: number, durationMinutes: number, rules: BusinessRules): PriceQuote {
  const total = Math.round((pricePerHour * durationMinutes) / 60);
  return { total, deposit: Math.ceil(total * rules.depositRate) };
}

export function formatBaht(amount: number): string {
  return `฿${amount.toLocaleString('en-US')}`;
}
