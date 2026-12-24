import test from 'node:test';
import assert from 'node:assert/strict';
import { ClosingCash } from '@/contexts/accounting/domain/entities/closingCash';
import { InvalidCashAmountError } from '@/contexts/accounting/domain/errors/invalidCashAmount.error';

test('the till example gives an error of 98000 and a balance of 118000', () => {
  const cash = ClosingCash.create('closing-1', 50_000, 218_000, 100_000);
  assert.deepEqual(cash.toPrimitives(20_000_000, 3_000_000), {
    openingBalance: 50_000,
    countedCash: 218_000,
    savedCash: 100_000,
    difference: 98_000,
    balance: 118_000
  });
  assert.equal(cash.tillCents(20_000_000, 3_000_000), 12_000_000);
});

test('put aside above counted cash is rejected', () => {
  assert.throws(() => ClosingCash.create('closing-1', 0, 1000, 1001), InvalidCashAmountError);
});

test('put aside can use the previous till plus the counted cash', () => {
  const cash = ClosingCash.create('closing-1', 575_990, 400_500, 426_000);
  assert.equal(cash.savedCents, 42_600_000);
  assert.throws(() => ClosingCash.create('closing-1', 575_990, 400_500, 976_491), InvalidCashAmountError);
});
