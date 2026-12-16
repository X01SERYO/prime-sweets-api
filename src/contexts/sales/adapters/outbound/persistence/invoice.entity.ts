import { Column, Entity, JoinColumn, OneToOne, PrimaryColumn } from 'typeorm';

@Entity('invoices')
export class InvoiceEntity {
  @PrimaryColumn({ type: 'uuid' })
  id!: string;

  @Column({ type: 'uuid', name: 'sale_id' })
  saleId!: string;

  @Column({ type: 'varchar', length: 32, name: 'sequence_id' })
  sequenceId!: string;

  @Column({ type: 'varchar', length: 50 })
  number!: string;

  @Column({ type: 'date', name: 'issued_on' })
  issuedOn!: string;

  @OneToOne('SaleEntity', 'invoice')
  @JoinColumn({ name: 'sale_id' })
  sale!: unknown;
}
