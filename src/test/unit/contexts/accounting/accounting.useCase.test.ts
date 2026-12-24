import test from 'node:test';
import assert from 'node:assert/strict';
import { GetRouteAccountingUseCase } from '@/contexts/accounting/application/use-cases/getRouteAccounting/getRouteAccounting.useCase';
import { GetCounterAccountingUseCase } from '@/contexts/accounting/application/use-cases/getCounterAccounting/getCounterAccounting.useCase';
import { RecordClosingCashUseCase } from '@/contexts/accounting/application/use-cases/recordClosingCash/recordClosingCash.useCase';
import { ClosingCash } from '@/contexts/accounting/domain/entities/closingCash';
import { ClosingRecord } from '@/contexts/accounting/application/ports/outbound/closingQuery.port';
import { CounterAccountingDay, RouteAccountingDay } from '@/contexts/accounting/application/ports/outbound/accountingSalesQuery.port';
import { AccountingExpense } from '@/contexts/accounting/application/ports/outbound/counterExpenseQuery.port';
import { AccountingRangeInvalidError } from '@/contexts/accounting/domain/errors/accountingRangeInvalid.error';
import { ClosingNotTrackedError } from '@/contexts/accounting/domain/errors/closingNotTracked.error';
import { ClosingCashAlreadyRecordedError } from '@/contexts/accounting/domain/errors/closingCashAlreadyRecorded.error';
import { PreviousClosingPendingError } from '@/contexts/accounting/domain/errors/previousClosingPending.error';
import { InvalidCashAmountError } from '@/contexts/accounting/domain/errors/invalidCashAmount.error';

test('route accounting groups confirmed sales by delivery date, newest first', async () => {
  const days: RouteAccountingDay[] = [
    { date: '2026-12-22', sold: 1000, profit: 200 },
    { date: '2026-12-20', sold: 500, profit: 50 }
  ];
  const result = await new GetRouteAccountingUseCase({
    routeDays: async () => days,
    counterDays: async () => []
  }).run({ from: '2026-12-01', to: '2026-12-22' });
  assert.deepEqual(result.value?.days.map(day => day.date), ['2026-12-22', '2026-12-20']);
  assert.deepEqual(result.value?.totals, { sold: 1500, profit: 250 });
});

test('an accounting range that starts after it ends is rejected', async () => {
  const result = await new GetRouteAccountingUseCase({
    routeDays: async () => [],
    counterDays: async () => []
  }).run({ from: '2026-12-22', to: '2026-12-01' });
  assert.equal(result.error instanceof AccountingRangeInvalidError, true);
});

function closing(partial: Partial<ClosingRecord> & Pick<ClosingRecord, 'id' | 'closedAt' | 'dates'>): ClosingRecord {
  return {
    closedBy: 'user-1',
    cashTracked: true,
    tillBalance: null,
    ...partial
  };
}

