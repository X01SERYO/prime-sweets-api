import { DomainError } from '@/shared/domain/errors/domainError';
import { Result } from '@/shared/application/result/result';
import { IdGenerator } from '@/shared/application/ports/idGenerator';
import { BusinessDayRepository } from '@/contexts/sales/application/ports/outbound/businessDay.repository';
import { CounterClosingRepository } from '@/contexts/sales/application/ports/outbound/counterClosing.repository';
import { CounterSaleRepository } from '@/contexts/sales/application/ports/outbound/counterSale.repository';
import { BusinessDayAlreadyReviewedError } from '@/contexts/sales/domain/errors/businessDayAlreadyReviewed.error';
import { BusinessDayEmptyError } from '@/contexts/sales/domain/errors/businessDayEmpty.error';
import { BusinessDayNotFoundError } from '@/contexts/sales/domain/errors/businessDayNotFound.error';
import { CounterClosing } from '@/contexts/sales/domain/entities/counterClosing';
import { toBusinessDayView } from '@/contexts/sales/application/businessDayView';

export class ReviewBusinessDaysUseCase {
  constructor(
    private readonly days: BusinessDayRepository,
    private readonly sales: CounterSaleRepository,
    private readonly closings: CounterClosingRepository,
    private readonly ids: IdGenerator
  ) {}

  async run(dto: {
    dates: string[];
    reviewerId: string;
  }): Promise<Result<{ reviewed: number; totalAmount: number; totalProfit: number }>> {
    const dates = [...new Set(dto.dates)];
    const found = [];
    const missing: string[] = [];
    const alreadyReviewed: string[] = [];

    for (const date of dates) {
      const day = await this.days.findByDate(date);
      if (!day) missing.push(date);
      else if (day.status === 'REVIEWED') alreadyReviewed.push(date);
      else found.push(day);
    }
    if (missing.length > 0) return Result.fail(new BusinessDayNotFoundError(missing));
    if (alreadyReviewed.length > 0) return Result.fail(new BusinessDayAlreadyReviewedError());

    const sales = await this.sales.listByDates(found.map(day => day.businessDate));
    const empty = found.filter(
      day =>
        toBusinessDayView(
          day.businessDate,
          day,
          sales.filter(sale => sale.businessDate === day.businessDate),
          day.businessDate,
          null
        ).totals.total <= 0
    );
    if (empty.length > 0) return Result.fail(new BusinessDayEmptyError());

    try {
      const closing = CounterClosing.create(this.ids.next(), dto.reviewerId, new Date());
      const reviewed = found.map(day => day.review(closing.id, closing.closedBy, closing.closedAt));
      await this.closings.saveWithDays(closing, reviewed);
      const totals = reviewed.map(day =>
        toBusinessDayView(
          day.businessDate,
          day,
          sales.filter(sale => sale.businessDate === day.businessDate),
          day.businessDate,
          null
        )
      );
      return Result.ok({
        reviewed: reviewed.length,
        totalAmount: Math.round(totals.reduce((sum, day) => sum + day.totals.total, 0) * 100) / 100,
        totalProfit: Math.round(totals.reduce((sum, day) => sum + day.totals.profit, 0) * 100) / 100
      });
    } catch (error) {
      if (error instanceof DomainError) return Result.fail(error);
      throw error;
    }
  }
}
