import test from 'node:test';
import assert from 'node:assert/strict';
import { Supplier } from '@/contexts/purchasing/domain/entities/supplier';
import { withLatestOrderHints } from '@/contexts/purchasing/adapters/outbound/persistence/latestOrderHints';

test('last quantity and variant quantities come from the latest order lines', () => {
  const supplier = Supplier.rehydrate({
    id: 'sup-1',
    name: 'Norte',
    products: [
      {
        productId: 'prod-1',
        previousQuantity: 3,
        lastQuantity: null,
        lastUnitCost: null,
        lastItemName: 'CHOCOLATINA',
        items: [
          { itemName: 'CHOCOLATINA menta', lastQuantity: null },
          { itemName: 'CHOCOLATINA fresa', lastQuantity: null }
        ]
      },
      {
        productId: 'prod-2',
        previousQuantity: 8,
        lastQuantity: null,
        lastUnitCost: null,
        lastItemName: 'AME002',
        items: [{ itemName: 'AME002', lastQuantity: null }]
      }
    ]
  });

  const loaded = withLatestOrderHints(supplier, [
    { productId: 'prod-1', itemName: 'CHOCOLATINA menta', quantity: 4, unitCost: 10 },
    { productId: 'prod-1', itemName: 'CHOCOLATINA fresa', quantity: 2, unitCost: 10 }
  ]);

  const ordered = loaded.products.find(link => link.productId === 'prod-1');
  const omitted = loaded.products.find(link => link.productId === 'prod-2');
  assert.equal(ordered?.lastQuantity, 6);
  assert.equal(ordered?.previousQuantity, 3);
  assert.equal(ordered?.lastItemName, null);
  assert.equal(ordered?.items.find(item => item.itemName === 'CHOCOLATINA menta')?.lastQuantity, 4);
  assert.equal(omitted?.lastQuantity, null);
  assert.equal(omitted?.previousQuantity, 8);
  assert.equal(omitted?.lastItemName, 'AME002');
  assert.equal(omitted?.items[0]?.lastQuantity, null);

  const withPrevious = withLatestOrderHints(
    supplier,
    [{ productId: 'prod-1', itemName: 'CHOCOLATINA menta', quantity: 4, unitCost: 10 }],
    [{ productId: 'prod-1', itemName: 'CHOCOLATINA menta', quantity: 9, unitCost: 10 }]
  );
  assert.equal(withPrevious.products.find(link => link.productId === 'prod-1')?.previousQuantity, 9);
  assert.equal(withPrevious.products.find(link => link.productId === 'prod-2')?.previousQuantity, null);
});
