import { Result } from '@/shared/application/result/result';
import { BusinessDayRepository } from '@/contexts/sales/application/ports/outbound/businessDay.repository';
import { CounterSaleRepository } from '@/contexts/sales/application/ports/outbound/counterSale.repository';
import { ReviewerNameQuery } from '@/contexts/sales/application/ports/outbound/reviewerNameQuery.port';
import { BusinessDaySummary, toBusinessDaySummary } from '@/contexts/sales/application/businessDayView';
import { BusinessDayStatus } from '@/contexts/sales/domain/entities/businessDay';
import { BusinessCalendar } from '@/shared/application/ports/businessCalendar';

export class ListBusinessDaysUseCase {
  constructor(
    private readonly days: BusinessDayRepository,
    private readonly sales: CounterSaleRepository,
    private readonly reviewers: ReviewerNameQuery,
    private readonly calendar: BusinessCalendar
  ) {}

  async run(dto: {
    status: BusinessDayStatus;
    page?: number;
    pageSize?: number;
  }): Promise<Result<{ items: BusinessDaySummary[]; total: number; page: number; pageSize: number }>> {
    const page = dto.page ?? 1;
    const pageSize = dto.pageSize ?? 10;
    const listed = await this.days.listByStatus(dto.status, page, pageSize);
    const sales = await this.sales.listByDates(listed.items.map(day => day.businessDate));
    const names = await this.reviewers.findNames(
      listed.items.map(day => day.reviewedBy).filter((id): id is string => id !== null)
    );
    const today = this.calendar.today();
    const latestClosingId = await this.days.latestClosingId();
    return Result.ok({
      items: listed.items
        .map(day =>
          toBusinessDaySummary(
            day,
            sales.filter(sale => sale.businessDate === day.businessDate),
            day.reviewedBy ? names.get(day.reviewedBy) ?? null : null,
            today,
            latestClosingId
          )
        )
        .filter(day => day.total > 0),
      total: listed.total,
      page,
      pageSize
    });
  }
}
