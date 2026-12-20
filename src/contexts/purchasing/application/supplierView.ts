import { Supplier } from '@/contexts/purchasing/domain/entities/supplier';
import { PurchaseProductSheet } from '@/contexts/purchasing/application/ports/outbound/purchaseProductReader.port';
import { SupplierStockHint } from '@/contexts/purchasing/application/supplierStock';

export type SupplierProductView = {
  productId: string;
  productCode: string | null;
  brandName: string | null;
  productName: string | null;
  unitCost: number | null;
  previousQuantity: number | null;
  lastQuantity: number | null;
  lastItemName: string | null;
  lastStockQuantity: number | null;
  previousStockQuantity: number | null;
  items: {
    itemName: string;
    lastQuantity: number | null;
    lastStockQuantity: number | null;
    previousStockQuantity: number | null;
  }[];
};

export type SupplierView = {
  id: string;
  name: string;
  products: SupplierProductView[];
};

export function toSupplierView(
  supplier: Supplier,
  catalog: PurchaseProductSheet[],
  stock: SupplierStockHint[] = []
): SupplierView {
  const byId = new Map(catalog.map(product => [product.productId, product]));
  return {
    id: supplier.id,
    name: supplier.name,
    products: supplier.products.map(link => {
      const product = byId.get(link.productId);
      const productStock = stock.filter(hint => hint.productId === link.productId);
      const items = link.items.map(item => withItemStock(item, productStock));
      for (const hint of productStock) {
        const key = hint.itemName.toLocaleLowerCase('es-CO');
        if (!items.some(item => item.itemName.toLocaleLowerCase('es-CO') === key)) {
          items.push({
            itemName: hint.itemName,
            lastQuantity: null,
            lastStockQuantity: hint.lastStockQuantity,
            previousStockQuantity: hint.previousStockQuantity
          });
        }
      }
      return {
        productId: link.productId,
        productCode: product?.productCode ?? null,
        brandName: product?.brandName ?? null,
        productName: product?.productName ?? null,
        unitCost: product?.unitCost ?? null,
        previousQuantity: link.previousQuantity,
        lastQuantity: link.lastQuantity,
        lastItemName: link.lastItemName,
        lastStockQuantity: sumStock(productStock.map(hint => hint.lastStockQuantity)),
        previousStockQuantity: sumStock(productStock.map(hint => hint.previousStockQuantity)),
        items
      };
    })
  };
}

function withItemStock(
  item: { itemName: string; lastQuantity: number | null },
  stock: SupplierStockHint[]
): SupplierView['products'][number]['items'][number] {
  const hint = stock.find(entry => entry.itemName.toLocaleLowerCase('es-CO') === item.itemName.toLocaleLowerCase('es-CO'));
  return {
    itemName: item.itemName,
    lastQuantity: item.lastQuantity,
    lastStockQuantity: hint?.lastStockQuantity ?? null,
    previousStockQuantity: hint?.previousStockQuantity ?? null
  };
}

function sumStock(values: Array<number | null>): number | null {
  const entered = values.filter((value): value is number => value !== null);
  if (entered.length === 0) {
    return null;
  }
  return entered.reduce((sum, value) => sum + value, 0);
}
