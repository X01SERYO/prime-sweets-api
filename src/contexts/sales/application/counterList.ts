import { IdGenerator } from '@/shared/application/ports/idGenerator';
import { appendLine, CounterDay } from '@/contexts/sales/domain/entities/counterDay';
import { BusinessDay } from '@/contexts/sales/domain/entities/businessDay';
import { PriceList } from '@/contexts/sales/domain/priceList';
import { fromCents, toCents } from '@/contexts/sales/domain/services/saleQuantity';
import { exactLineCents, lineTotalCents, wasRounded } from '@/contexts/sales/domain/services/lineTotal';
import { Pool } from '@/contexts/sales/domain/services/dayPools';
import { CounterLineRecord, CounterSaleRecord } from '@/contexts/sales/application/ports/outbound/counterSale.repository';
import { PaymentMethodRecord } from '@/contexts/sales/application/ports/outbound/paymentMethod.repository';

export type FrozenLine = {
  storedLineId?: string;
  amountCents: number;
  productId: string;
  productCode: string;
  brandName: string;
  productName: string;
  quantity: number;
  unitPrice: number;
  unitCost: number | null;
  createdAt: Date;
};

/** Value charged for each line of a stored sale. */
export function chargedLinesOf(sale: CounterSaleRecord): (CounterLineRecord & { amountCents: number })[] {
  const rounded = wasRounded(
    sale.lines.map(line => ({ unitPriceCents: toCents(line.unitPrice), quantity: line.quantity })),
    toCents(sale.totalAmount)
  );
  const valueOf = rounded ? lineTotalCents : exactLineCents;
  return sale.lines.map(line => ({ ...line, amountCents: valueOf(toCents(line.unitPrice), line.quantity) }));
}

export function linesOf(sales: CounterSaleRecord[], priceList: PriceList): FrozenLine[] {
  const lines: (FrozenLine & { unitPriceCents: number })[] = [];
  const ordered = sales
    .filter(sale => sale.priceList === priceList && sale.lines.length > 0)
    .flatMap(chargedLinesOf)
    .sort((left, right) => left.createdAt.getTime() - right.createdAt.getTime());
  for (const line of ordered) {
    const { id, ...frozen } = line;
    appendLine(lines, { ...frozen, storedLineId: id, unitPriceCents: toCents(line.unitPrice) });
  }
  return lines.map(({ unitPriceCents: _unitPriceCents, ...line }) => line);
}

export function poolsOf(sales: CounterSaleRecord[], priceList: PriceList): Pool[] {
  const pools = new Map<string, Pool>();
  for (const sale of sales.filter(item => item.priceList === priceList)) {
    for (const payment of sale.payments) {
      const current = pools.get(payment.paymentMethodId);
      if (current) current.amountCents += toCents(payment.amount);
      else pools.set(payment.paymentMethodId, {
        paymentMethodId: payment.paymentMethodId,
        code: payment.code,
        amountCents: toCents(payment.amount)
      });
    }
  }
  return [...pools.values()];
}

export function counterDayOf(
  day: BusinessDay,
  sales: CounterSaleRecord[],
  priceList: PriceList,
  latestClosingId: string | null = null
): CounterDay {
  return CounterDay.load(
    day,
    linesOf(sales, priceList).map(line => ({
      productId: line.productId,
      quantity: line.quantity,
      unitPriceCents: toCents(line.unitPrice),
      amountCents: line.amountCents,
      storedLineId: line.storedLineId
    })),
    poolsOf(sales, priceList),
    latestClosingId
  );
}

export function saleFromLines(params: {
  ids: IdGenerator;
  sellerId: string;
  customerId: string;
  priceList: PriceList;
  businessDate: string;
  lines: FrozenLine[];
  pools: Pool[];
  methods: PaymentMethodRecord[];
  now: Date;
}): CounterSaleRecord | null {
  if (params.lines.length === 0) return null;
  const lines = params.lines.map(line => ({
    id: params.ids.next(),
    productId: line.productId,
    productCode: line.productCode,
    brandName: line.brandName,
    productName: line.productName,
    quantity: line.quantity,
    unitPrice: line.unitPrice,
    unitCost: line.unitCost,
    createdAt: line.createdAt
  }));
  const payments = params.pools
    .filter(pool => pool.amountCents > 0)
    .map(pool => {
      const method = params.methods.find(item => item.id === pool.paymentMethodId);
      return {
        id: params.ids.next(),
        paymentMethodId: pool.paymentMethodId,
        code: pool.code,
        name: method?.name ?? pool.code,
        amount: fromCents(pool.amountCents)
      };
    });
  return {
    id: params.ids.next(),
    sellerId: params.sellerId,
    customerId: params.customerId,
    priceList: params.priceList,
    businessDate: params.businessDate,
    lines,
    payments,
    totalAmount: fromCents(params.lines.reduce((sum, line) => sum + line.amountCents, 0)),
    totalCost: Math.round(lines.reduce((sum, line) => sum + (line.unitCost ?? 0) * line.quantity, 0) * 100) / 100,
    createdAt: params.now,
    confirmedAt: params.now
  };
}
