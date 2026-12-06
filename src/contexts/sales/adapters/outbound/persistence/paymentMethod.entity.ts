import { Column, Entity, PrimaryColumn } from 'typeorm';

@Entity('payment_methods')
export class PaymentMethodEntity {
  @PrimaryColumn({ type: 'uuid' })
  id!: string;

  @Column({ type: 'varchar', length: 32 })
  code!: string;

  @Column({ type: 'varchar', length: 80 })
  name!: string;

  @Column({ type: 'boolean' })
  active!: boolean;

  @Column({ type: 'int', name: 'sort_order' })
  sortOrder!: number;
}
