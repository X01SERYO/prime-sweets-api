import { Sale, SaleStatus } from '@/contexts/sales/domain/entities/sale';
import { InvalidSaleError } from '@/contexts/sales/domain/errors/invalidSale.error';
import { SaleItem } from '@/contexts/sales/domain/entities/saleItem';
import { wasRounded } from '@/contexts/sales/domain/services/lineTotal';
import { toCents } from '@/contexts/sales/domain/services/saleQuantity';
import { InvoiceEntity } from './invoice.entity';
import { SaleEntity } from './sale.entity';
import { SaleItemEntity } from './saleItem.entity';
import { randomUUID } from 'crypto';

function toSaleStatus(status: string): SaleStatus {
  if (status === 'DRAFT' || status === 'CONFIRMED' || status === 'VOIDED') {
    return status;
  }

  throw new InvalidSaleError(`Unknown sale status: ${status}`);
}

export class SaleMapper {
  static toDomain(entity: SaleEntity): Sale {
    const rows = entity.items ?? [];
    const keepsExactValue = !wasRounded(
      rows.map((row) => ({ unitPriceCents: toCents(Number(row.unitPrice)), quantity: Number(row.quantity) })),
      toCents(Number(entity.totalAmount))
    );
    const items = rows.map((itemEntity) =>
      SaleItem.create({
        id: itemEntity.id,
        productId: itemEntity.productId,
        productCode: itemEntity.productCode,
        catalogName: itemEntity.catalogName,
        itemName: itemEntity.itemName,
        quantity: Number(itemEntity.quantity),
        unitPrice: Number(itemEntity.unitPrice),
        unitCost: itemEntity.unitCost == null ? 0 : Number(itemEntity.unitCost),
        createdAt: itemEntity.createdAt,
        keepsExactValue
      })
    );

    return Sale.create({
      id: entity.id,
      sellerId: entity.sellerId,
      customerId: entity.customerId,
      businessDate: String(entity.businessDate).slice(0, 10),
      deliveryDate: String(entity.deliveryDate).slice(0, 10),
      status: toSaleStatus(entity.status),
      invoiceNumber: entity.invoice?.number ?? null,
      invoiceBusinessDate: entity.invoice?.issuedOn ? String(entity.invoice.issuedOn).slice(0, 10) : null,
      items,
      createdAt: entity.createdAt,
      confirmedAt: entity.confirmedAt,
      voidedAt: entity.voidedAt
    });
  }

  static toEntity(sale: Sale): SaleEntity {
    const primitives = sale.toPrimitives();

    const entity = new SaleEntity();
    entity.id = primitives.id;
    entity.sellerId = primitives.sellerId;
    entity.customerId = primitives.customerId;
    entity.channel = 'ROUTE';
    entity.priceList = 'WHOLESALE';
    entity.businessDate = primitives.businessDate;
    entity.deliveryDate = primitives.deliveryDate;
    entity.status = primitives.status;
    entity.invoice = primitives.invoiceNumber
      ? Object.assign(new InvoiceEntity(), {
          id: randomUUID(),
          saleId: primitives.id,
          sequenceId: primitives.deliveryDate,
          number: primitives.invoiceNumber,
          issuedOn: primitives.invoiceBusinessDate
        })
      : null;
    entity.totalAmount = primitives.totalAmount;
    entity.totalCost = Math.round(primitives.items.reduce((sum, item) => sum + item.unitCost * item.quantity, 0) * 100) / 100;
    entity.confirmedAt = primitives.confirmedAt ? new Date(primitives.confirmedAt) : null;
    entity.voidedAt = primitives.voidedAt ? new Date(primitives.voidedAt) : null;
    entity.createdAt = new Date(primitives.createdAt);

    entity.items = primitives.items.map((item) => {
      const itemEntity = new SaleItemEntity();
      itemEntity.id = item.id;
      itemEntity.saleId = primitives.id;
      itemEntity.productId = item.productId;
      itemEntity.productCode = item.productCode;
      itemEntity.catalogName = item.catalogName;
      itemEntity.itemName = item.itemName;
      itemEntity.quantity = item.quantity;
      itemEntity.unitPrice = item.unitPrice;
      itemEntity.unitCost = item.unitCost;
      itemEntity.createdAt = new Date(item.createdAt);
      return itemEntity;
    });

    return entity;
  }
}
