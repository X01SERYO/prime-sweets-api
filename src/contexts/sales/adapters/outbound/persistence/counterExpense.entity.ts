import { Column, Entity, PrimaryColumn } from 'typeorm';

@Entity('counter_expenses')
export class CounterExpenseEntity {
  @PrimaryColumn({ type: 'uuid' })
  id!: string;

  @Column({ type: 'date', name: 'business_date' })
  businessDate!: string;

  @Column({ type: 'numeric', precision: 12, scale: 2 })
  amount!: number;

  @Column({ type: 'varchar', length: 255, name: 'invoice_name' })
  invoiceName!: string;

  @Column({ type: 'uuid', name: 'supplier_id' })
  supplierId!: string;

  @Column({ type: 'boolean', name: 'reported_to_dian' })
  reportedToDian!: boolean;

  @Column({ type: 'boolean', name: 'counts_in_till' })
  countsInTill!: boolean;

  @Column({ type: 'uuid', name: 'created_by' })
  createdBy!: string;

  @Column({ type: 'timestamptz', name: 'created_at' })
  createdAt!: Date;
}
