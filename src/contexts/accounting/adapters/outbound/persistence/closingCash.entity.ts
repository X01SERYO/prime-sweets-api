import { Column, Entity, PrimaryColumn } from 'typeorm';

@Entity('closing_cash')
export class ClosingCashEntity {
  @PrimaryColumn({ type: 'uuid', name: 'closing_id' })
  closingId!: string;

  @Column({ type: 'numeric', precision: 12, scale: 2, name: 'opening_balance' })
  openingBalance!: number;

  @Column({ type: 'numeric', precision: 12, scale: 2, name: 'counted_cash' })
  countedCash!: number;

  @Column({ type: 'numeric', precision: 12, scale: 2, name: 'saved_cash' })
  savedCash!: number;
}
