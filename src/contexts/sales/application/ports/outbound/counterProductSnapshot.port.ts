import { PriceList } from '@/contexts/sales/domain/priceList';

export type CounterProductSnapshot = {
  productId: string;
  productCode: string;
  brandName: string;
  productName: string;
  unitPrice: number;
  unitCost: number | null;
};

export interface CounterProductSnapshotProvider {
  getSnapshot(productId: string, priceList: PriceList): Promise<CounterProductSnapshot | null>;
}
