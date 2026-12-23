import { Result } from '@/shared/application/result/result';
import { AccountingSalesQuery, RouteAccountingDay } from '@/contexts/accounting/application/ports/outbound/accountingSalesQuery.port';
import { AccountingRangeInvalidError } from '@/contexts/accounting/domain/errors/accountingRangeInvalid.error';
import { isInclusiveRange } from '@/contexts/accounting/domain/services/dateRange';

export type RouteAccounting = {
  from: string;
  to: string;
  totals: { sold: number; profit: number };
  days: RouteAccountingDay[];
};

export class GetRouteAccountingUseCase {
  constructor(private readonly sales: AccountingSalesQuery) {}

  async run(dto: { from: string; to: string }): Promise<Result<RouteAccounting>> {
    if (!isInclusiveRange(dto.from, dto.to)) {
      return Result.fail(new AccountingRangeInvalidError());
    }
    const days = await this.sales.routeDays(dto.from, dto.to);
    return Result.ok({
      from: dto.from,
      to: dto.to,
      totals: {
        sold: roundMoney(days.reduce((sum, day) => sum + day.sold, 0)),
        profit: roundMoney(days.reduce((sum, day) => sum + day.profit, 0))
      },
      days
    });
  }
}

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}
