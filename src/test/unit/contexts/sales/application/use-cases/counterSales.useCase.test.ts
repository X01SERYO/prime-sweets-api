import test from 'node:test';
import assert from 'node:assert/strict';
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

test('a reviewed day rejects new items', async () => {
  const days = new MemoryDays();
  days.rows.set(today, BusinessDay.open(today).review('user-1', new Date()));
  const add = new AddCounterItemUseCase(days, new MemorySales(), snapshots([chocolate]), methods, consumers, calendar, ids);
  const result = await add.run({ sellerId: 'seller', priceList: 'RETAIL', productId: 'prod-1', quantity: 1 });
  assert.equal(result.error instanceof BusinessDayClosedError, true);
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
