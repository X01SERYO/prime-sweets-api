import test from 'node:test';
import assert from 'node:assert/strict';
import { Sale } from '@/contexts/sales/domain/entities/sale';
import { SaleItem } from '@/contexts/sales/domain/entities/saleItem';
import { SaleMapper } from '@/contexts/sales/adapters/outbound/persistence/sale.mapper';
import { InvalidSaleError } from '@/contexts/sales/domain/errors/invalidSale.error';

test('SaleMapper round-trips a confirmed sale and rejects an unknown status', () => {
  const sale = Sale.create({
    id: 's-1',
    sellerId: 'seller-1',
    businessDate: '2026-11-14',
    customerId: 'c-1',
    deliveryDate: '2026-11-14'
  })
    .addItem(
      SaleItem.create({
        id: 'i-1',
        productId: 'p-1',
        itemName: 'Soda',
        quantity: 2,
        unitPrice: 1000,
        unitCost: 600
      })
    )
    .confirm('001', '2026-11-14');

  const entity = SaleMapper.toEntity(sale);
  entity.businessDate = '2026-11-14';
  entity.deliveryDate = '2026-11-14';
  const restored = SaleMapper.toDomain(entity);

  assert.equal(restored.id, 's-1');
  assert.equal(restored.status, 'CONFIRMED');
  assert.equal(restored.items.length, 1);
  assert.equal(restored.invoiceNumber, '001');

  entity.status = 'OTHER';
  assert.throws(() => SaleMapper.toDomain(entity), InvalidSaleError);
});

test('Ruta rounds new decimal quantities and keeps the value of old sales', () => {
  const item = (id: string, quantity: number) =>
    SaleItem.create({ id, productId: id, itemName: id, quantity, unitPrice: 76300, unitCost: 60000 });
  const draft = Sale.create({
    id: 's-2', sellerId: 'seller-1', businessDate: '2026-11-14', customerId: 'c-1', deliveryDate: '2026-11-14'
  }).addItem(item('i-1', 0.25));
  assert.equal(draft.totalAmount, 19100);
  assert.equal(draft.totalProfit, 4100);

  const entity = SaleMapper.toEntity(draft);
  assert.equal(SaleMapper.toDomain(entity).totalAmount, 19100);

  entity.totalAmount = 19075;
  const old = SaleMapper.toDomain(entity);
  assert.equal(old.totalAmount, 19075);
  const edited = SaleMapper.toDomain(SaleMapper.toEntity(old.addItem(item('i-2', 0.25))));
  assert.equal(edited.totalAmount, 38150);
});
