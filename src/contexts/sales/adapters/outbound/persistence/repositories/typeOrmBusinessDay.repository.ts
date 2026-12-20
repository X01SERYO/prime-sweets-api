import { DataSource } from 'typeorm';
import { BusinessDay, BusinessDayStatus } from '@/contexts/sales/domain/entities/businessDay';
import { BusinessDayRepository } from '@/contexts/sales/application/ports/outbound/businessDay.repository';
import { BusinessDayEntity } from '@/contexts/sales/adapters/outbound/persistence/businessDay.entity';

export class TypeOrmBusinessDayRepository implements BusinessDayRepository {
  constructor(private readonly dataSource: DataSource) {}

  async findByDate(businessDate: string): Promise<BusinessDay | null> {
    const entity = await this.dataSource.getRepository(BusinessDayEntity).findOne({ where: { businessDate } });
    return entity ? toDomain(entity) : null;
  }

  async openIfAbsent(businessDate: string): Promise<BusinessDay> {
    await this.dataSource.query(
      `INSERT INTO business_days (business_date) VALUES ($1) ON CONFLICT (business_date) DO NOTHING`,
      [businessDate]
    );
    const day = await this.findByDate(businessDate);
    if (!day) throw new Error(`Business day "${businessDate}" was not stored`);
    return day;
  }

  async save(day: BusinessDay): Promise<void> {
    await this.dataSource.getRepository(BusinessDayEntity).save({
      businessDate: day.businessDate,
      status: day.status,
      reviewedAt: day.reviewedAt,
      reviewedBy: day.reviewedBy
    });
  }

  async listByStatus(
    status: BusinessDayStatus,
    page: number,
    pageSize: number
  ): Promise<{ items: BusinessDay[]; total: number }> {
    const [entities, total] = await this.dataSource.getRepository(BusinessDayEntity).findAndCount({
      where: { status },
      order: { businessDate: 'DESC' },
      skip: (page - 1) * pageSize,
      take: pageSize
    });
    return { items: entities.map(toDomain), total };
  }
}

function toDomain(entity: BusinessDayEntity): BusinessDay {
  const status = entity.status === 'REVIEWED' ? 'REVIEWED' : 'UNREVIEWED';
  return BusinessDay.rehydrate(
    String(entity.businessDate).slice(0, 10),
    status,
    entity.reviewedAt,
    entity.reviewedBy
  );
}
