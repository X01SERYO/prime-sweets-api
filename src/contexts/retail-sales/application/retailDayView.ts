import { CounterDayTotals, RetailDay, RetailDayStatus } from '@/contexts/retail-sales/domain/entities/retailDay';
import { CounterSaleType } from '@/contexts/retail-sales/domain/entities/retailDayItem';

export type RetailDayItemView = {
  productId: string;
  productCode: string;
  brandName: string;
  productName: string;
  saleType: CounterSaleType;
  unitPrice: number;
  retailPrice: number;
  quantity: number;
  totalPrice: number;
  profit: number;
  hasCost: boolean;
  paymentMethodId: string;
};

export type RetailDayView = {
  id: string | null;
  businessDate: string;
  editable: boolean;
  status: RetailDayStatus;
  reviewedAt: string | null;
  reviewedByName: string | null;
  totalAmount: number;
  totalProfit: number;
  cashAmount: number;
  nequiAmount: number;
  totals: CounterDayTotals;
  items: RetailDayItemView[];
};

export function emptyCounterDayTotals(): CounterDayTotals {
  const group = () => ({ byMethod: {}, total: 0, profit: 0 });
  return { ...group(), retail: group(), wholesale: group() };
}

export function toRetailDayView(day: RetailDay, today: string, cashMethodId: string, nequiMethodId: string): RetailDayView {
  const primitives = day.toPrimitives();
  return {
    id: primitives.id,
    businessDate: primitives.businessDate,
    editable: day.isEditable(today),
    status: primitives.status,
    reviewedAt: primitives.reviewedAt,
    reviewedByName: null,
    totalAmount: primitives.totalAmount,
    totalProfit: primitives.totalProfit,
    cashAmount: day.cashAmount(cashMethodId),
    nequiAmount: day.nequiAmount(nequiMethodId),
    totals: day.totals(),
    items: primitives.items.map((item) => ({
      productId: item.productId,
      productCode: item.productCode,
      brandName: item.brandName,
      productName: item.productName,
      saleType: item.saleType,
      unitPrice: item.unitPrice,
      retailPrice: item.unitPrice,
      quantity: item.quantity,
      totalPrice: item.totalPrice,
      profit: item.profit,
      hasCost: item.hasCost,
      paymentMethodId: item.paymentMethodId,
    })),
  };
}
