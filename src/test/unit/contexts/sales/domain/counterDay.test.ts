import test from 'node:test';
import assert from 'node:assert/strict';
import { BusinessDay } from '@/contexts/sales/domain/entities/businessDay';
import { CounterDay } from '@/contexts/sales/domain/entities/counterDay';
import { BusinessDayAlreadyReviewedError } from '@/contexts/sales/domain/errors/businessDayAlreadyReviewed.error';
import { BusinessDayClosedError } from '@/contexts/sales/domain/errors/businessDayClosed.error';
import { DuplicatePaymentMethodError } from '@/contexts/sales/domain/errors/duplicatePaymentMethod.error';
import { PaymentsDoNotMatchTotalError } from '@/contexts/sales/domain/errors/paymentsDoNotMatchTotal.error';

const today = '2026-12-10';
const cash = { paymentMethodId: 'cash', code: 'CASH' };
const nequi = { paymentMethodId: 'nequi', code: 'NEQUI' };

test('a split sale keeps one counter day and pools per method', () => {
  const day = CounterDay.open(today).record(
    today,
    [
      { productId: 'A', quantity: 1, unitPriceCents: 700_000 },
      { productId: 'B', quantity: 1, unitPriceCents: 300_000 }
    ],
    [
      { ...cash, amountCents: 600_000 },
      { ...nequi, amountCents: 400_000 }
    ]
  );

  const removedB = day.removeProduct(today, 'B');
  assert.deepEqual(removedB.removed, [{ code: 'CASH', amountCents: 300_000 }]);
  assert.deepEqual(
    removedB.pools.map(pool => [pool.code, pool.amountCents]),
    [
      ['CASH', 300_000],
      ['NEQUI', 400_000]
    ]
  );

  const removedA = day.removeProduct(today, 'A');
  assert.deepEqual(removedA.removed, [
    { code: 'CASH', amountCents: 600_000 },
    { code: 'NEQUI', amountCents: 100_000 }
  ]);
  assert.deepEqual(
    removedA.pools.map(pool => [pool.code, pool.amountCents]),
    [['NEQUI', 300_000]]
  );
});

test('payments must add up to the lines and a method cannot repeat', () => {
  const day = CounterDay.open(today);
  assert.throws(
    () => day.record(today, [{ productId: 'A', quantity: 1, unitPriceCents: 100 }], [{ ...cash, amountCents: 99 }]),
    PaymentsDoNotMatchTotalError
  );
  assert.throws(
    () =>
      day.record(
        today,
        [{ productId: 'A', quantity: 1, unitPriceCents: 100 }],
        [
          { ...cash, amountCents: 50 },
          { ...cash, amountCents: 50 }
        ]
      ),
    DuplicatePaymentMethodError
  );
});

test('a reviewed day rejects changes and a second review', () => {
  const closed = BusinessDay.open(today).review('closing-1', 'user-1', new Date('2026-12-10T18:00:00.000Z'));
  assert.equal(closed.isEditable(today), false);
  assert.equal(closed.isEditable(today, 'closing-1'), true);
  assert.throws(() => closed.review('closing-2', 'user-2', new Date()), BusinessDayAlreadyReviewedError);
  assert.throws(() => CounterDay.open('2026-12-09').removeProduct(today, 'A'), BusinessDayClosedError);
});
