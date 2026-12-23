import { BusinessDayClosedError } from '@/contexts/sales/domain/errors/businessDayClosed.error';
import { CounterProductNotFoundError } from '@/contexts/sales/domain/errors/counterProductNotFound.error';
import { BusinessDay } from '@/contexts/sales/domain/entities/businessDay';
import { lineTotalCents } from '@/contexts/sales/domain/services/lineTotal';
import {
  addToCashPool,
  assertPayments,
  reducePools,
  type PaymentInput,
  type Pool,
  type RemovedAmount
} from '@/contexts/sales/domain/services/dayPools';

export type CounterLineInput = {
  productId: string;
  quantity: number;
  unitPriceCents: number;
};

export type CounterLine = CounterLineInput & {
  amountCents: number;
  storedLineId?: string;
};

export type CounterDayChange = {
  lines: CounterLine[];
  pools: Pool[];
  removed: RemovedAmount[];
};

const CASH = 'CASH';

function priced(line: CounterLineInput): CounterLine {
  return { ...line, amountCents: lineTotalCents(line.unitPriceCents, line.quantity) };
}

/** Joins the quantity to the product's line only when that keeps the amount already charged. */
export function appendLine<T extends CounterLine>(lines: T[], incoming: T): void {
  const current = lines.find(
    line => line.productId === incoming.productId && line.unitPriceCents === incoming.unitPriceCents
  );
  if (current) {
    const quantity = Math.round((current.quantity + incoming.quantity) * 1000) / 1000;
    const amountCents = current.amountCents + incoming.amountCents;
    if (lineTotalCents(current.unitPriceCents, quantity) === amountCents) {
      current.quantity = quantity;
      current.amountCents = amountCents;
      return;
    }
  }
  lines.push({ ...incoming });
}

export class CounterDay {
  private constructor(
    readonly day: BusinessDay,
    private readonly lines: CounterLine[],
    private readonly pools: Pool[],
    private readonly latestClosingId: string | null
  ) {}

  static open(businessDate: string, latestClosingId: string | null = null): CounterDay {
    return new CounterDay(BusinessDay.open(businessDate), [], [], latestClosingId);
  }

  static load(day: BusinessDay, lines: CounterLine[], pools: Pool[], latestClosingId: string | null = null): CounterDay {
    return new CounterDay(
      day,
      lines.map(line => ({ ...line })),
      pools.map(pool => ({ ...pool })),
      latestClosingId
    );
  }

  addCash(today: string, line: CounterLineInput, cashMethodId: string): CounterDay {
    this.assertOpen(today);
    const mergedLines = this.lines.map(item => ({ ...item }));
    const current = mergedLines.find(item => item.productId === line.productId);
    const added = priced({ ...line, unitPriceCents: current?.unitPriceCents ?? line.unitPriceCents });
    appendLine(mergedLines, added);
    return new CounterDay(
      this.day,
      mergedLines,
      addToCashPool(this.pools, { paymentMethodId: cashMethodId }, added.amountCents),
      this.latestClosingId
    );
  }

  get products(): CounterLine[] {
    return this.lines.map(line => ({ ...line }));
  }

  get payments(): Pool[] {
    return this.pools.map(pool => ({ ...pool }));
  }

  record(today: string, lines: CounterLineInput[], payments: PaymentInput[]): CounterDay {
    this.assertOpen(today);
    const incomingLines = lines.map(priced);
    const total = incomingLines.reduce((sum, line) => sum + line.amountCents, 0);
    assertPayments(total, payments);
    const mergedLines = this.lines.map(line => ({ ...line }));
    for (const incoming of incomingLines) appendLine(mergedLines, incoming);
    const mergedPools = this.pools.map(pool => ({ ...pool }));
    for (const payment of payments) {
      const current = mergedPools.find(pool => pool.paymentMethodId === payment.paymentMethodId);
      if (current) current.amountCents += payment.amountCents;
      else mergedPools.push({ ...payment });
    }
    return new CounterDay(this.day, mergedLines, mergedPools, this.latestClosingId);
  }

  setQuantity(today: string, productId: string, quantity: number, cashMethodId: string): CounterDayChange {
    this.assertOpen(today);
    const line = this.lines.find(item => item.productId === productId);
    if (!line) throw new CounterProductNotFoundError();
    const next = { ...line, ...priced({ productId, quantity, unitPriceCents: line.unitPriceCents }) };
    const difference = next.amountCents - this.amountOf(productId);
    const lines = this.lines
      .filter(item => item === line || item.productId !== productId)
      .map(item => (item === line ? next : { ...item }))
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
    const reduced = reducePools(this.pools, this.amountOf(productId));
    return {
      lines: this.lines.filter(item => item.productId !== productId),
      pools: reduced.pools,
      removed: reduced.removed
    };
  }

  private amountOf(productId: string): number {
    return this.lines
      .filter(item => item.productId === productId)
      .reduce((sum, item) => sum + item.amountCents, 0);
  }

  private assertOpen(today: string): void {
    if (!this.day.isEditable(today, this.latestClosingId)) {
      throw new BusinessDayClosedError();
    }
  }
}

export const cashCode = CASH;
