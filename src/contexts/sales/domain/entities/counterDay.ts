import { BusinessDayClosedError } from '@/contexts/sales/domain/errors/businessDayClosed.error';
import { CounterProductNotFoundError } from '@/contexts/sales/domain/errors/counterProductNotFound.error';
import { BusinessDay } from '@/contexts/sales/domain/entities/businessDay';
import {
  addToCashPool,
  assertPayments,
  reducePools,
  type PaymentInput,
  type Pool,
  type RemovedAmount
} from '@/contexts/sales/domain/services/dayPools';

export type CounterLine = {
  productId: string;
  quantity: number;
  unitPriceCents: number;
};

export type CounterDayChange = {
  lines: CounterLine[];
  pools: Pool[];
  removed: RemovedAmount[];
};

const CASH = 'CASH';

export class CounterDay {
  private constructor(
    readonly day: BusinessDay,
    private readonly lines: CounterLine[],
    private readonly pools: Pool[]
  ) {}

  static open(businessDate: string): CounterDay {
    return new CounterDay(BusinessDay.open(businessDate), [], []);
  }

  static load(day: BusinessDay, lines: CounterLine[], pools: Pool[]): CounterDay {
    return new CounterDay(
      day,
      lines.map(line => ({ ...line })),
      pools.map(pool => ({ ...pool }))
    );
  }

  addCash(today: string, line: CounterLine, cashMethodId: string): CounterDay {
    this.assertOpen(today);
    const mergedLines = this.lines.map(item => ({ ...item }));
    const current = mergedLines.find(item => item.productId === line.productId);
    if (current) current.quantity += line.quantity;
    else mergedLines.push({ ...line });
    const amount = Math.round(line.quantity * (current?.unitPriceCents ?? line.unitPriceCents));
    return new CounterDay(this.day, mergedLines, addToCashPool(this.pools, { paymentMethodId: cashMethodId }, amount));
  }

  get products(): CounterLine[] {
    return this.lines.map(line => ({ ...line }));
  }

  get payments(): Pool[] {
    return this.pools.map(pool => ({ ...pool }));
  }

  record(today: string, lines: CounterLine[], payments: PaymentInput[]): CounterDay {
    this.assertOpen(today);
    const total = lines.reduce((sum, line) => sum + Math.round(line.quantity * line.unitPriceCents), 0);
    assertPayments(total, payments);
    const mergedLines = this.lines.map(line => ({ ...line }));
    for (const incoming of lines) {
      const current = mergedLines.find(line => line.productId === incoming.productId);
      if (current) current.quantity += incoming.quantity;
      else mergedLines.push({ ...incoming });
    }
    const mergedPools = this.pools.map(pool => ({ ...pool }));
    for (const payment of payments) {
      const current = mergedPools.find(pool => pool.paymentMethodId === payment.paymentMethodId);
      if (current) current.amountCents += payment.amountCents;
      else mergedPools.push({ ...payment });
    }
    return new CounterDay(this.day, mergedLines, mergedPools);
  }

  setQuantity(today: string, productId: string, quantity: number, cashMethodId: string): CounterDayChange {
    this.assertOpen(today);
    const line = this.lines.find(item => item.productId === productId);
    if (!line) throw new CounterProductNotFoundError();
    const difference = Math.round((quantity - line.quantity) * line.unitPriceCents);
    const lines = this.lines
      .map(item => (item.productId === productId ? { ...item, quantity } : { ...item }))
      .filter(item => item.quantity > 0);
    if (difference >= 0) {
      return { lines, pools: addToCashPool(this.pools, { paymentMethodId: cashMethodId }, difference), removed: [] };
    }
    const reduced = reducePools(this.pools, -difference);
    return { lines, pools: reduced.pools, removed: reduced.removed };
  }

  removeProduct(today: string, productId: string): CounterDayChange {
    this.assertOpen(today);
    const line = this.lines.find(item => item.productId === productId);
    if (!line) throw new CounterProductNotFoundError();
    const reduced = reducePools(this.pools, Math.round(line.quantity * line.unitPriceCents));
    return {
      lines: this.lines.filter(item => item.productId !== productId),
      pools: reduced.pools,
      removed: reduced.removed
    };
  }

  private assertOpen(today: string): void {
    if (!this.day.isEditable(today)) {
      throw new BusinessDayClosedError();
    }
  }
}

export const cashCode = CASH;
