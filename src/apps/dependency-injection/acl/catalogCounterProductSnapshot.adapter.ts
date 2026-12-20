import { ProductRepository } from '@/contexts/catalog/application/ports/outbound/product.repository';
import {
  CounterProductSnapshot,
  CounterProductSnapshotProvider
} from '@/contexts/sales/application/ports/outbound/counterProductSnapshot.port';
import { PriceList } from '@/contexts/sales/domain/priceList';

export class CatalogCounterProductSnapshotAdapter implements CounterProductSnapshotProvider {
  constructor(private readonly products: ProductRepository) {}

  async getSnapshot(productId: string, priceList: PriceList): Promise<CounterProductSnapshot | null> {
    const product = await this.products.findById(productId);
    if (!product) return null;
    const primitives = product.toPrimitives();
    const wholesale = priceList === 'WHOLESALE';
    return {
      productId: primitives.id,
      productCode: primitives.code,
      brandName: primitives.brandName ?? '',
      productName: primitives.name ?? 'Sin nombre',
      unitPrice: (wholesale ? primitives.wholesalePrice : primitives.retailPrice) ?? 0,
      unitCost: wholesale ? primitives.wholesaleCost : primitives.retailCost
    };
  }
}
