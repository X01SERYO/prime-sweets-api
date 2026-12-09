import { InvalidRetailQuantityError } from '@/contexts/retail-sales/domain/errors/invalidRetailQuantity.error';
import { ProductWithoutRetailPriceError } from '@/contexts/retail-sales/domain/errors/productWithoutRetailPrice.error';

export enum CounterSaleType {
  Retail = 'RETAIL',
  Wholesale = 'WHOLESALE',
}

export type RetailDayItemPrimitives = {
  productId: string;
  productCode: string;
  brandName: string;
  productName: string;
  saleType: CounterSaleType;
  unitPrice: number;
  unitCost: number | null;
  quantity: number;
  totalPrice: number;
  profit: number;
  hasCost: boolean;
  paymentMethodId: string;
};

export type RetailProductSnapshot = {
  productId: string;
  productCode: string;
  brandName: string;
  productName: string;
  unitPrice: number;
  unitCost: number | null;
};

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

export function isRetailQuantity(quantity: number): boolean {
  return Number.isInteger(quantity) && quantity >= 1;
}

export function isWholesaleQuantity(quantity: number): boolean {
  if (!Number.isFinite(quantity) || quantity <= 0) {
    return false;
  }
  const thousandths = Math.round(quantity * 1000);
  return Math.abs(quantity * 1000 - thousandths) < 1e-6;
}

export function isCounterQuantity(quantity: number, saleType: CounterSaleType = CounterSaleType.Retail): boolean {
  return saleType === CounterSaleType.Wholesale ? isWholesaleQuantity(quantity) : isRetailQuantity(quantity);
}

function roundQuantity(quantity: number): number {
  return Math.round(quantity * 1000) / 1000;
}

export class RetailDayItem {
  private constructor(
    readonly productId: string,
    readonly productCode: string,
    readonly brandName: string,
    readonly productName: string,
    readonly saleType: CounterSaleType,
    readonly unitPrice: number,
    readonly unitCost: number | null,
    private readonly _quantity: number,
    readonly paymentMethodId: string
  ) {}

  get quantity(): number {
    return this._quantity;
  }

  get hasCost(): boolean {
    return this.unitCost !== null && this.unitCost > 0;
  }

  get totalPrice(): number {
    return roundMoney(this.unitPrice * this._quantity);
  }

  get profit(): number {
    if (!this.hasCost || this.unitCost === null) {
      return 0;
    }
    return roundMoney((this.unitPrice - this.unitCost) * this._quantity);
  }

  matches(productId: string, saleType: CounterSaleType, paymentMethodId?: string): boolean {
    return (
      this.productId === productId &&
      this.saleType === saleType &&
      (paymentMethodId === undefined || this.paymentMethodId === paymentMethodId)
    );
  }

  static fromSnapshot(
    snapshot: RetailProductSnapshot,
    quantity: number,
    paymentMethodId: string,
    saleType: CounterSaleType = CounterSaleType.Retail
  ): RetailDayItem {
    if (!(snapshot.unitPrice > 0)) {
      throw new ProductWithoutRetailPriceError(snapshot.productId);
    }
    assertCounterQuantity(quantity, saleType);
    return new RetailDayItem(
      snapshot.productId,
      snapshot.productCode,
      snapshot.brandName,
      snapshot.productName,
      saleType,
      snapshot.unitPrice,
      snapshot.unitCost,
      roundQuantity(quantity),
      paymentMethodId
    );
  }

  withAddedQuantity(quantity: number): RetailDayItem {
    assertCounterQuantity(quantity, this.saleType);
    return this.withQuantity(this._quantity + quantity);
  }

  withQuantity(quantity: number): RetailDayItem {
    assertCounterQuantity(quantity, this.saleType);
    return new RetailDayItem(
      this.productId,
      this.productCode,
      this.brandName,
      this.productName,
      this.saleType,
      this.unitPrice,
      this.unitCost,
      roundQuantity(quantity),
      this.paymentMethodId
    );
  }

  toPrimitives(): RetailDayItemPrimitives {
    return {
      productId: this.productId,
      productCode: this.productCode,
      brandName: this.brandName,
      productName: this.productName,
      saleType: this.saleType,
      unitPrice: this.unitPrice,
      unitCost: this.unitCost,
      quantity: this._quantity,
      totalPrice: this.totalPrice,
      profit: this.profit,
      hasCost: this.hasCost,
      paymentMethodId: this.paymentMethodId,
    };
  }
}

function assertCounterQuantity(quantity: number, saleType: CounterSaleType): void {
  if (!isCounterQuantity(quantity, saleType)) {
    throw new InvalidRetailQuantityError();
  }
}
