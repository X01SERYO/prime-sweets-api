import test from 'node:test';
import assert from 'node:assert/strict';
import { DataSource } from 'typeorm';
import { TypeOrmInvoiceNumberAllocator } from '@/contexts/sales/adapters/outbound/persistence/repositories/typeOrmInvoiceNumberAllocator';

test('TypeOrmInvoiceNumberAllocator numbers the Monday of the delivery week', async () => {
  let weekStart = '';
  const dataSource = {
    transaction: async (run: (trx: { query: (sql: string, params: string[]) => Promise<Array<{ current_value: number }>> }) => Promise<unknown>) =>
      run({
        query: async (_sql, params) => {
          weekStart = params[0];
          return [{ current_value: 7 }];
        }
      })
  } as unknown as DataSource;
  const number = await new TypeOrmInvoiceNumberAllocator(dataSource).allocateNext('2026-11-14');
  assert.equal(weekStart, '2026-11-09');
  assert.equal(number, '007');
});
