import { CounterSaleType, RetailDayItem, RetailProductSnapshot } from './retailDayItem';
import { RetailDayAlreadyReviewedError } from '@/contexts/retail-sales/domain/errors/retailDayAlreadyReviewed.error';
import { RetailDayClosedError } from '@/contexts/retail-sales/domain/errors/retailDayClosed.error';
import { RetailItemNotFoundError } from '@/contexts/retail-sales/domain/errors/retailItemNotFound.error';

export enum RetailDayStatus {
  Unreviewed = 'UNREVIEWED',
  Reviewed = 'REVIEWED',
}

export enum RetailPaymentSplit {
  Cash = 'CASH',
  Nequi = 'NEQUI',
}

export type RetailDayPrimitives = {
  id: string;
  businessDate: string;
  status: RetailDayStatus;
  totalAmount: number;
  totalProfit: number;
  items: ReturnType<RetailDayItem['toPrimitives']>[];
  reviewedAt: string | null;
  reviewedBy: string | null;
};

export type CounterGroupTotals = {
  byMethod: Record<string, number>;
  total: number;
  profit: number;
};

export type CounterDayTotals = CounterGroupTotals & {
  retail: CounterGroupTotals;
  wholesale: CounterGroupTotals;
};

type RetailDayState = {
  status: RetailDayStatus;
  items: RetailDayItem[];
  totalAmount: number;
  totalProfit: number;
  reviewedAt: Date | null;
  reviewedBy: string | null;
};

export class RetailDay {
  private constructor(
    readonly id: string,
    readonly businessDate: string,
    private readonly state: RetailDayState
  ) {}

  get status(): RetailDayStatus {
    return this.state.status;
  }

  get items(): RetailDayItem[] {
    return [...this.state.items];
  }

  get totalAmount(): number {
    return this.state.totalAmount;
  }

  get totalProfit(): number {
    return this.state.totalProfit;
  }

  cashAmount(cashMethodId: string): number {
    return amountFor(this.state.items, cashMethodId);
  }

  nequiAmount(nequiMethodId: string): number {
    return amountFor(this.state.items, nequiMethodId);
  }

  get reviewedAt(): Date | null {
    return this.state.reviewedAt;
  }

  get reviewedBy(): string | null {
    return this.state.reviewedBy;
  }

  isEditable(today: string): boolean {
    return this.businessDate === today && this.state.status === RetailDayStatus.Unreviewed;
  }

  static create(id: string, today: string): RetailDay {
    return new RetailDay(id, today, {
      status: RetailDayStatus.Unreviewed,
      items: [],
      totalAmount: 0,
      totalProfit: 0,
      reviewedAt: null,
      reviewedBy: null,
    });
  }

  static rehydrate(params: {
    id: string;
    businessDate: string;
    status: RetailDayStatus;
    items: RetailDayItem[];
    totalAmount: number;
    totalProfit: number;
    reviewedAt: Date | null;
    reviewedBy: string | null;
  }): RetailDay {
    return new RetailDay(params.id, params.businessDate, {
      status: params.status,
      items: params.items,
      totalAmount: params.totalAmount,
      totalProfit: params.totalProfit,
      reviewedAt: params.reviewedAt,
      reviewedBy: params.reviewedBy,
    });
  }

  itemsOf(saleType: CounterSaleType): RetailDayItem[] {
    return this.state.items.filter((item) => item.saleType === saleType);
  }

  totals(): CounterDayTotals {
    if (this.state.items.length === 0) {
      const stored = { byMethod: {}, total: this.state.totalAmount, profit: this.state.totalProfit };
      return { ...stored, retail: stored, wholesale: emptyGroupTotals() };
    }
    return {
      ...groupTotals(this.state.items),
      retail: groupTotals(this.itemsOf(CounterSaleType.Retail)),
      wholesale: groupTotals(this.itemsOf(CounterSaleType.Wholesale)),
    };
  }

