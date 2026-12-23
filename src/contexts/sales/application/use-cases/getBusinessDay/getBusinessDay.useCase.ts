import { Result } from '@/shared/application/result/result';
import { BusinessCalendar } from '@/shared/application/ports/businessCalendar';
import { BusinessDayRepository } from '@/contexts/sales/application/ports/outbound/businessDay.repository';
import { CounterSaleRepository } from '@/contexts/sales/application/ports/outbound/counterSale.repository';
import { ReviewerNameQuery } from '@/contexts/sales/application/ports/outbound/reviewerNameQuery.port';
import { BusinessDayView, toBusinessDayView } from '@/contexts/sales/application/businessDayView';
import { InvalidBusinessDateError } from '@/contexts/sales/domain/errors/invalidBusinessDate.error';
import { isBusinessDate } from '@/contexts/sales/application/counterBusinessDate';

export class GetBusinessDayUseCase {
  constructor(
    private readonly days: BusinessDayRepository,
    private readonly sales: CounterSaleRepository,
    private readonly reviewers: ReviewerNameQuery,
    private readonly calendar: BusinessCalendar
  ) {}

  async run(businessDate?: string): Promise<Result<BusinessDayView>> {
    const today = this.calendar.today();
    const date = businessDate ?? today;
    if (!isBusinessDate(date) || date > today) {
      return Result.fail(new InvalidBusinessDateError(date));
    }
    const day = await this.days.findByDate(date);
    const sales = await this.sales.listByDates([date]);
    const reviewedByName = day?.reviewedBy
      ? (await this.reviewers.findNames([day.reviewedBy])).get(day.reviewedBy) ?? null
      : null;
    const latestClosingId = await this.days.latestClosingId();
    return Result.ok(toBusinessDayView(date, day, sales, today, reviewedByName, latestClosingId));
  }
}
