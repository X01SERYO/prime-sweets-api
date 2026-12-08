import { CounterSaleType, RetailProductSnapshot } from '@/contexts/retail-sales/domain/entities/retailDayItem';

export interface RetailProductSnapshotProvider {
  getSnapshot(productId: string, saleType?: CounterSaleType): Promise<RetailProductSnapshot | null>;
}
