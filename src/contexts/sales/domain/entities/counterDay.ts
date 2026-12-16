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

  get products(): CounterLine[] {
    return this.lines.map(line => ({ ...line }));
  }

  get payments(): Pool[] {
    return this.pools.map(pool => ({ ...pool }));
  }

  record(today: string, lines: CounterLine[], payments: PaymentInput[]): CounterDay {
    this.assertOpen(today);
    const total = lines.reduce((sum, line) => sum + line.quantity * line.unitPriceCents, 0);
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
    const difference = (quantity - line.quantity) * line.unitPriceCents;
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
    const reduced = reducePools(this.pools, line.quantity * line.unitPriceCents);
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