  addProduct(
    snapshot: RetailProductSnapshot,
    quantity: number,
    today: string,
    paymentMethodId: string,
    saleType: CounterSaleType = CounterSaleType.Retail
  ): RetailDay {
    this.assertEditable(today);
    const matches = (item: RetailDayItem) => item.matches(snapshot.productId, saleType, paymentMethodId);
    const existing = this.state.items.find(matches);
    if (existing) {
      const items = this.state.items.map((item) => (matches(item) ? item.withAddedQuantity(quantity) : item));
      return this.withItems(items);
    }
    const created = RetailDayItem.fromSnapshot(snapshot, quantity, paymentMethodId, saleType);
    return this.withItems([...this.state.items, created]);
  }

  setQuantity(
    productId: string,
    quantity: number,
    today: string,
    paymentMethodId: string,
    saleType: CounterSaleType = CounterSaleType.Retail
  ): RetailDay {
    this.assertEditable(today);
    const matches = (item: RetailDayItem) => item.matches(productId, saleType, paymentMethodId);
    if (!this.state.items.some(matches)) {
      throw new RetailItemNotFoundError(productId);
    }
    const items = this.state.items.map((item) => (matches(item) ? item.withQuantity(quantity) : item));
    return this.withItems(items);
  }

  removeItem(
    productId: string,
    today: string,
    paymentMethodId?: string,
    saleType: CounterSaleType = CounterSaleType.Retail
  ): { day: RetailDay; becameEmpty: boolean } {
    this.assertEditable(today);
    const matches = (item: RetailDayItem) => item.matches(productId, saleType, paymentMethodId);
    if (!this.state.items.some(matches)) {
      throw new RetailItemNotFoundError(productId);
    }
    const items = this.state.items.filter((item) => !matches(item));
    return { day: this.withItems(items), becameEmpty: items.length === 0 };
  }

  review(userId: string, now: Date): RetailDay {
    if (this.state.status === RetailDayStatus.Reviewed) {
      throw new RetailDayAlreadyReviewedError(this.businessDate);
    }
    return new RetailDay(this.id, this.businessDate, {
      ...this.state,
      status: RetailDayStatus.Reviewed,
      reviewedAt: now,
      reviewedBy: userId,
    });
  }

  toPrimitives(): RetailDayPrimitives {
    return {
      id: this.id,
      businessDate: this.businessDate,
      status: this.state.status,
      totalAmount: this.state.totalAmount,
      totalProfit: this.state.totalProfit,
      items: this.state.items.map((item) => item.toPrimitives()),
      reviewedAt: this.state.reviewedAt?.toISOString() ?? null,
      reviewedBy: this.state.reviewedBy,
    };
  }

  private assertEditable(today: string): void {
    if (!this.isEditable(today)) {
      throw new RetailDayClosedError(this.businessDate);
    }
  }

  private withItems(items: RetailDayItem[]): RetailDay {
    const totalAmount = roundMoney(items.reduce((sum, item) => sum + item.totalPrice, 0));
    const totalProfit = roundMoney(items.reduce((sum, item) => sum + item.profit, 0));
    return new RetailDay(this.id, this.businessDate, {
      ...this.state,
      items,
      totalAmount,
      totalProfit,
    });
  }
}

function amountFor(items: RetailDayItem[], methodId: string): number {
  return roundMoney(
    items
      .filter((item) => item.paymentMethodId === methodId)
      .reduce((sum, item) => sum + item.totalPrice, 0)
  );
}

function groupTotals(items: RetailDayItem[]): CounterGroupTotals {
  const byMethod: Record<string, number> = {};
  for (const item of items) {
    byMethod[item.paymentMethodId] = roundMoney((byMethod[item.paymentMethodId] ?? 0) + item.totalPrice);
  }
  return {
    byMethod,
    total: roundMoney(items.reduce((sum, item) => sum + item.totalPrice, 0)),
    profit: roundMoney(items.reduce((sum, item) => sum + item.profit, 0)),
  };
}

function emptyGroupTotals(): CounterGroupTotals {
  return { byMethod: {}, total: 0, profit: 0 };
}

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}
