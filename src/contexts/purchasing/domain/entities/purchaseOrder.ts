import { InvalidPurchaseQuantityError } from '@/contexts/purchasing/domain/errors/invalidPurchaseQuantity.error';
import { ProductWithoutCostError } from '@/contexts/purchasing/domain/errors/productWithoutCost.error';
import { PurchaseLineNameInvalidError } from '@/contexts/purchasing/domain/errors/purchaseLineNameInvalid.error';
import { PurchaseOrderEmptyError } from '@/contexts/purchasing/domain/errors/purchaseOrderEmpty.error';
import { PurchaseOrderNotEditableError } from '@/contexts/purchasing/domain/errors/purchaseOrderNotEditable.error';
import { PurchaseStockInvalidError } from '@/contexts/purchasing/domain/errors/purchaseStockInvalid.error';
import { itemNames } from '@/shared/domain/itemName';

export type PurchaseOrderLine = {
  productId: string;
  productCode: string;
  brandName: string;
  catalogName: string;
  itemName: string;
  unitCost: number;
  quantity: number;
};

export type PurchaseOrderStock = {
  productId: string;
  productCode: string;
  brandName: string;
  productName: string;
  itemName: string;
  quantity: number;
};

export type PurchaseOrderPrimitives = {
  id: string;
  supplierId: string;
  lines: PurchaseOrderLine[];
  stock: PurchaseOrderStock[];
  lineCount: number;
  totalCost: number;
  createdAt: string;
};

export class PurchaseOrder {
  private constructor(
    readonly id: string,
    readonly supplierId: string,
    private _lines: PurchaseOrderLine[] | null,
    private _stock: PurchaseOrderStock[],
    private _lineCount: number,
    private _totalCost: number,
    readonly createdAt: Date
  ) {}

  get lines(): PurchaseOrderLine[] {
    return this._lines ? this._lines.map(line => ({ ...line })) : [];
  }

  get stock(): PurchaseOrderStock[] {
    return this._stock.map(entry => ({ ...entry }));
  }

  get hasLines(): boolean {
    return this._lines !== null;
  }

  get lineCount(): number {
    return this._lineCount;
  }

  get totalCost(): number {
    return this._totalCost;
  }

  static create(
    id: string,
    supplierId: string,
    lines: PurchaseOrderLine[],
    createdAt: Date,
    stock: PurchaseOrderStock[] = []
  ): PurchaseOrder {
    const normalized = normalizeLines(lines);
    const totalCost = roundMoney(normalized.reduce((sum, line) => sum + lineCost(line), 0));
    return new PurchaseOrder(id, supplierId, normalized, normalizeStock(stock), normalized.length, totalCost, createdAt);
  }

  static rehydrate(params: {
    id: string;
    supplierId: string;
    lines: PurchaseOrderLine[] | null;
    stock?: PurchaseOrderStock[];
    lineCount: number;
    totalCost: number;
    createdAt: Date;
  }): PurchaseOrder {
    return new PurchaseOrder(
      params.id,
      params.supplierId,
      params.lines ? params.lines.map(line => ({ ...line })) : null,
      (params.stock ?? []).map(entry => ({ ...entry })),
      params.lineCount,
      params.totalCost,
      params.createdAt
    );
  }

  dropLines(): void {
    this._lines = null;
  }

  replaceLines(lines: PurchaseOrderLine[]): void {
    if (!this.hasLines) {
      throw new PurchaseOrderNotEditableError();
    }
    const normalized = normalizeLines(lines);
    this._lines = normalized;
    this._lineCount = normalized.length;
    this._totalCost = roundMoney(normalized.reduce((sum, line) => sum + lineCost(line), 0));
  }

  replaceStock(stock: PurchaseOrderStock[]): void {
    if (!this.hasLines) {
      throw new PurchaseOrderNotEditableError();
    }
    this._stock = normalizeStock(stock);
  }

  toPrimitives(): PurchaseOrderPrimitives {
    return {
      id: this.id,
      supplierId: this.supplierId,
      lines: this.lines,
      stock: this.stock,
      lineCount: this._lineCount,
      totalCost: this._totalCost,
      createdAt: this.createdAt.toISOString()
    };
  }
}

export function lineCost(line: Pick<PurchaseOrderLine, 'unitCost' | 'quantity'>): number {
  return roundMoney(line.unitCost * line.quantity);
}

function normalizeLines(lines: PurchaseOrderLine[]): PurchaseOrderLine[] {
  if (lines.length === 0) {
    throw new PurchaseOrderEmptyError();
  }
  const merged: PurchaseOrderLine[] = [];
  for (const line of lines) {
    if (!Number.isInteger(line.quantity) || line.quantity < 1) {
      throw new InvalidPurchaseQuantityError();
    }
    if (!(line.unitCost > 0)) {
      throw new ProductWithoutCostError(line.productId);
    }
    const names = itemNames(line.catalogName, line.itemName.trim() || line.catalogName);
    if (!names.catalogName) {
      throw new PurchaseLineNameInvalidError();
    }
    const normalized = { ...line, catalogName: names.catalogName, itemName: names.itemName };
    const sameName = normalized.itemName.toLocaleLowerCase('es-CO');
    const existing = merged.find(
      item => item.productId === normalized.productId && item.itemName.toLocaleLowerCase('es-CO') === sameName
    );
    if (existing) {
      existing.quantity += normalized.quantity;
    } else {
      merged.push(normalized);
    }
  }
  return merged;
}

function normalizeStock(stock: PurchaseOrderStock[]): PurchaseOrderStock[] {
  const normalized: PurchaseOrderStock[] = [];
  for (const entry of stock) {
    if (!Number.isInteger(entry.quantity) || entry.quantity < 0) {
      throw new PurchaseStockInvalidError();
    }
    const names = itemNames(entry.productName, entry.itemName.trim() || entry.productName);
    if (!names.catalogName) {
      throw new PurchaseStockInvalidError();
    }
    const item = { ...entry, productName: names.catalogName, itemName: names.itemName };
    const key = `${item.productId}:${item.itemName.toLocaleLowerCase('es-CO')}`;
    if (normalized.some(existing => `${existing.productId}:${existing.itemName.toLocaleLowerCase('es-CO')}` === key)) {
      throw new PurchaseStockInvalidError();
    }
    normalized.push(item);
  }
  return normalized;
}

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}
