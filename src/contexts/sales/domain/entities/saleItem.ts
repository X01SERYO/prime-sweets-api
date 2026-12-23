import { InvalidSaleError } from '@/contexts/sales/domain/errors/invalidSale.error';
import { InvalidQuantityError } from '@/contexts/sales/domain/errors/invalidQuantity.error';
import { exactLineCents, lineTotalCents } from '@/contexts/sales/domain/services/lineTotal';
import { fromCents, toCents } from '@/contexts/sales/domain/services/saleQuantity';
import { itemNames } from '@/shared/domain/itemName';

export function isSellableQuantity(quantity: number): boolean {
  if (!Number.isFinite(quantity) || quantity <= 0) {
    return false;
  }
  const thousandths = Math.round(quantity * 1000);
  return Math.abs(quantity * 1000 - thousandths) < 1e-6;
}

export type SaleItemPrimitives = {
  id: string;
  productId: string;
  productCode: string;
  catalogName: string;
  itemName: string;
  quantity: number;
  unitPrice: number;
  unitCost: number;
  totalPrice: number;
  profit: number;
  createdAt: string;
};

export class SaleItem {
  private constructor(
    readonly id: string,
    readonly productId: string,
    private _productCode: string,
    private _itemName: string,
    private _catalogName: string,
    private _quantity: number,
    readonly unitPrice: number,
    readonly unitCost: number,
    readonly createdAt: Date,
    readonly keepsExactValue: boolean
  ) {}

  get productCode(): string {
    return this._productCode;
  }

  get itemName(): string {
    return this._itemName;
  }

  get catalogName(): string {
    return this._catalogName;
  }

  get quantity(): number {
    return this._quantity;
  }

  get totalPrice(): number {
    const price = toCents(this.unitPrice);
    return fromCents(this.keepsExactValue ? exactLineCents(price, this._quantity) : lineTotalCents(price, this._quantity));
  }

  get profit(): number {
    return Math.round((this.totalPrice - this.unitCost * this._quantity) * 100) / 100;
  }

  static create(params: {
    id: string;
    productId: string;
    productCode?: string;
    itemName: string;
    catalogName?: string;
    quantity: number;
    unitPrice: number;
    unitCost: number;
    createdAt?: Date;
    keepsExactValue?: boolean;
  }): SaleItem {
    const trimmedId = params.id?.trim();
    if (!trimmedId) {
      throw new InvalidSaleError('Sale item id cannot be empty');
    }

    const trimmedProductId = params.productId?.trim();
    if (!trimmedProductId) {
      throw new InvalidSaleError('Sale item productId cannot be empty');
    }

    const trimmedItemName = params.itemName?.trim();
    if (!trimmedItemName) {
      throw new InvalidSaleError('Sale item name cannot be empty');
    }

    if (!isSellableQuantity(params.quantity)) {
      throw new InvalidQuantityError('Quantity must be greater than 0');
    }

    if (typeof params.unitPrice !== 'number' || Number.isNaN(params.unitPrice) || params.unitPrice < 0) {
      throw new InvalidSaleError('Unit price must be a number greater than or equal to 0');
    }

    if (typeof params.unitCost !== 'number' || Number.isNaN(params.unitCost) || params.unitCost < 0) {
      throw new InvalidSaleError('Unit cost must be a number greater than or equal to 0');
    }

    const names = itemNames(params.catalogName?.trim() || trimmedItemName, trimmedItemName);

    return new SaleItem(
      trimmedId,
      trimmedProductId,
      params.productCode?.trim() ?? '',
      names.itemName,
      names.catalogName,
      params.quantity,
      params.unitPrice,
      params.unitCost,
      params.createdAt ?? new Date(),
      params.keepsExactValue ?? false
    );
  }

  withExactValue(): SaleItem {
    return new SaleItem(
      this.id,
      this.productId,
      this._productCode,
      this._itemName,
      this._catalogName,
      this._quantity,
      this.unitPrice,
      this.unitCost,
      this.createdAt,
      true
    );
  }

  updateQuantity(newQuantity: number): SaleItem {
    if (!isSellableQuantity(newQuantity)) {
      throw new InvalidQuantityError('Quantity must be greater than 0');
    }

    return new SaleItem(
      this.id,
      this.productId,
      this._productCode,
      this._itemName,
      this._catalogName,
      newQuantity,
      this.unitPrice,
      this.unitCost,
      this.createdAt,
      this.keepsExactValue
    );
  }

  updateItemName(newItemName: string): SaleItem {
    const trimmed = newItemName?.trim();
    if (!trimmed) {
      throw new InvalidSaleError('Sale item name cannot be empty');
    }
    const names = itemNames(this._catalogName, trimmed);

    return new SaleItem(
      this.id,
      this.productId,
      this._productCode,
      names.itemName,
      names.catalogName,
      this._quantity,
      this.unitPrice,
      this.unitCost,
      this.createdAt,
      this.keepsExactValue
    );
  }

  toPrimitives(): SaleItemPrimitives {
    return {
      id: this.id,
      productId: this.productId,
      productCode: this._productCode,
      itemName: this._itemName,
      catalogName: this._catalogName,
      quantity: this._quantity,
      unitPrice: this.unitPrice,
      unitCost: this.unitCost,
      totalPrice: this.totalPrice,
      profit: this.profit,
      createdAt: this.createdAt.toISOString()
    };
  }
}
