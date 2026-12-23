import test from 'node:test';
import assert from 'node:assert/strict';
import { AddCounterExpenseUseCase } from '@/contexts/sales/application/use-cases/addCounterExpense/addCounterExpense.useCase';
import { ListCounterExpensesUseCase } from '@/contexts/sales/application/use-cases/listCounterExpenses/listCounterExpenses.useCase';
import { UpdateCounterExpenseUseCase } from '@/contexts/sales/application/use-cases/updateCounterExpense/updateCounterExpense.useCase';
import { DeleteCounterExpenseUseCase } from '@/contexts/sales/application/use-cases/deleteCounterExpense/deleteCounterExpense.useCase';
import { CounterExpense } from '@/contexts/sales/domain/entities/counterExpense';
import { CounterExpenseFilter, CounterExpenseListing, CounterExpenseRepository } from '@/contexts/sales/application/ports/outbound/counterExpense.repository';
import { ExpenseSupplierQuery } from '@/contexts/sales/application/ports/outbound/expenseSupplierQuery.port';
import { InvalidExpenseError } from '@/contexts/sales/domain/errors/invalidExpense.error';
import { BusinessDayClosedError } from '@/contexts/sales/domain/errors/businessDayClosed.error';
import { ExpenseRangeInvalidError } from '@/contexts/sales/domain/errors/expenseRangeInvalid.error';
import { ExpenseNotFoundError } from '@/contexts/sales/domain/errors/expenseNotFound.error';
import { ExpenseSupplierNotFoundError } from '@/contexts/sales/domain/errors/expenseSupplierNotFound.error';

class MemoryExpenses implements CounterExpenseRepository {
  rows: CounterExpense[] = [];
  closed = new Set<string>();
  opened: string[] = [];

  async saveOnOpenDay(expense: CounterExpense) {
    if (this.closed.has(expense.date)) throw new BusinessDayClosedError();
    if (!this.opened.includes(expense.date)) this.opened.push(expense.date);
    this.rows.push(expense);
  }

  async findById(id: string) {
    return this.rows.find(expense => expense.id === id) ?? null;
  }

  async updateOnOpenDay(expense: CounterExpense, previousDate: string) {
    if (this.closed.has(previousDate) || this.closed.has(expense.date)) throw new BusinessDayClosedError();
    const index = this.rows.findIndex(row => row.id === expense.id);
    if (index < 0) throw new ExpenseNotFoundError(expense.id);
    this.rows[index] = expense;
  }

  async deleteOnOpenDay(id: string, date: string) {
    if (this.closed.has(date)) throw new BusinessDayClosedError();
    const index = this.rows.findIndex(row => row.id === id);
    if (index < 0) throw new ExpenseNotFoundError(id);
    this.rows.splice(index, 1);
  }

  async list(from: string, to: string, filter: CounterExpenseFilter = {}): Promise<CounterExpenseListing[]> {
    return this.rows
      .filter(expense => expense.date >= from && expense.date <= to)
      .filter(expense => filter.invoiceName == null || expense.invoiceName === filter.invoiceName)
      .filter(expense => filter.supplierId == null || expense.supplierId === filter.supplierId)
      .filter(expense => filter.reportedToDian == null || expense.reportedToDian === filter.reportedToDian)
      .filter(expense => filter.countsInTill == null || expense.countsInTill === filter.countsInTill)
      .sort((left, right) => right.date.localeCompare(left.date) || right.createdAt.getTime() - left.createdAt.getTime())
      .map(expense => ({ expense, editable: !this.closed.has(expense.date) }));
  }
}

const suppliers: ExpenseSupplierQuery = {
  async findById(id: string) {
    if (id === 'sup-1') return { id, name: 'PAPELERÍA' };
    if (id === 'sup-2') return { id, name: 'MERCADO' };
    return null;
  }
};

const calendar = { today: () => '2026-12-22' };
let nextId = 1;
const ids = { next: () => `expense-${nextId++}` };

