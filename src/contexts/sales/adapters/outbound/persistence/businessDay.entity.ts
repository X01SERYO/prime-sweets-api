import { Column, Entity, PrimaryColumn } from 'typeorm';

@Entity('business_days')
export class BusinessDayEntity {
  @PrimaryColumn({ type: 'date', name: 'business_date' })
  businessDate!: string;

  @Column({ type: 'varchar', length: 20, default: 'UNREVIEWED' })
  status!: string;

  @Column({ type: 'uuid', name: 'closing_id', nullable: true })
  closingId!: string | null;
}
