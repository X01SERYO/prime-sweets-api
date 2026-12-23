/** This file works in cents: 1 peso = 100 cents. */
const CENTS_PER_PESO = 100;
/** 100 pesos = 10_000 cents. A decimal line rounds up to this step. */
const HUNDRED_PESOS = 100 * CENTS_PER_PESO;
/** 50 pesos = 5_000 cents. A value that ends in 50 pesos is left as it is. */
const FIFTY_PESOS = 50 * CENTS_PER_PESO;

type PricedLine = { unitPriceCents: number; quantity: number };

function toThousandths(quantity: number): number {
  return Math.round(quantity * 1000);
}

export function exactLineCents(unitPriceCents: number, quantity: number): number {
  return Math.round((unitPriceCents * toThousandths(quantity)) / 1000);
}

/** A decimal quantity goes up to the next hundred pesos unless it ends in 00 or 50. */
export function lineTotalCents(unitPriceCents: number, quantity: number): number {
  const exact = exactLineCents(unitPriceCents, quantity);
  if (toThousandths(quantity) % 1000 === 0 || exact % FIFTY_PESOS === 0) {
    return exact;
  }
  return Math.ceil(exact / HUNDRED_PESOS) * HUNDRED_PESOS;
}

/** Sales recorded before the rounding rule keep their exact value: their stored total tells them apart. */
export function wasRounded(lines: PricedLine[], storedTotalCents: number): boolean {
  return lines.reduce((sum, line) => sum + lineTotalCents(line.unitPriceCents, line.quantity), 0) === storedTotalCents;
}