test('several expenses can be recorded on one day and a missing day is opened', async () => {
  const expenses = new MemoryExpenses();
  const add = new AddCounterExpenseUseCase(expenses, suppliers, calendar, ids);
  const first = await add.run({
    date: '2026-12-20',
    amount: 30000,
    invoiceName: '  CONSUMIDOR FINAL  ',
    supplierId: 'sup-1',
    reportedToDian: false,
    countsInTill: true,
    createdBy: 'user-1'
  });
  const second = await add.run({
    date: '2026-12-20',
    amount: 5000,
    invoiceName: 'LUZ OMAIRA ARIAS GOMEZ',
    supplierId: 'sup-2',
    reportedToDian: true,
    countsInTill: false,
    createdBy: 'user-1'
  });
  assert.equal(first.value?.invoiceName, 'CONSUMIDOR FINAL');
  assert.equal(first.value?.supplierId, 'sup-1');
  assert.equal(first.value?.supplier, 'PAPELERÍA');
  assert.equal(second.value?.supplier, 'MERCADO');
  assert.deepEqual(expenses.opened, ['2026-12-20']);

  const listed = await new ListCounterExpensesUseCase(expenses).run({ from: '2026-12-01', to: '2026-12-22' });
  assert.equal(listed.value?.items.length, 2);
  assert.equal(listed.value?.total, 30000);
  assert.equal(listed.value?.items.every(item => item.editable), true);

  const filtered = await new ListCounterExpensesUseCase(expenses).run({
    from: '2026-12-01',
    to: '2026-12-22',
    invoiceName: 'LUZ OMAIRA ARIAS GOMEZ',
    supplierId: 'sup-2',
    reportedToDian: true,
    countsInTill: false
  });
  assert.equal(filtered.value?.items.length, 1);
  assert.equal(filtered.value?.items[0]?.supplierId, 'sup-2');
  assert.equal(filtered.value?.total, 0);

  expenses.closed.add('2026-12-20');
  const closed = await new ListCounterExpensesUseCase(expenses).run({ from: '2026-12-01', to: '2026-12-22' });
  assert.equal(closed.value?.items.every(item => item.editable === false), true);
});

test('zero amount, blank name, future date, unknown supplier, and a closed day are rejected', async () => {
  const expenses = new MemoryExpenses();
  expenses.closed.add('2026-12-18');
  const add = new AddCounterExpenseUseCase(expenses, suppliers, calendar, ids);
  const base = {
    date: '2026-12-20',
    amount: 1000,
    invoiceName: 'WILBER ORLANDO SILVA ORTIZ',
    supplierId: 'sup-1',
    reportedToDian: false,
    countsInTill: true,
    createdBy: 'user-1'
  };
  assert.equal((await add.run({ ...base, amount: 0 })).error instanceof InvalidExpenseError, true);
  assert.equal((await add.run({ ...base, invoiceName: '   ' })).error instanceof InvalidExpenseError, true);
  assert.equal((await add.run({ ...base, invoiceName: 'Aseo' })).error instanceof InvalidExpenseError, true);
  assert.equal((await add.run({ ...base, date: '2026-12-23' })).error instanceof InvalidExpenseError, true);
  assert.equal((await add.run({ ...base, supplierId: 'missing' })).error instanceof ExpenseSupplierNotFoundError, true);
  assert.equal((await add.run({ ...base, date: '2026-12-18' })).error instanceof BusinessDayClosedError, true);
  assert.equal(expenses.rows.length, 0);
});

test('an open expense can be edited and deleted, and a closed day cannot', async () => {
  const expenses = new MemoryExpenses();
  const add = new AddCounterExpenseUseCase(expenses, suppliers, calendar, ids);
  const created = await add.run({
    date: '2026-12-20',
    amount: 1000,
    invoiceName: 'CONSUMIDOR FINAL',
    supplierId: 'sup-1',
    reportedToDian: false,
    countsInTill: true,
    createdBy: 'user-1'
  });
  const id = created.value!.id;
  const update = new UpdateCounterExpenseUseCase(expenses, suppliers, calendar);
  const edited = await update.run({
    id,
    date: '2026-12-19',
    amount: 2500,
    invoiceName: 'LUZ OMAIRA ARIAS GOMEZ',
    supplierId: 'sup-2',
    reportedToDian: true,
    countsInTill: false
  });
  assert.equal(edited.value?.amount, 2500);
  assert.equal(edited.value?.supplierId, 'sup-2');
  assert.equal(edited.value?.supplier, 'MERCADO');
  assert.equal(edited.value?.date, '2026-12-19');

  expenses.closed.add('2026-12-19');
  assert.equal(
    (await update.run({
      id,
      date: '2026-12-19',
      amount: 3000,
      invoiceName: 'CONSUMIDOR FINAL',
      supplierId: 'sup-1',
      reportedToDian: false,
      countsInTill: true
    })).error instanceof BusinessDayClosedError,
    true
  );
  assert.equal((await new DeleteCounterExpenseUseCase(expenses).run({ id })).error instanceof BusinessDayClosedError, true);
  expenses.closed.delete('2026-12-19');
  assert.equal((await new DeleteCounterExpenseUseCase(expenses).run({ id })).isSuccess, true);
  assert.equal(expenses.rows.length, 0);
  assert.equal((await update.run({
    id,
    date: '2026-12-19',
    amount: 3000,
    invoiceName: 'CONSUMIDOR FINAL',
    supplierId: 'sup-1',
    reportedToDian: false,
    countsInTill: true
  })).error instanceof ExpenseNotFoundError, true);
});

test('an expense range longer than 366 days is rejected', async () => {
  const listed = await new ListCounterExpensesUseCase(new MemoryExpenses()).run({
    from: '2025-01-01',
    to: '2026-12-31'
  });
  assert.equal(listed.error instanceof ExpenseRangeInvalidError, true);
});
