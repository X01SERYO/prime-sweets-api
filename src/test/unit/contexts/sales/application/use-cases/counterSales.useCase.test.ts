import test from 'node:test';
import assert from 'node:assert/strict';
import { toBusinessDayView } from '@/contexts/sales/application/businessDayView';
import { AddCounterItemUseCase } from '@/contexts/sales/application/use-cases/addCounterItem/addCounterItem.useCase';
import { RecordCounterSaleUseCase } from '@/contexts/sales/application/use-cases/recordCounterSale/recordCounterSale.useCase';
import { RemoveCounterProductUseCase } from '@/contexts/sales/application/use-cases/removeCounterProduct/removeCounterProduct.useCase';
import { SetCounterItemQuantityUseCase } from '@/contexts/sales/application/use-cases/setCounterItemQuantity/setCounterItemQuantity.useCase';
import { BusinessDayRepository } from '@/contexts/sales/application/ports/outbound/businessDay.repository';
import {
  CounterSaleRecord,
  CounterSaleRepository
} from '@/contexts/sales/application/ports/outbound/counterSale.repository';
import { CounterProductSnapshot, CounterProductSnapshotProvider } from '@/contexts/sales/application/ports/outbound/counterProductSnapshot.port';
import { BusinessDay, BusinessDayStatus } from '@/contexts/sales/domain/entities/businessDay';
import { ReviewBusinessDaysUseCase } from '@/contexts/sales/application/use-cases/reviewBusinessDays/reviewBusinessDays.useCase';
import { CounterClosing } from '@/contexts/sales/domain/entities/counterClosing';
import { BusinessDayAlreadyReviewedError } from '@/contexts/sales/domain/errors/businessDayAlreadyReviewed.error';
import { BusinessDayClosedError } from '@/contexts/sales/domain/errors/businessDayClosed.error';
import { PaymentsDoNotMatchTotalError } from '@/contexts/sales/domain/errors/paymentsDoNotMatchTotal.error';
import { ProductNotFoundForCounterError } from '@/contexts/sales/domain/errors/productNotFoundForCounter.error';
import { ProductWithoutPriceError } from '@/contexts/sales/domain/errors/productWithoutPrice.error';
import { PriceList } from '@/contexts/sales/domain/priceList';

const today = '2026-12-20';
const calendar = { today: () => today };
const cash = { id: 'cash', code: 'CASH', name: 'Efectivo' };
const nequi = { id: 'nequi', code: 'NEQUI', name: 'Nequi' };
const methods = {
  listActive: async () => [cash, nequi],
  findActiveById: async (id: string) => [cash, nequi].find(method => method.id === id) ?? null,
  findActiveByCode: async (code: string) => [cash, nequi].find(method => method.code === code) ?? null
};
const consumers = { customerId: async () => 'consumer-1' };
const company = { get: async () => null };

const chocolate: CounterProductSnapshot = {
  productId: 'prod-1',
  productCode: 'A12',
  brandName: 'Jet',
  productName: 'Chocolatina',
  unitPrice: 1500,
  unitCost: 1000
};

class MemoryDays implements BusinessDayRepository {
  rows = new Map<string, BusinessDay>();
  async findByDate(businessDate: string) {
    return this.rows.get(businessDate) ?? null;
  }
  async openIfAbsent(businessDate: string) {
    const current = this.rows.get(businessDate);
    if (current) return current;
    const opened = BusinessDay.open(businessDate);
    this.rows.set(businessDate, opened);
    return opened;
  }
  async save(day: BusinessDay) {
    this.rows.set(day.businessDate, day);
  }
  async listByStatus(status: BusinessDayStatus) {
    const items = [...this.rows.values()].filter(day => day.status === status);
    return { items, total: items.length };
  }
  async deleteIfIdle(businessDate: string) {
    const current = this.rows.get(businessDate);
    if (current?.status === 'UNREVIEWED') this.rows.delete(businessDate);
  }
  async latestClosingId() {
    const reviewed = [...this.rows.values()]
      .filter(day => day.closingId)
      .sort((left, right) => right.businessDate.localeCompare(left.businessDate));
    return reviewed[0]?.closingId ?? null;
  }
}

class MemorySales implements CounterSaleRepository {
  rows: CounterSaleRecord[] = [];
  async listByDates(dates: string[]) {
    return this.rows.filter(sale => dates.includes(sale.businessDate));
  }
  async save(sale: CounterSaleRecord) {
    this.rows.push(sale);
  }
  async replacePriceList(businessDate: string, priceList: PriceList, sales: CounterSaleRecord[]) {
    this.rows = [
      ...this.rows.filter(sale => sale.businessDate !== businessDate || sale.priceList !== priceList || sale.lines.length === 0),
      ...sales
    ];
  }
}

