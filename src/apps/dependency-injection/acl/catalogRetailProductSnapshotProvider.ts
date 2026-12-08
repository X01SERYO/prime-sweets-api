import { ProductRepository } from '@/contexts/catalog/application/ports/outbound/product.repository';
import { RetailProductSnapshotProvider } from '@/contexts/retail-sales/application/ports/outbound/retailProductSnapshotProvider.port';
import { CounterSaleType, RetailProductSnapshot } from '@/contexts/retail-sales/domain/entities/retailDayItem';

export class CatalogRetailProductSnapshotProvider implements RetailProductSnapshotProvider {
  constructor(private readonly products: ProductRepository) {}

  async getSnapshot(
    productId: string,
    saleType: CounterSaleType = CounterSaleType.Retail
  ): Promise<RetailProductSnapshot | null> {
    const product = await this.products.findById(productId);
    if (!product) {
      return null;
    }
    const primitives = product.toPrimitives();
    const wholesale = saleType === CounterSaleType.Wholesale;
    return {
      productId: primitives.id,
      productCode: primitives.code,
      brandName: primitives.brandName ?? '',
      productName: primitives.name ?? 'Sin nombre',
      unitPrice: (wholesale ? primitives.wholesalePrice : primitives.retailPrice) ?? 0,
      unitCost: wholesale ? primitives.wholesaleCost : primitives.retailCost,
    };
  }
}
