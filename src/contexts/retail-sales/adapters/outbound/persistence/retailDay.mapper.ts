import { RetailDay } from '@/contexts/retail-sales/domain/entities/retailDay';
import { CounterSaleType, RetailDayItem } from '@/contexts/retail-sales/domain/entities/retailDayItem';
import { RetailDayEntity, StoredCounterItems, StoredRetailItem } from './retailDay.entity';

export class RetailDayMapper {
  static toEntity(day: RetailDay): RetailDayEntity {
    const entity = new RetailDayEntity();
    entity.id = day.id;
    entity.businessDate = day.businessDate;
    entity.status = day.status;
    entity.totalAmount = day.totalAmount.toFixed(2);
    entity.totalProfit = day.totalProfit.toFixed(2);
    entity.openItems = day.items.length === 0 ? null : toStoredItems(day);
    entity.reviewedAt = day.reviewedAt;
    entity.reviewedBy = day.reviewedBy;
    return entity;
  }

  static toDomain(entity: RetailDayEntity): RetailDay {
    const stored = entity.openItems;
    const items = stored
      ? [
          ...toDomainItems(stored.retail ?? [], CounterSaleType.Retail),
          ...toDomainItems(stored.wholesale ?? [], CounterSaleType.Wholesale),
        ]
      : [];

    return RetailDay.rehydrate({
      id: entity.id,
      businessDate: normalizeDate(entity.businessDate),
      status: entity.status,
      items,
      totalAmount: Number(entity.totalAmount),
      totalProfit: Number(entity.totalProfit),
      reviewedAt: entity.reviewedAt,
      reviewedBy: entity.reviewedBy,
    });
  }
}

function toDomainItems(stored: StoredRetailItem[], saleType: CounterSaleType): RetailDayItem[] {
  return stored.flatMap((item) => {
    const snapshot = {
      productId: item.productId,
      productCode: item.productCode,
      brandName: item.brandName,
      productName: item.productName,
      unitPrice: Number(item.unitPrice),
      unitCost: item.unitCost === null || item.unitCost === undefined ? null : Number(item.unitCost),
    };
    return (item.payments ?? []).map((payment) =>
      RetailDayItem.fromSnapshot(snapshot, Number(payment.quantity), payment.paymentMethodId, saleType)
    );
  });
}

function toStoredItems(day: RetailDay): StoredCounterItems {
  return {
    retail: toStoredGroup(day.itemsOf(CounterSaleType.Retail)),
    wholesale: toStoredGroup(day.itemsOf(CounterSaleType.Wholesale)),
  };
}

function toStoredGroup(items: RetailDayItem[]): StoredRetailItem[] {
  const grouped = new Map<string, StoredRetailItem>();
  for (const item of items) {
    const payment = {
      paymentMethodId: item.paymentMethodId,
      quantity: item.quantity,
      amount: item.totalPrice,
    };
    const current = grouped.get(item.productId);
    if (!current) {
      grouped.set(item.productId, {
        productId: item.productId,
        productCode: item.productCode,
        brandName: item.brandName,
        productName: item.productName,
        unitPrice: item.unitPrice,
        unitCost: item.unitCost,
        payments: [payment],
      });
      continue;
    }
    current.payments.push(payment);
  }
  return [...grouped.values()];
}

function normalizeDate(value: string | Date): string {
  if (typeof value === 'string') {
    return value.slice(0, 10);
  }
  const month = String(value.getMonth() + 1).padStart(2, '0');
  const day = String(value.getDate()).padStart(2, '0');
  return `${value.getFullYear()}-${month}-${day}`;
}
