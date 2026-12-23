import { BusinessDay } from '@/contexts/sales/domain/entities/businessDay';
import { CounterClosing } from '@/contexts/sales/domain/entities/counterClosing';

export interface CounterClosingRepository {
  saveWithDays(closing: CounterClosing, days: BusinessDay[]): Promise<void>;
}