function snapshots(catalog: CounterProductSnapshot[]): CounterProductSnapshotProvider {
  return {
    async getSnapshot(productId: string, priceList: PriceList) {
      const found = catalog.find(item => item.productId === productId);
      if (!found) return null;
      return priceList === 'WHOLESALE' ? { ...found, unitPrice: 1200 } : found;
    }
  };
}

let seq = 0;
const ids = { next: () => `id-${++seq}` };

test('adding a product creates the day and keeps the frozen price', async () => {
  const days = new MemoryDays();
  const sales = new MemorySales();
  const add = new AddCounterItemUseCase(days, sales, snapshots([chocolate]), methods, consumers, calendar, ids);
  const first = await add.run({ sellerId: 'seller', priceList: 'RETAIL', productId: 'prod-1', quantity: 3 });
  const again = new AddCounterItemUseCase(days, sales, snapshots([{ ...chocolate, unitPrice: 9000 }]), methods, consumers, calendar, ids);
  const second = await again.run({ sellerId: 'seller', priceList: 'RETAIL', productId: 'prod-1', quantity: 2 });

  assert.equal(first.value?.products.retail[0]?.quantity, 3);
  assert.equal(second.value?.products.retail[0]?.quantity, 5);
  assert.equal(second.value?.products.retail[0]?.unitPrice, 1500);
  assert.equal(second.value?.totals.retail.total, 7500);
  assert.equal(second.value?.totals.byMethod[0]?.code, 'CASH');
});

test('a missing product and a product without price are rejected', async () => {
  const days = new MemoryDays();
  const sales = new MemorySales();
  const add = new AddCounterItemUseCase(
    days,
    sales,
    snapshots([{ ...chocolate, productId: 'prod-0', unitPrice: 0 }]),
    methods,
    consumers,
    calendar,
    ids
  );
  assert.equal((await add.run({ sellerId: 'seller', priceList: 'RETAIL', productId: 'missing', quantity: 1 })).error instanceof ProductNotFoundForCounterError, true);
  assert.equal((await add.run({ sellerId: 'seller', priceList: 'RETAIL', productId: 'prod-0', quantity: 1 })).error instanceof ProductWithoutPriceError, true);
  assert.equal(sales.rows.length, 0);
});

test('a reviewed day of an older closing rejects new items', async () => {
  const days = new MemoryDays();
  days.rows.set('2026-12-18', BusinessDay.open('2026-12-18').review('closing-old', 'user-1', new Date()));
  days.rows.set(today, BusinessDay.open(today).review('closing-new', 'user-1', new Date()));
  const add = new AddCounterItemUseCase(days, new MemorySales(), snapshots([chocolate]), methods, consumers, calendar, ids);
  const result = await add.run({
    sellerId: 'seller',
    priceList: 'RETAIL',
    productId: 'prod-1',
    quantity: 1,
    businessDate: '2026-12-18'
  });
  assert.equal(result.error instanceof BusinessDayClosedError, true);
});

test('the latest closed day still accepts more sales', async () => {
  const days = new MemoryDays();
  const sales = new MemorySales();
  days.rows.set('2026-12-19', BusinessDay.open('2026-12-19').review('closing-1', 'user-1', new Date()));
  const add = new AddCounterItemUseCase(days, sales, snapshots([chocolate]), methods, consumers, calendar, ids);
  const result = await add.run({
    sellerId: 'seller',
    priceList: 'RETAIL',
    productId: 'prod-1',
    quantity: 2,
    businessDate: '2026-12-19'
  });
  assert.equal(result.error, undefined);
  assert.equal(result.value?.editable, true);
  assert.equal(result.value?.products.retail[0]?.quantity, 2);
  assert.equal(sales.rows[0]?.businessDate, '2026-12-19');
});

test('a split sale lowers cash first and reports the amount removed', async () => {
  const days = new MemoryDays();
  const sales = new MemorySales();
  const record = new RecordCounterSaleUseCase(days, sales, snapshots([
    { ...chocolate, productId: 'A', unitPrice: 7000, unitCost: 1000 },
    { ...chocolate, productId: 'B', unitPrice: 3000, unitCost: 1000 }
  ]), methods, consumers, calendar, ids, company);
  const saved = await record.run({
    sellerId: 'seller',
    priceList: 'RETAIL',
    printInvoice: false,
    items: [{ productId: 'A', quantity: 1 }, { productId: 'B', quantity: 1 }],
    payments: [{ paymentMethodId: 'cash', amount: 6000 }, { paymentMethodId: 'nequi', amount: 4000 }]
  });
  assert.equal(saved.isSuccess, true);
  assert.equal(saved.value?.day.totals.byMethod.find(method => method.code === 'NEQUI')?.total, 4000);

  const remove = new RemoveCounterProductUseCase(days, sales, methods, consumers, calendar, ids);
  const removed = await remove.run('seller', 'B', 'RETAIL');
  assert.deepEqual(removed.value?.removed.byMethod, [{ code: 'CASH', name: 'Efectivo', amount: 3000 }]);
  assert.equal(removed.value?.day.totals.byMethod.find(method => method.code === 'CASH')?.total, 3000);
  assert.equal(removed.value?.day.totals.byMethod.find(method => method.code === 'NEQUI')?.total, 4000);
});

