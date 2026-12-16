import { Column, Entity, Index, PrimaryColumn } from 'typeorm';

@Entity('sale_payments')
@Index('IDX_sale_payments_method', ['paymentMethodId'])
export class SalePaymentEntity {
  @PrimaryColumn({ type: 'uuid' })
  id!: string;

  @Column({ type: 'uuid', name: 'sale_id' })
  saleId!: string;

  @Column({ type: 'uuid', name: 'payment_method_id' })
  paymentMethodId!: string;

  @Column({ type: 'numeric', precision: 12, scale: 2 })
  amount!: number;
}
