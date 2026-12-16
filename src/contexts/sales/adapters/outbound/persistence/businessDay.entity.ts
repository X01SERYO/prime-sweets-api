import { Column, Entity, PrimaryColumn } from 'typeorm';

@Entity('business_days')
export class BusinessDayEntity {
  @PrimaryColumn({ type: 'date', name: 'business_date' })
  businessDate!: string;

  @Column({ type: 'varchar', length: 20, default: 'UNREVIEWED' })
  status!: string;

  @Column({ type: 'timestamptz', name: 'reviewed_at', nullable: true })
  reviewedAt!: Date | null;

  @Column({ type: 'uuid', name: 'reviewed_by', nullable: true })
  reviewedBy!: string | null;
}
