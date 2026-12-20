export type PriceList = 'RETAIL' | 'WHOLESALE';

export function isPriceList(value: string): value is PriceList {
  return value === 'RETAIL' || value === 'WHOLESALE';
}