test('payments must add up to the sale total', async () => {
  const record = new RecordCounterSaleUseCase(
    new MemoryDays(),
    new MemorySales(),
    snapshots([chocolate]),
    methods,
    consumers,
    calendar,
    ids,
    company
  );
  const result = await record.run({
    sellerId: 'seller',
    priceList: 'RETAIL',
    printInvoice: false,
    items: [{ productId: 'prod-1', quantity: 1 }],
    payments: [{ paymentMethodId: 'cash', amount: 1000 }]
  });
  assert.equal(result.error instanceof PaymentsDoNotMatchTotalError, true);
});

test('raising a quantity adds the difference to cash and wholesale stays apart', async () => {
  const days = new MemoryDays();
  const sales = new MemorySales();
  const add = new AddCounterItemUseCase(days, sales, snapshots([chocolate]), methods, consumers, calendar, ids);
  await add.run({ sellerId: 'seller', priceList: 'RETAIL', productId: 'prod-1', quantity: 2 });
  await add.run({ sellerId: 'seller', priceList: 'WHOLESALE', productId: 'prod-1', quantity: 10 });
  const set = new SetCounterItemQuantityUseCase(days, sales, methods, consumers, calendar, ids);
  const raised = await set.run({ sellerId: 'seller', priceList: 'RETAIL', productId: 'prod-1', quantity: 4 });
  assert.equal(raised.value?.day.products.retail[0]?.quantity, 4);
  assert.equal(raised.value?.day.totals.retail.total, 6000);
  assert.equal(raised.value?.day.totals.wholesale.total, 12000);
  assert.equal(raised.value?.day.totals.byMethod.find(method => method.code === 'CASH')?.total, 18000);
  assert.equal(raised.value?.removed.total, 0);
});

function wholesaleSnapshots(unitPrice: number): CounterProductSnapshotProvider {
  return { getSnapshot: async () => ({ ...chocolate, unitPrice, unitCost: 3000 }) };
}

test('decimal wholesale quantities are rounded and payments always match the lines', async () => {
  const days = new MemoryDays();
  const sales = new MemorySales();
  const base = { sellerId: 'seller', priceList: 'WHOLESALE' as const, productId: 'prod-1' };
  const paid = () => sales.rows.flatMap(sale => sale.payments).reduce((sum, payment) => sum + payment.amount, 0);
  const add = new AddCounterItemUseCase(days, sales, wholesaleSnapshots(4440), methods, consumers, calendar, ids);
  await add.run({ ...base, quantity: 0.25 });
  const twice = await add.run({ ...base, quantity: 0.25 });
  assert.equal(twice.value?.products.wholesale.length, 1);
  assert.equal(twice.value?.products.wholesale[0]?.quantity, 0.5);
  assert.equal(twice.value?.products.wholesale[0]?.totalPrice, 2400);
  assert.equal(twice.value?.totals.wholesale.total, 2400);
  assert.equal(twice.value?.totals.wholesale.profit, 900);
  assert.equal(paid(), 2400);

  const set = new SetCounterItemQuantityUseCase(days, sales, methods, consumers, calendar, ids);
  const raised = await set.run({ ...base, quantity: 0.75 });
  assert.equal(raised.value?.day.totals.wholesale.total, 3400);
  assert.equal(paid(), 3400);
  const lowered = await set.run({ ...base, quantity: 0.5 });
  assert.equal(lowered.value?.day.totals.wholesale.total, 2300);
  assert.equal(lowered.value?.removed.total, 1100);
  assert.equal(paid(), 2300);

  const remove = new RemoveCounterProductUseCase(days, sales, methods, consumers, calendar, ids);
  const removed = await remove.run('seller', 'prod-1', 'WHOLESALE');
  assert.equal(removed.value?.removed.total, 2300);
  assert.equal(paid(), 0);
});

