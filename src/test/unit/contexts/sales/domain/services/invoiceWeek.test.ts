import test from 'node:test';
import assert from 'node:assert/strict';
import { invoiceWeekStart } from '@/contexts/sales/domain/services/invoiceWeek';

test('invoice week starts on Monday and includes Sunday', () => {
  assert.equal(invoiceWeekStart('2026-11-09'), '2026-11-09');
  assert.equal(invoiceWeekStart('2026-11-14'), '2026-11-09');
  assert.equal(invoiceWeekStart('2026-11-15'), '2026-11-09');
  assert.equal(invoiceWeekStart('2026-11-16'), '2026-11-16');
});