test('counter accounting keeps a closing whole, suggests the previous balance, and hides open days', async () => {
  const older = closing({
    id: 'closing-old',
    closedAt: new Date('2026-11-28T15:00:00.000Z'),
    dates: ['2026-11-28']
  });
  const crossed = closing({
    id: 'closing-cross',
    closedAt: new Date('2026-12-02T15:00:00.000Z'),
    dates: ['2026-12-02', '2026-11-29']
  });
  const late = closing({
    id: 'closing-late',
    closedAt: new Date('2026-12-10T15:00:00.000Z'),
    dates: ['2026-11-27']
  });
  const migrated = closing({
    id: 'closing-old-cash',
    closedAt: new Date('2026-11-20T15:00:00.000Z'),
    cashTracked: false,
    dates: ['2026-11-20']
  });
  const all = [late, crossed, older, migrated];
  const days: CounterAccountingDay[] = [
    { date: '2026-11-29', sold: 1000, profit: 100, cashSold: 1000, byMethod: [{ code: 'CASH', name: 'Efectivo', total: 1000 }] },
    { date: '2026-12-02', sold: 2000, profit: 200, cashSold: 500, byMethod: [{ code: 'NEQUI', name: 'Nequi', total: 1500 }, { code: 'CASH', name: 'Efectivo', total: 500 }] },
    { date: '2026-11-28', sold: 800, profit: 80, cashSold: 800, byMethod: [{ code: 'CASH', name: 'Efectivo', total: 800 }] },
    { date: '2026-11-27', sold: 300, profit: 30, cashSold: 300, byMethod: [{ code: 'CASH', name: 'Efectivo', total: 300 }] },
    { date: '2026-11-20', sold: 11300, profit: 0, cashSold: 11300, byMethod: [{ code: 'CASH', name: 'Efectivo', total: 11300 }] }
  ];
  const expenses: AccountingExpense[] = [
    { id: 'e1', date: '2026-12-02', amount: 30000, invoiceName: 'Aseo', supplierId: 'sup-1', supplier: 'ASEO', reportedToDian: false, countsInTill: true },
    { id: 'e2', date: '2026-12-02', amount: 4000, invoiceName: 'Nota', supplierId: 'sup-2', supplier: 'Mercado', reportedToDian: false, countsInTill: false }
  ];
  const cash = new Map<string, ClosingCash>([
    ['closing-old', ClosingCash.create('closing-old', 0, 218000, 100000)]
  ]);

  const useCase = new GetCounterAccountingUseCase(
    {
      touching: async (from, to) =>
        all.filter(item => item.dates.some(date => date >= from && date <= to)).sort((a, b) => b.closedAt.getTime() - a.closedAt.getTime()),
      findById: async id => all.find(item => item.id === id) ?? null,
      previous: async current =>
        all
          .filter(item => item.closedAt < current.closedAt)
          .sort((a, b) => b.closedAt.getTime() - a.closedAt.getTime())[0] ?? null,
      previousTracked: async current =>
        all
          .filter(item => item.cashTracked && item.closedAt < current.closedAt)
          .sort((a, b) => b.closedAt.getTime() - a.closedAt.getTime())[0] ?? null,
      oldestUnrecordedTracked: async () =>
        all
          .filter(item => item.cashTracked && !cash.has(item.id))
          .sort((a, b) => a.closedAt.getTime() - b.closedAt.getTime())[0] ?? null,
      latest: async () =>
        [...all].sort((a, b) => (b.dates[0] ?? '').localeCompare(a.dates[0] ?? '') || b.closedAt.getTime() - a.closedAt.getTime())[0] ?? null
    },
    {
      routeDays: async () => [],
      counterDays: async dates => days.filter(day => dates.includes(day.date))
    },
    { byDates: async dates => expenses.filter(expense => dates.includes(expense.date)) },
    {
      find: async id => cash.get(id) ?? null,
      findMany: async ids => new Map([...cash].filter(([id]) => ids.includes(id))),
      insert: async () => undefined,
      update: async () => undefined
    },
    { findNames: async () => new Map([['user-1', 'Ana']]) }
  );

  const november = await useCase.run({ from: '2026-11-01', to: '2026-11-30' });
  const december = await useCase.run({ from: '2026-12-01', to: '2026-12-31' });
  const crossedNovember = november.value?.closings.find(item => item.id === 'closing-cross');
  const crossedDecember = december.value?.closings.find(item => item.id === 'closing-cross');
  assert.equal(crossedNovember?.sold, 3000);
  assert.equal(crossedDecember?.sold, 3000);
  assert.deepEqual(crossedDecember?.days.map(day => day.date), ['2026-12-02', '2026-11-29']);
  assert.equal(crossedDecember?.expensesTotal, 30000);
  assert.equal(crossedDecember?.days.find(day => day.date === '2026-12-02')?.expensesTotal, 30000);
  assert.equal(crossedDecember?.days.find(day => day.date === '2026-11-29')?.expensesTotal, 0);
  assert.equal(december.value?.totals.expenses, 30000);
  assert.equal(crossedDecember?.expenses.length, 2);
  assert.equal(crossedDecember?.cashStatus, 'PENDING');
  assert.equal(crossedDecember?.suggestedOpening, 118000);

  const lateRange = await useCase.run({ from: '2026-11-27', to: '2026-12-10' });
  assert.equal(lateRange.value?.closings[0]?.id, 'closing-late');
  assert.equal(lateRange.value?.closings.find(item => item.id === 'closing-late')?.cashStatus, 'BLOCKED');
  assert.equal(december.value?.cashToRecord?.id, 'closing-cross');
  const afterCross = await useCase.run({ from: '2026-12-03', to: '2026-12-10' });
  assert.equal(afterCross.value?.closings.some(item => item.id === 'closing-cross'), false);
  assert.equal(afterCross.value?.cashToRecord?.id, 'closing-cross');
  assert.equal(afterCross.value?.cashToRecord?.cashStatus, 'PENDING');

  const migratedRow = november.value?.closings.find(item => item.id === 'closing-old-cash');
  assert.equal(migratedRow?.cashStatus, 'NOT_TRACKED');
  assert.equal(migratedRow?.sold, 11300);
  assert.equal(november.value?.closings.some(item => item.days.some(day => day.date === '2026-11-26')), false);
});

