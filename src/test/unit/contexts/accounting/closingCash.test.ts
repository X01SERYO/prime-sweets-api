import test from 'node:test';
import assert from 'node:assert/strict';
import { ClosingCash } from '@/contexts/accounting/domain/entities/closingCash';
import { InvalidCashAmountError } from '@/contexts/accounting/domain/errors/invalidCashAmount.error';

test('the till example gives a difference of -2000 and a balance of 118000', () => {
  const cash = ClosingCash.create('closing-1', 50_000, 218_000, 100_000);
  assert.deepEqual(cash.toPrimitives(20_000_000, 3_000_000), {
    openingBalance: 50_000,
    countedCash: 218_000,
    savedCash: 100_000,
    difference: -2_000,
    balance: 118_000
  });
});

test('put aside above counted cash is rejected', () => {
  assert.throws(() => ClosingCash.create('closing-1', 0, 1000, 1001), InvalidCashAmountError);
});
