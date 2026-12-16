import { CounterSaleRequiresPaymentError } from '@/contexts/sales/domain/errors/counterSaleRequiresPayment.error';
import { DuplicatePaymentMethodError } from '@/contexts/sales/domain/errors/duplicatePaymentMethod.error';
import { InvalidPaymentAmountError } from '@/contexts/sales/domain/errors/invalidPaymentAmount.error';
import { PaymentsDoNotMatchTotalError } from '@/contexts/sales/domain/errors/paymentsDoNotMatchTotal.error';

export type Pool = {
  paymentMethodId: string;
  code: string;
  amountCents: number;
};

export type RemovedAmount = {
  code: string;
  amountCents: number;
};

export type PaymentInput = {
  paymentMethodId: string;
  code: string;
  amountCents: number;
};

const CASH = 'CASH';

export function assertPayments(totalCents: number, payments: PaymentInput[]): void {
  if (payments.length === 0) {
    throw new CounterSaleRequiresPaymentError();
  }
  const seen = new Set<string>();
  for (const payment of payments) {
    if (!Number.isInteger(payment.amountCents) || payment.amountCents <= 0) {
      throw new InvalidPaymentAmountError();
    }
    if (seen.has(payment.paymentMethodId)) {
      throw new DuplicatePaymentMethodError();
    }
    seen.add(payment.paymentMethodId);
  }
  const paid = payments.reduce((sum, payment) => sum + payment.amountCents, 0);
  if (paid !== totalCents) {
    throw new PaymentsDoNotMatchTotalError();
  }
}

/** Cash pool first, then the other methods in their current order. */
export function reducePools(pools: Pool[], amountCents: number): { pools: Pool[]; removed: RemovedAmount[] } {
  if (!Number.isInteger(amountCents) || amountCents < 0) {
    throw new InvalidPaymentAmountError();
  }
  const ordered = [...pools].sort((left, right) => Number(left.code !== CASH) - Number(right.code !== CASH));
  let remaining = amountCents;
  const removed: RemovedAmount[] = [];
  const next = ordered.map(pool => {
    if (remaining === 0 || pool.amountCents === 0) return pool;
    const taken = Math.min(pool.amountCents, remaining);
    remaining -= taken;
    const existing = removed.find(entry => entry.code === pool.code);
    if (existing) existing.amountCents += taken;
    else removed.push({ code: pool.code, amountCents: taken });
    return { ...pool, amountCents: pool.amountCents - taken };
  });
  if (remaining > 0) {
    throw new PaymentsDoNotMatchTotalError();
  }
  return { pools: next.filter(pool => pool.amountCents > 0), removed };
}

export function addToCashPool(pools: Pool[], cash: { paymentMethodId: string }, amountCents: number): Pool[] {
  if (!Number.isInteger(amountCents) || amountCents < 0) {
    throw new InvalidPaymentAmountError();
  }
  if (amountCents === 0) return pools.map(pool => ({ ...pool }));
  const current = pools.find(pool => pool.code === CASH);
  if (!current) {
    return [...pools.map(pool => ({ ...pool })), { paymentMethodId: cash.paymentMethodId, code: CASH, amountCents }];
  }
  return pools.map(pool =>
    pool.code === CASH ? { ...pool, amountCents: pool.amountCents + amountCents } : { ...pool }
  );
}
