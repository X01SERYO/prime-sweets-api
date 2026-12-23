import { InvalidCashAmountError } from '@/contexts/accounting/domain/errors/invalidCashAmount.error';
import { hasAtMostTwoDecimals } from '@/contexts/accounting/domain/services/dateRange';

export function assertTillBalance(tillBalance: number): number {
  if (tillBalance < 0 || !hasAtMostTwoDecimals(tillBalance)) {
    throw new InvalidCashAmountError();
  }
  return tillBalance;
}