test('the first tracked closing suggests zero and a corrected opening is stored', async () => {
  const first = closing({
    id: 'closing-1',
    closedAt: new Date('2026-12-22T15:00:00.000Z'),
    dates: ['2026-12-22']
  });
  const cash = new Map<string, ClosingCash>();
  const closings = {
    touching: async () => [first],
    findById: async (id: string) => (id === first.id ? first : null),
    previous: async () => null,
    previousTracked: async () => null,
    oldestUnrecordedTracked: async () => (cash.has(first.id) ? null : first),
    latest: async () => first,
    saveTill: async () => undefined
  };
  const sales = {
    routeDays: async () => [],
    counterDays: async () => [
      { date: '2026-12-22', sold: 200000, profit: 1000, cashSold: 200000, byMethod: [{ code: 'CASH', name: 'Efectivo', total: 200000 }] }
    ]
  };
  const expenses = {
    byDates: async () => [
      { id: 'e1', date: '2026-12-22', amount: 30000, invoiceName: 'Aseo', supplierId: 'sup-1', supplier: 'ASEO', reportedToDian: false, countsInTill: true }
    ]
  };
  const cashRepo = {
    find: async (id: string) => cash.get(id) ?? null,
    findMany: async () => cash,
    insert: async (row: ClosingCash) => {
      cash.set(row.closingId, row);
    },
    update: async (row: ClosingCash) => {
      cash.set(row.closingId, row);
    }
  };

  const pending = await new GetCounterAccountingUseCase(closings, sales, expenses, cashRepo, {
    findNames: async () => new Map()
  }).run({ from: '2026-12-01', to: '2026-12-22' });
  assert.equal(pending.value?.closings[0]?.suggestedOpening, 0);

  let savedTill: number | null = null;
  const tillRepo = {
    saveTill: async (_id: string, tillBalance: number) => {
      savedTill = tillBalance;
    }
  };
  const recorded = await new RecordClosingCashUseCase(closings, cashRepo, sales, expenses, tillRepo).run({
    closingId: 'closing-1',
    openingBalance: 50000,
    countedCash: 218000,
    savedCash: 100000
  });
  assert.equal(recorded.value?.difference, 98000);
  assert.equal(recorded.value?.balance, 118000);
  assert.equal(recorded.value?.openingBalance, 50000);
  assert.equal(savedTill, 120000);

  const again = await new RecordClosingCashUseCase(closings, cashRepo, sales, expenses, closings).run({
    closingId: 'closing-1',
    openingBalance: 0,
    countedCash: 220000,
    savedCash: 100000
  });
  assert.equal(again.error, undefined);
  assert.equal(again.value?.countedCash, 220000);
  assert.equal(again.value?.balance, 120000);
});

test('an older recorded closing cannot change its cash', async () => {
  const older = closing({
    id: 'closing-old',
    closedAt: new Date('2026-12-20T15:00:00.000Z'),
    dates: ['2026-12-20']
  });
  const latest = closing({
    id: 'closing-new',
    closedAt: new Date('2026-12-22T15:00:00.000Z'),
    dates: ['2026-12-22']
  });
  const cash = new Map<string, ClosingCash>([['closing-old', ClosingCash.create('closing-old', 0, 1000, 0)]]);
  const result = await new RecordClosingCashUseCase(
    {
      touching: async () => [older, latest],
      findById: async id => (id === older.id ? older : id === latest.id ? latest : null),
      previous: async () => null,
      previousTracked: async () => null,
      oldestUnrecordedTracked: async () => latest,
      latest: async () => latest
    },
    {
      find: async id => cash.get(id) ?? null,
      findMany: async () => cash,
      insert: async () => undefined,
      update: async () => undefined
    },
    { routeDays: async () => [], counterDays: async () => [] },
    { byDates: async () => [] },
    { saveTill: async () => undefined }
  ).run({ closingId: 'closing-old', openingBalance: 0, countedCash: 2000, savedCash: 0 });
  assert.equal(result.error instanceof ClosingCashAlreadyRecordedError, true);
});

