import { Column, Entity, PrimaryColumn } from 'typeorm';

@Entity('counter_closings')
export class CounterClosingEntity {
  @PrimaryColumn({ type: 'uuid' })
  id!: string;

  @Column({ type: 'timestamptz', name: 'closed_at' })
  closedAt!: Date;

  @Column({ type: 'uuid', name: 'closed_by' })
  closedBy!: string;

  @Column({ type: 'boolean', name: 'cash_tracked' })
  cashTracked!: boolean;
}
