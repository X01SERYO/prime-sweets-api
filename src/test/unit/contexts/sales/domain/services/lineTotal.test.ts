import test from 'node:test';
import assert from 'node:assert/strict';
import { exactLineCents, lineTotalCents, wasRounded } from '@/contexts/sales/domain/services/lineTotal';

test('a decimal quantity goes up to the next hundred unless it ends in 00 or 50', () => {
  const half = (exactPesos: number) => lineTotalCents(Math.round(exactPesos * 200), 0.5) / 100;
  assert.equal(half(1152.2), 1200);
  assert.equal(half(1106), 1200);
  assert.equal(half(1100), 1100);
  assert.equal(half(1150), 1150);
  assert.equal(half(1150.4), 1200);
  assert.equal(half(1100.2), 1200);
  assert.equal(lineTotalCents(7_630_000, 0.25), 1_910_000);
});

test('a whole quantity is never rounded', () => {
  assert.equal(lineTotalCents(110_600, 1), 110_600);
  assert.equal(lineTotalCents(115_220, 3), 345_660);
});

test('the stored total tells an old exact sale from a rounded one', () => {
  const lines = [{ unitPriceCents: 7_630_000, quantity: 0.25 }];
  assert.equal(exactLineCents(7_630_000, 0.25), 1_907_500);
  assert.equal(wasRounded(lines, 1_907_500), false);
  assert.equal(wasRounded(lines, 1_910_000), true);
});
