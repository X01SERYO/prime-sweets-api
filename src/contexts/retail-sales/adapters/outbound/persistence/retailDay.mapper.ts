import { RetailDay } from '@/contexts/retail-sales/domain/entities/retailDay';
import { RetailDayItem } from '@/contexts/retail-sales/domain/entities/retailDayItem';
import { RetailDayEntity, StoredRetailItem } from './retailDay.entity';

export class RetailDayMapper {
  static toEntity(day: RetailDay): RetailDayEntity {
    const entity = new RetailDayEntity();
    entity.id = day.id;
    entity.businessDate = day.businessDate;
    entity.status = day.status;
    entity.totalAmount = day.totalAmount.toFixed(2);
    entity.totalProfit = day.totalProfit.toFixed(2);
    entity.openItems = day.items.length === 0 ? null : toStoredItems(day.items);
    entity.reviewedAt = day.reviewedAt;
    entity.reviewedBy = day.reviewedBy;
    return entity;
  }

  static toDomain(entity: RetailDayEntity): RetailDay {
    const items = (entity.openItems ?? []).flatMap((item) => {
      const snapshot = {
        productId: item.productId,
        productCode: item.productCode,
        brandName: item.brandName,
        productName: item.productName,
        retailPrice: Number(item.retailPrice),
        retailCost: item.retailCost === null || item.retailCost === undefined ? null : Number(item.retailCost),
      };
      const payments = item.payments?.length
        ? item.payments
        : [{ paymentMethodId: item.paymentMethodId ?? '', quantity: item.quantity ?? 0, amount: 0 }];
      return payments.map((payment) =>
        RetailDayItem.fromSnapshot(snapshot, Number(payment.quantity), payment.paymentMethodId ?? '')
      );
    });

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

function toStoredItems(items: RetailDayItem[]): StoredRetailItem[] {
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
        retailPrice: item.retailPrice,
        retailCost: item.retailCost,
        payments: [payment],
      });
      continue;
    }
    current.payments?.push(payment);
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
