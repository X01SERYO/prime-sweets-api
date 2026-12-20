import { PriceList } from '@/contexts/sales/domain/priceList';

export function isRetailQuantity(quantity: number): boolean {
  return Number.isInteger(quantity) && quantity >= 1;
}

export function isWholesaleQuantity(quantity: number): boolean {
  if (!Number.isFinite(quantity) || quantity <= 0) {
    return false;
  }
  const thousandths = Math.round(quantity * 1000);
  return Math.abs(quantity * 1000 - thousandths) < 1e-6;
}

export function isCounterQuantity(quantity: number, priceList: PriceList): boolean {
  return priceList === 'WHOLESALE' ? isWholesaleQuantity(quantity) : isRetailQuantity(quantity);
}

export function toCents(amount: number): number {
  return Math.round(amount * 100);
}

export function fromCents(amountCents: number): number {
  return amountCents / 100;
}
