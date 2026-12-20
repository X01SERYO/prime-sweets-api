import { DomainError } from '@/shared/domain/errors/domainError';
import { Result } from '@/shared/application/result/result';
import { BusinessDayRepository } from '@/contexts/sales/application/ports/outbound/businessDay.repository';
import { CounterSaleRepository } from '@/contexts/sales/application/ports/outbound/counterSale.repository';
import { BusinessDayAlreadyReviewedError } from '@/contexts/sales/domain/errors/businessDayAlreadyReviewed.error';
import { BusinessDayNotFoundError } from '@/contexts/sales/domain/errors/businessDayNotFound.error';
import { toBusinessDayView } from '@/contexts/sales/application/businessDayView';

export class ReviewBusinessDaysUseCase {
  constructor(
    private readonly days: BusinessDayRepository,
    private readonly sales: CounterSaleRepository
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

    try {
      const now = new Date();
      const reviewed = found.map(day => day.review(dto.reviewerId, now));
      for (const day of reviewed) await this.days.save(day);
      const sales = await this.sales.listByDates(reviewed.map(day => day.businessDate));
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
