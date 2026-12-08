import { Result } from '@/shared/application/result/result';
import { RetailDayRepository } from '@/contexts/retail-sales/application/ports/outbound/retailDay.repository';
import { RetailReviewerQuery } from '@/contexts/retail-sales/application/ports/outbound/retailReviewerQuery.port';
import { methodIdFor } from '@/contexts/retail-sales/application/retailPaymentMethod';
import { CounterDayTotals, RetailDayStatus, RetailPaymentSplit } from '@/contexts/retail-sales/domain/entities/retailDay';
import { PaymentMethodRepository } from '@/contexts/sales/application/ports/outbound/paymentMethod.repository';

export type RetailDaySummary = {
  businessDate: string;
  status: RetailDayStatus;
  totalAmount: number;
  totalProfit: number;
  cashAmount: number;
  nequiAmount: number;
  totals: CounterDayTotals;
  reviewedAt: string | null;
  reviewedByName: string | null;
};

export type ListRetailDaysDto = {
  status: RetailDayStatus;
  page?: number;
  pageSize?: number;
};

export class ListRetailDaysUseCase {
  constructor(
    private readonly retailDays: RetailDayRepository,
    private readonly reviewers: RetailReviewerQuery,
    private readonly methods: PaymentMethodRepository
  ) {}

  async run(dto: ListRetailDaysDto): Promise<Result<{ items: RetailDaySummary[]; total: number; page: number; pageSize: number }>> {
    const page = dto.page ?? 1;
    const pageSize = dto.pageSize ?? 10;
    const listed = await this.retailDays.listByStatus(dto.status, page, pageSize);
    const cashMethodId = await methodIdFor(this.methods, RetailPaymentSplit.Cash);
    const nequiMethodId = await methodIdFor(this.methods, RetailPaymentSplit.Nequi);
    const names = await this.reviewers.findNames(
      listed.items.map((day) => day.reviewedBy).filter((id): id is string => id !== null)
    );
    return Result.ok({
      items: listed.items.map((day) => ({
        businessDate: day.businessDate,
        status: day.status,
        totalAmount: day.totalAmount,
        totalProfit: day.totalProfit,
        cashAmount: day.cashAmount(cashMethodId),
        nequiAmount: day.nequiAmount(nequiMethodId),
        totals: day.totals(),
        reviewedAt: day.reviewedAt?.toISOString() ?? null,
        reviewedByName: day.reviewedBy ? names.get(day.reviewedBy) ?? null : null,
      })),
      total: listed.total,
      page,
      pageSize,
    });
  }
}