test('cash is rejected on a migrated closing and while an earlier closing is pending', async () => {
  const migrated = closing({
    id: 'migrated',
    closedAt: new Date('2026-11-20T15:00:00.000Z'),
    cashTracked: false,
    dates: ['2026-11-20']
  });
  const earlier = closing({
    id: 'earlier',
    closedAt: new Date('2026-12-01T15:00:00.000Z'),
    dates: ['2026-12-01']
  });
  const later = closing({
    id: 'later',
    closedAt: new Date('2026-12-02T15:00:00.000Z'),
    dates: ['2026-12-02']
  });
  const all = [migrated, earlier, later];
  const record = new RecordClosingCashUseCase(
    {
      touching: async () => all,
      findById: async id => all.find(item => item.id === id) ?? null,
      previous: async current =>
        all.filter(item => item.closedAt < current.closedAt).sort((a, b) => b.closedAt.getTime() - a.closedAt.getTime())[0] ?? null,
      previousTracked: async current =>
        all.filter(item => item.cashTracked && item.closedAt < current.closedAt).sort((a, b) => b.closedAt.getTime() - a.closedAt.getTime())[0] ?? null,
      oldestUnrecordedTracked: async () => earlier,
      latest: async () => later
    },
    {
      find: async () => null,
      findMany: async () => new Map(),
      insert: async () => undefined,
      update: async () => undefined
    },
    { routeDays: async () => [], counterDays: async () => [] },
    { byDates: async () => [] },
    { saveTill: async () => undefined }
  );

  assert.equal((await record.run({ closingId: 'migrated', openingBalance: 0, countedCash: 0, savedCash: 0 })).error instanceof ClosingNotTrackedError, true);
  assert.equal((await record.run({ closingId: 'later', openingBalance: 0, countedCash: 0, savedCash: 0 })).error instanceof PreviousClosingPendingError, true);
  assert.equal((await record.run({ closingId: 'earlier', openingBalance: 0, countedCash: 10, savedCash: 11 })).error instanceof InvalidCashAmountError, true);
});

test('the next closing uses the previous till balance as opening', async () => {
  const previous = closing({
    id: 'closing-21',
    closedAt: new Date('2026-12-21T15:00:00.000Z'),
    cashTracked: false,
    tillBalance: 481600,
    dates: ['2026-12-21']
  });
  const current = closing({
    id: 'closing-22',
    closedAt: new Date('2026-12-22T15:00:00.000Z'),
    dates: ['2026-12-22']
  });
  const cash = new Map<string, ClosingCash>();
  const closings = {
    touching: async () => [current, previous],
    findById: async (id: string) => (id === current.id ? current : id === previous.id ? previous : null),
    previous: async () => previous,
    previousTracked: async () => null,
    oldestUnrecordedTracked: async () => current,
    latest: async () => current,
    saveTill: async () => undefined
  };
  const sales = {
    routeDays: async () => [],
    counterDays: async () => [
      { date: '2026-12-22', sold: 200000, profit: 1000, cashSold: 200000, byMethod: [{ code: 'CASH', name: 'Efectivo', total: 200000 }] }
    ]
  };
  const expenses = { byDates: async () => [] };
  const cashRepo = {
    find: async (id: string) => cash.get(id) ?? null,
    findMany: async () => cash,
    insert: async (row: ClosingCash) => {
      cash.set(row.closingId, row);
    },
    update: async (row: ClosingCash) => {
      cash.set(row.closingId, row);
    }
  };

  const pending = await new GetCounterAccountingUseCase(closings, sales, expenses, cashRepo, {
    findNames: async () => new Map()
  }).run({ from: '2026-12-21', to: '2026-12-22' });
  assert.equal(pending.value?.closings.find(item => item.id === 'closing-21')?.tillBalance, 481600);
  assert.equal(pending.value?.closings.find(item => item.id === 'closing-22')?.suggestedOpening, 481600);

  const recorded = await new RecordClosingCashUseCase(closings, cashRepo, sales, expenses, closings).run({
    closingId: 'closing-22',
    openingBalance: 0,
    countedCash: 218000,
    savedCash: 100000
  });
  assert.equal(recorded.value?.openingBalance, 481600);
});
