import test from 'node:test';
import assert from 'node:assert/strict';
import { toSupplierView } from '@/contexts/purchasing/application/supplierView';
import { Supplier } from '@/contexts/purchasing/domain/entities/supplier';

test('supplier sheet sums stock per product and keeps a stock-only variant', () => {
  const supplier = Supplier.create('sup-1', 'Norte');
  supplier.linkProduct('prod-1');
  supplier.rememberItems([{ productId: 'prod-1', itemName: 'GALLETAS Fresa' }]);

  const view = toSupplierView(
    supplier,
    [
      {
        productId: 'prod-1',
        productCode: 'G1',
        brandName: 'Ducales',
        productName: 'Galletas',
        unitCost: 100
      }
    ],
    [
      { productId: 'prod-1', itemName: 'GALLETAS Fresa', lastStockQuantity: 2, previousStockQuantity: 1 },
      { productId: 'prod-1', itemName: 'GALLETAS Limon', lastStockQuantity: 5, previousStockQuantity: null },
      { productId: 'prod-1', itemName: 'GALLETAS Chocolate', lastStockQuantity: 3, previousStockQuantity: 4 }
    ]
  );

  const product = view.products[0];
  assert.equal(product?.lastStockQuantity, 10);
  assert.equal(product?.previousStockQuantity, 5);
  assert.equal(product?.items.find(item => item.itemName === 'GALLETAS Fresa')?.lastStockQuantity, 2);
  assert.equal(product?.items.find(item => item.itemName === 'GALLETAS Limon')?.lastQuantity, null);
  assert.equal(product?.items.find(item => item.itemName === 'GALLETAS Limon')?.lastStockQuantity, 5);
});
