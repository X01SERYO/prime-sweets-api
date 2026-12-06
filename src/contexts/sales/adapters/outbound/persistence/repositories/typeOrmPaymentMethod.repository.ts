import { DataSource } from 'typeorm';
import { PaymentMethodEntity } from '@/contexts/sales/adapters/outbound/persistence/paymentMethod.entity';
import { PaymentMethodRecord, PaymentMethodRepository } from '@/contexts/sales/application/ports/outbound/paymentMethod.repository';

export class TypeOrmPaymentMethodRepository implements PaymentMethodRepository {
  constructor(private readonly dataSource: DataSource) {}

  async listActive(): Promise<PaymentMethodRecord[]> {
    const rows = await this.dataSource.getRepository(PaymentMethodEntity).find({
      where: { active: true },
      order: { sortOrder: 'ASC' }
    });
    return rows.map(toRecord);
  }

  async findActiveById(id: string): Promise<PaymentMethodRecord | null> {
    const row = await this.dataSource.getRepository(PaymentMethodEntity).findOne({ where: { id, active: true } });
    return row ? toRecord(row) : null;
  }

  async findActiveByCode(code: string): Promise<PaymentMethodRecord | null> {
    const row = await this.dataSource.getRepository(PaymentMethodEntity).findOne({ where: { code, active: true } });
    return row ? toRecord(row) : null;
  }
}

function toRecord(row: PaymentMethodEntity): PaymentMethodRecord {
  return { id: row.id, code: row.code, name: row.name };
}
