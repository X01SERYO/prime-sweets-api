import { PriceList } from '@/contexts/sales/domain/priceList';

export type CounterLineRecord = {
  id: string;
  productId: string;
  productCode: string;
  brandName: string;
  productName: string;
  quantity: number;
  unitPrice: number;
  unitCost: number | null;
  createdAt: Date;
};

export type CounterPaymentRecord = {
  id: string;
  paymentMethodId: string;
  code: string;
  name: string;
  amount: number;
};

export type CounterSaleRecord = {
  id: string;
  sellerId: string;
  customerId: string;
  priceList: PriceList;
  businessDate: string;
  lines: CounterLineRecord[];
  payments: CounterPaymentRecord[];
  totalAmount: number;
  totalCost: number;
  createdAt: Date;
  confirmedAt: Date;
};

export interface CounterSaleRepository {
  listByDates(businessDates: string[]): Promise<CounterSaleRecord[]>;
  save(sale: CounterSaleRecord): Promise<void>;
  replacePriceList(businessDate: string, priceList: PriceList, sales: CounterSaleRecord[]): Promise<void>;
}
