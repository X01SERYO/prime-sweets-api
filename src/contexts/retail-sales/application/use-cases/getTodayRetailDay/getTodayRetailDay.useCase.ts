import { Result } from '@/shared/application/result/result';
import { BusinessCalendar } from '@/shared/application/ports/businessCalendar';
import { RetailDayRepository } from '@/contexts/retail-sales/application/ports/outbound/retailDay.repository';
import { RetailReviewerQuery } from '@/contexts/retail-sales/application/ports/outbound/retailReviewerQuery.port';
import { emptyCounterDayTotals, RetailDayView, toRetailDayView } from '@/contexts/retail-sales/application/retailDayView';
import { methodIdFor } from '@/contexts/retail-sales/application/retailPaymentMethod';
import { RetailDayStatus, RetailPaymentSplit } from '@/contexts/retail-sales/domain/entities/retailDay';
import { PaymentMethodRepository } from '@/contexts/sales/application/ports/outbound/paymentMethod.repository';

export class GetTodayRetailDayUseCase {
  constructor(
    private readonly retailDays: RetailDayRepository,
    private readonly reviewers: RetailReviewerQuery,
    private readonly calendar: BusinessCalendar,
    private readonly methods: PaymentMethodRepository
  ) {}

  async run(): Promise<Result<RetailDayView>> {
    const today = this.calendar.today();
    const day = await this.retailDays.findByBusinessDate(today);
    if (!day) {
      return Result.ok({
        id: null,
        businessDate: today,
        editable: true,
        status: RetailDayStatus.Unreviewed,
        reviewedAt: null,
        reviewedByName: null,
        totalAmount: 0,
        totalProfit: 0,
        cashAmount: 0,
        nequiAmount: 0,
        totals: emptyCounterDayTotals(),
        items: [],
      });
    }
    const view = toRetailDayView(
      day,
      today,
      await methodIdFor(this.methods, RetailPaymentSplit.Cash),
      await methodIdFor(this.methods, RetailPaymentSplit.Nequi)
    );
    const reviewedByName = day.reviewedBy
      ? (await this.reviewers.findNames([day.reviewedBy])).get(day.reviewedBy) ?? null
      : null;
    return Result.ok({ ...view, reviewedByName });
  }
}
