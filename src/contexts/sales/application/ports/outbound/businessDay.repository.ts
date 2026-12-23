import { BusinessDay, BusinessDayStatus } from '@/contexts/sales/domain/entities/businessDay';

export interface BusinessDayRepository {
  findByDate(businessDate: string): Promise<BusinessDay | null>;
  openIfAbsent(businessDate: string): Promise<BusinessDay>;
  save(day: BusinessDay): Promise<void>;
  listByStatus(
    status: BusinessDayStatus,
    page: number,
    pageSize: number
  ): Promise<{ items: BusinessDay[]; total: number }>;
  deleteIfIdle(businessDate: string): Promise<void>;
  latestClosingId(): Promise<string | null>;
}