test('a new wholesale sale with a decimal quantity is paid at its rounded value', async () => {
  const sales = new MemorySales();
  const record = new RecordCounterSaleUseCase(new MemoryDays(), sales, wholesaleSnapshots(4440), methods, consumers, calendar, ids, company);
  const dto = { sellerId: 'seller', priceList: 'WHOLESALE' as const, printInvoice: false, items: [{ productId: 'prod-1', quantity: 0.25 }] };
  const exact = await record.run({ ...dto, payments: [{ paymentMethodId: 'cash', amount: 1110 }] });
  assert.equal(exact.error instanceof PaymentsDoNotMatchTotalError, true);
  const rounded = await record.run({ ...dto, payments: [{ paymentMethodId: 'cash', amount: 1200 }] });
  assert.equal(rounded.value?.day.totals.wholesale.total, 1200);
  assert.equal(sales.rows[0]?.totalAmount, 1200);
});

test('a wholesale sale stored at its exact value keeps it', async () => {
  const sales = new MemorySales();
  const when = new Date('2026-12-20T15:00:00.000Z');
  sales.rows.push({
    id: 'old', sellerId: 'seller', customerId: 'consumer-1', priceList: 'WHOLESALE', businessDate: today,
    lines: [{ id: 'l1', productId: 'prod-1', productCode: 'A12', brandName: 'Jet', productName: 'Chocolatina', quantity: 0.25, unitPrice: 4440, unitCost: 3000, createdAt: when }],
    payments: [{ id: 'p1', paymentMethodId: 'cash', code: 'CASH', name: 'Efectivo', amount: 1110 }],
    totalAmount: 1110, totalCost: 750, createdAt: when, confirmedAt: when
  });
  const view = toBusinessDayView(today, null, sales.rows, today, null);
  assert.equal(view.totals.wholesale.total, 1110);
  assert.equal(view.totals.wholesale.profit, 360);
});

test('closing three days creates one closing and an already reviewed day saves nothing', async () => {
  const days = new MemoryDays();
  const dates = ['2026-12-18', '2026-12-19', '2026-12-20'];
  for (const date of dates) days.rows.set(date, BusinessDay.open(date));
  const sales = new MemorySales();
  const when = new Date('2026-12-20T15:00:00.000Z');
  for (const date of dates) {
    sales.rows.push({
      id: `sale-${date}`,
      sellerId: 'seller',
      customerId: 'consumer-1',
      priceList: 'RETAIL',
      businessDate: date,
      lines: [{ id: `line-${date}`, productId: 'prod-1', productCode: 'A12', brandName: 'Jet', productName: 'Chocolatina', quantity: 1, unitPrice: 1500, unitCost: 1000, createdAt: when }],
      payments: [{ id: `pay-${date}`, paymentMethodId: 'cash', code: 'CASH', name: 'Efectivo', amount: 1500 }],
      totalAmount: 1500,
      totalCost: 1000,
      createdAt: when,
      confirmedAt: when
    });
  }
  const closings: { closing: CounterClosing; dates: string[] }[] = [];
  const review = new ReviewBusinessDaysUseCase(
    days,
    sales,
    {
      saveWithDays: async (closing, reviewed) => {
        closings.push({ closing, dates: reviewed.map(day => day.businessDate) });
        for (const day of reviewed) days.rows.set(day.businessDate, day);
      }
    },
    { next: () => 'closing-1' }
  );

  const closed = await review.run({ dates, reviewerId: 'user-1' });
  assert.equal(closed.value?.reviewed, 3);
  assert.equal(closings.length, 1);
  assert.deepEqual(closings[0]?.dates, dates);
  assert.equal(days.rows.get('2026-12-18')?.closingId, 'closing-1');
  assert.equal(days.rows.get('2026-12-18')?.reviewedBy, 'user-1');

  const again = await review.run({ dates: ['2026-12-18', '2026-12-19'], reviewerId: 'user-1' });
  assert.equal(again.error instanceof BusinessDayAlreadyReviewedError, true);
  assert.equal(closings.length, 1);
});

test('a day with no counter sales cannot be closed', async () => {
  const days = new MemoryDays();
  days.rows.set('2026-11-19', BusinessDay.open('2026-11-19'));
  const review = new ReviewBusinessDaysUseCase(
    days,
    new MemorySales(),
    { saveWithDays: async () => undefined },
    { next: () => 'closing-1' }
  );
  const result = await review.run({ dates: ['2026-11-19'], reviewerId: 'user-1' });
  assert.equal(result.error instanceof Error && 'code' in result.error ? result.error.code : null, 'BUSINESS_DAY_EMPTY');
  assert.equal(days.rows.get('2026-11-19')?.status, 'UNREVIEWED');
});
