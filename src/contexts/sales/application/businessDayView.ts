import { BusinessDay, BusinessDayStatus } from '@/contexts/sales/domain/entities/businessDay';
import { PriceList } from '@/contexts/sales/domain/priceList';
import { chargedLinesOf } from '@/contexts/sales/application/counterList';
import { fromCents } from '@/contexts/sales/domain/services/saleQuantity';
import { CounterSaleRecord } from '@/contexts/sales/application/ports/outbound/counterSale.repository';

export type MethodTotal = {
  paymentMethodId: string;
  code: string;
  name: string;
  total: number;
};

export type DayProduct = {
  productId: string;
  productCode: string;
  productName: string;
  brandName: string;
  unitPrice: number;
  hasCost: boolean;
  quantity: number;
  totalPrice: number;
  profit: number;
};

export type PriceListTotals = {
  byMethod: MethodTotal[];
  total: number;
  profit: number;
};

export type BusinessDayView = {
  businessDate: string;
  status: BusinessDayStatus;
  editable: boolean;
  reviewedAt: string | null;
  reviewedByName: string | null;
  totals: {
    retail: PriceListTotals;
    wholesale: PriceListTotals;
    byMethod: MethodTotal[];
    total: number;
    profit: number;
  };
  products: { retail: DayProduct[]; wholesale: DayProduct[] };
};

export type BusinessDaySummary = {
  businessDate: string;
  status: BusinessDayStatus;
  editable: boolean;
  total: number;
  profit: number;
  byMethod: MethodTotal[];
  reviewedAt: string | null;
  reviewedByName: string | null;
};

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

function emptyTotals(): PriceListTotals {
  return { byMethod: [], total: 0, profit: 0 };
}

function addMethod(target: MethodTotal[], payment: { paymentMethodId: string; code: string; name: string; amount: number }): void {
  const current = target.find(item => item.paymentMethodId === payment.paymentMethodId);
  if (current) current.total = roundMoney(current.total + payment.amount);
  else target.push({ paymentMethodId: payment.paymentMethodId, code: payment.code, name: payment.name, total: payment.amount });
}

function productsOf(sales: CounterSaleRecord[], priceList: PriceList): DayProduct[] {
  const products = new Map<string, DayProduct & { createdAt: number }>();
  const lines = sales
    .filter(sale => sale.priceList === priceList)
    .flatMap(chargedLinesOf)
    .sort((left, right) => left.createdAt.getTime() - right.createdAt.getTime());

  for (const line of lines) {
    const current = products.get(line.productId);
    const lineTotal = fromCents(line.amountCents);
    const lineProfit = line.unitCost == null ? 0 : roundMoney(lineTotal - line.unitCost * line.quantity);
    if (!current) {
      products.set(line.productId, {
        productId: line.productId,
        productCode: line.productCode,
        productName: line.productName,
        brandName: line.brandName,
        unitPrice: line.unitPrice,
        hasCost: line.unitCost != null,
        quantity: line.quantity,
        totalPrice: lineTotal,
        profit: lineProfit,
        createdAt: line.createdAt.getTime()
      });
      continue;
    }
    current.quantity = Math.round((current.quantity + line.quantity) * 1000) / 1000;
    current.totalPrice = roundMoney(current.totalPrice + lineTotal);
    current.profit = roundMoney(current.profit + lineProfit);
    current.hasCost = current.hasCost || line.unitCost != null;
  }

  return [...products.values()].map(({ createdAt: _createdAt, ...product }) => product);
}

function totalsOf(sales: CounterSaleRecord[], priceList: PriceList, products: DayProduct[]): PriceListTotals {
  const totals = emptyTotals();
  for (const sale of sales.filter(item => item.priceList === priceList)) {
    for (const payment of sale.payments) addMethod(totals.byMethod, payment);
    if (sale.lines.length === 0) {
      totals.total = roundMoney(totals.total + sale.totalAmount);
      totals.profit = roundMoney(totals.profit + sale.totalAmount - sale.totalCost);
    }
  }
  totals.total = roundMoney(totals.total + products.reduce((sum, product) => sum + product.totalPrice, 0));
  totals.profit = roundMoney(totals.profit + products.reduce((sum, product) => sum + product.profit, 0));
  return totals;
}

export function toBusinessDayView(
  businessDate: string,
  day: BusinessDay | null,
  sales: CounterSaleRecord[],
  today: string,
  reviewedByName: string | null,
  latestClosingId: string | null = null
): BusinessDayView {
  const retailProducts = productsOf(sales, 'RETAIL');
  const wholesaleProducts = productsOf(sales, 'WHOLESALE');
  const retail = totalsOf(sales, 'RETAIL', retailProducts);
  const wholesale = totalsOf(sales, 'WHOLESALE', wholesaleProducts);
  const byMethod: MethodTotal[] = [];
  for (const method of [...retail.byMethod, ...wholesale.byMethod]) {
    addMethod(byMethod, { ...method, amount: method.total });
  }
  const status = day?.status ?? 'UNREVIEWED';
  return {
    businessDate,
    status,
    editable: (day ?? BusinessDay.open(businessDate)).isEditable(today, latestClosingId),
    reviewedAt: day?.reviewedAt?.toISOString() ?? null,
    reviewedByName,
    totals: {
      retail,
      wholesale,
      byMethod,
      total: roundMoney(retail.total + wholesale.total),
      profit: roundMoney(retail.profit + wholesale.profit)
    },
    products: { retail: retailProducts, wholesale: wholesaleProducts }
  };
}

export function toBusinessDaySummary(
  day: BusinessDay,
  sales: CounterSaleRecord[],
  reviewedByName: string | null,
  today: string,
  latestClosingId: string | null
): BusinessDaySummary {
  const view = toBusinessDayView(day.businessDate, day, sales, today, reviewedByName, latestClosingId);
  return {
    businessDate: day.businessDate,
    status: day.status,
    editable: view.editable,
    total: view.totals.total,
    profit: view.totals.profit,
    byMethod: view.totals.byMethod,
    reviewedAt: view.reviewedAt,
    reviewedByName
  };
}
