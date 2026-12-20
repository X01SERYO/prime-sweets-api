import { Result } from '@/shared/application/result/result';
import { PurchaseProductReader } from '@/contexts/purchasing/application/ports/outbound/purchaseProductReader.port';
import { PurchaseOrderStock } from '@/contexts/purchasing/domain/entities/purchaseOrder';
import { ProductNotFoundForPurchaseError } from '@/contexts/purchasing/domain/errors/productNotFoundForPurchase.error';
import { ProductNotLinkedError } from '@/contexts/purchasing/domain/errors/productNotLinked.error';

export type PurchaseOrderStockDto = {
  productId: string;
  quantity: number;
  itemName?: string;
};

export async function resolvePurchaseStock(
  stock: PurchaseOrderStockDto[],
  linked: Set<string>,
  products: PurchaseProductReader
): Promise<Result<PurchaseOrderStock[]>> {
  const missingLink = stock.find(entry => !linked.has(entry.productId));
  if (missingLink) {
    return Result.fail(new ProductNotLinkedError(missingLink.productId));
  }
  const catalog = await products.findMany(stock.map(entry => entry.productId));
  const byId = new Map(catalog.map(product => [product.productId, product]));
  const resolved: PurchaseOrderStock[] = [];
  for (const entry of stock) {
    const product = byId.get(entry.productId);
    if (!product) {
      return Result.fail(new ProductNotFoundForPurchaseError(entry.productId));
    }
    resolved.push({
      productId: product.productId,
      productCode: product.productCode,
      brandName: product.brandName,
      productName: product.productName,
      itemName: entry.itemName?.trim() || product.productName,
      quantity: entry.quantity
    });
  }
  return Result.ok(resolved);
}
